const STATES = Object.freeze({
  IDLE: 'idle',
  STARTING: 'starting',
  LISTENING: 'listening',
  STOPPING: 'stopping',
  ERROR: 'error',
});

const ACTIVE_UTTERANCE_GRACE_MS = 1500;
const TOKEN_EXPIRY_SAFETY_MS = 60_000;

export class VoiceInputError extends Error {
  constructor(code, message, cause) {
    super(message, cause ? { cause } : undefined);
    this.name = 'VoiceInputError';
    this.code = code;
  }
}

export class VoiceInputController {
  constructor({
    speechSdk,
    tokenUrl = '/api/speech/token',
    fetchImpl = globalThis.fetch,
    initialToken = null,
    microphoneDeviceId = '',
    mediaStreamFactory = null,
    onStateChange = () => {},
    onDiagnostic = () => {},
  } = {}) {
    if (!speechSdk) {
      throw new VoiceInputError('UNSUPPORTED', 'Azure Speech SDK is required');
    }
    if (typeof fetchImpl !== 'function') {
      throw new VoiceInputError('UNSUPPORTED', 'Fetch API is required');
    }

    this.speechSdk = speechSdk;
    this.tokenUrl = tokenUrl;
    // Some WebKit-based browsers require native fetch to be called with the
    // global object as its receiver. Calling it as `this.fetchImpl(...)` can
    // otherwise throw "Illegal invocation" before any HTTP request is sent.
    this.fetchImpl = fetchImpl.bind(globalThis);
    this.microphoneDeviceId = microphoneDeviceId;
    this.mediaStreamFactory = mediaStreamFactory;
    this.mediaStream = null;
    this.cachedToken = null;
    this.cachedTokenExpiresAt = 0;
    if (this.#isValidToken(initialToken)) {
      this.#cacheToken(initialToken);
    }
    this.onStateChange = onStateChange;
    this.onDiagnostic = onDiagnostic;
    this.state = STATES.IDLE;
    this.recognizer = null;
    this.segments = [];
    this.cancellationError = null;
    this.startPromise = null;
    this.sessionStoppedPromise = null;
    this.resolveSessionStopped = null;
    this.noMatchReason = null;
    this.noMatchLanguage = '';
    this.speechActive = false;
    this.speechEndedPromise = null;
    this.resolveSpeechEnded = null;
    this.speechWasDetected = false;
  }

  async start() {
    this.#requireState(STATES.IDLE);
    const operation = this.#start();
    this.startPromise = operation;
    operation.then(
      () => {
        if (this.startPromise === operation) this.startPromise = null;
      },
      () => {
        if (this.startPromise === operation) this.startPromise = null;
      },
    );
    return operation;
  }

  async #start() {
    this.#setState(STATES.STARTING);
    this.segments = [];
    this.cancellationError = null;
    this.noMatchReason = null;
    this.noMatchLanguage = '';
    this.speechActive = false;
    this.speechEndedPromise = null;
    this.resolveSpeechEnded = null;
    this.speechWasDetected = false;

    try {
      const token = await this.#fetchToken();
      const speechConfig = this.speechSdk.SpeechConfig.fromAuthorizationToken(
        token.token,
        token.region,
      );
      speechConfig.setProperty(
        this.speechSdk.PropertyId.SpeechServiceConnection_LanguageIdMode,
        'Continuous',
      );
      const languageConfig = this.speechSdk.AutoDetectSourceLanguageConfig.fromLanguages(
        token.languages,
      );
      const audioConfig = await this.#createAudioConfig();

      this.recognizer = this.speechSdk.SpeechRecognizer.FromConfig(
        speechConfig,
        languageConfig,
        audioConfig,
      );
      this.#connectEvents();
      await this.#startRecognizer();
      this.#setState(STATES.LISTENING);
    } catch (error) {
      const normalized = this.#normalizeError(error);
      this.#setState(STATES.ERROR);
      this.#closeRecognizer();
      this.#setState(STATES.IDLE);
      throw normalized;
    }
  }

  async stop() {
    if (this.state === STATES.STARTING && this.startPromise) {
      await this.startPromise;
    }
    this.#requireState(STATES.LISTENING);
    this.#setState(STATES.STOPPING);

    try {
      await this.#waitForActiveUtterance();
      await this.#stopRecognizer();
      if (this.cancellationError) {
        throw this.cancellationError;
      }
      if (this.segments.length === 0) {
        throw this.#createNoSpeechError();
      }

      return {
        text: this.segments.map((segment) => segment.text).join(' '),
        detectedLanguage: this.segments.find((segment) => segment.language)?.language || '',
        segments: [...this.segments],
      };
    } catch (error) {
      this.#setState(STATES.ERROR);
      throw this.#normalizeError(error);
    } finally {
      this.#closeRecognizer();
      this.#setState(STATES.IDLE);
    }
  }

  async cancel() {
    if (this.state === STATES.IDLE) {
      return;
    }
    if (this.state === STATES.STARTING && this.startPromise) {
      try {
        await this.startPromise;
      } catch {
        return;
      }
    }
    if (this.recognizer && this.state !== STATES.STOPPING) {
      try {
        await this.#stopRecognizer();
      } catch {
        // Cancellation is best-effort; resources are always closed below.
      }
    }
    this.segments = [];
    this.cancellationError = null;
    this.#closeRecognizer();
    this.#setState(STATES.IDLE);
  }

  #connectEvents() {
    this.sessionStoppedPromise = new Promise((resolve) => {
      this.resolveSessionStopped = resolve;
    });

    this.recognizer.sessionStarted = () => {
      this.#emitDiagnostic('session-started');
    };

    this.recognizer.speechStartDetected = () => {
      this.speechActive = true;
      this.speechWasDetected = true;
      this.speechEndedPromise = new Promise((resolve) => {
        this.resolveSpeechEnded = resolve;
      });
      this.#emitDiagnostic('speech-start-detected');
    };

    this.recognizer.speechEndDetected = () => {
      this.speechActive = false;
      this.resolveSpeechEnded?.();
      this.#emitDiagnostic('speech-end-detected');
    };

    this.recognizer.recognizing = (_sender, event) => {
      const text = event?.result?.text?.trim() || '';
      this.#emitDiagnostic('recognizing', { text });
    };

    this.recognizer.recognized = (_sender, event) => {
      const result = event?.result;
      const text = result?.text?.trim();
      if (result?.reason === this.speechSdk.ResultReason.NoMatch) {
        let reason = null;
        let language = '';
        try {
          reason = this.speechSdk.NoMatchDetails.fromResult(result).reason;
        } catch {
          // The generic NO_SPEECH fallback remains available for older SDKs.
        }
        try {
          language =
            this.speechSdk.AutoDetectSourceLanguageResult.fromResult(result).language || '';
          if (language.toLowerCase() === 'unknown') language = '';
        } catch {
          // Empty language means Azure could not identify a candidate language.
        }
        this.noMatchReason = reason;
        this.noMatchLanguage = language;
        this.#emitDiagnostic('no-match', {
          reason,
          language,
          speechDetected: this.speechWasDetected,
        });
        return;
      }
      if (result?.reason !== this.speechSdk.ResultReason.RecognizedSpeech || !text) {
        return;
      }

      let language = '';
      try {
        language = this.speechSdk.AutoDetectSourceLanguageResult.fromResult(result).language || '';
      } catch {
        // A transcription is still useful if Azure omits the language property.
      }
      this.segments.push({ text, language });
      this.#emitDiagnostic('recognized', { text, language });
    };

    this.recognizer.canceled = (_sender, event) => {
      this.cancellationError = new VoiceInputError(
        'RECOGNITION_CANCELED',
        event?.errorDetails || 'Speech recognition was canceled',
      );
      this.resolveSessionStopped?.();
    };

    this.recognizer.sessionStopped = () => {
      this.#emitDiagnostic('session-stopped');
      this.resolveSessionStopped?.();
    };
  }

  async #fetchToken() {
    if (this.cachedToken && Date.now() < this.cachedTokenExpiresAt) {
      return this.cachedToken;
    }

    let response;
    try {
      response = await this.fetchImpl(this.tokenUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
    } catch (error) {
      throw new VoiceInputError('TOKEN_FAILED', 'Unable to request a Speech token', error);
    }

    if (!response.ok) {
      throw new VoiceInputError('TOKEN_FAILED', 'Speech token request failed');
    }

    const payload = await response.json();
    if (!this.#isValidToken(payload)) {
      throw new VoiceInputError('TOKEN_FAILED', 'Speech token response is invalid');
    }
    this.#cacheToken(payload);
    return payload;
  }

  async #createAudioConfig() {
    if (typeof this.mediaStreamFactory === 'function') {
      this.mediaStream = await this.mediaStreamFactory(this.microphoneDeviceId);
      if (!this.mediaStream) {
        throw new VoiceInputError('MICROPHONE_FAILED', 'Unable to open the selected microphone');
      }
      this.#emitDiagnostic('audio-stream-started', { stream: this.mediaStream });
      return this.speechSdk.AudioConfig.fromStreamInput(this.mediaStream);
    }

    return this.microphoneDeviceId
      ? this.speechSdk.AudioConfig.fromMicrophoneInput(this.microphoneDeviceId)
      : this.speechSdk.AudioConfig.fromDefaultMicrophoneInput();
  }

  #isValidToken(payload) {
    return Boolean(
      payload?.token &&
        payload?.region &&
        Array.isArray(payload.languages) &&
        payload.languages.length > 0,
    );
  }

  #cacheToken(payload) {
    const expiresInMs = Math.max(0, Number(payload.expiresInSeconds) || 0) * 1000;
    this.cachedToken = payload;
    this.cachedTokenExpiresAt = Date.now() + Math.max(0, expiresInMs - TOKEN_EXPIRY_SAFETY_MS);
  }

  #startRecognizer() {
    return new Promise((resolve, reject) => {
      this.recognizer.startContinuousRecognitionAsync(resolve, reject);
    });
  }

  async #stopRecognizer() {
    await new Promise((resolve, reject) => {
      this.recognizer.stopContinuousRecognitionAsync(resolve, reject);
    });
    await this.#waitForFinalEvents();
  }

  async #waitForActiveUtterance() {
    if (!this.speechActive || !this.speechEndedPromise) return;

    await new Promise((resolve) => {
      const timeout = setTimeout(resolve, ACTIVE_UTTERANCE_GRACE_MS);
      this.speechEndedPromise.then(() => {
        clearTimeout(timeout);
        resolve();
      });
    });
  }

  #waitForFinalEvents() {
    if (!this.sessionStoppedPromise) return Promise.resolve();

    return new Promise((resolve) => {
      const timeout = setTimeout(resolve, 1500);
      this.sessionStoppedPromise.then(() => {
        clearTimeout(timeout);
        resolve();
      });
    });
  }

  #createNoSpeechError() {
    const reasons = this.speechSdk.NoMatchReason || {};
    if (this.noMatchReason === reasons.InitialSilenceTimeout) {
      return new VoiceInputError(
        'INITIAL_SILENCE_TIMEOUT',
        'Azure did not receive speech before the initial silence timeout',
      );
    }
    if (this.noMatchReason === reasons.InitialBabbleTimeout) {
      return new VoiceInputError(
        'INITIAL_BABBLE_TIMEOUT',
        'Azure received noise but could not detect speech',
      );
    }
    if (this.noMatchReason === reasons.NotRecognized) {
      if (!this.noMatchLanguage) {
        if (!this.speechWasDetected) {
          return new VoiceInputError(
            'NO_SPEECH',
            'Azure did not detect usable speech from the selected microphone',
          );
        }
        return new VoiceInputError(
          'LANGUAGE_NOT_IDENTIFIED',
          'Azure detected speech but could not identify a candidate language',
        );
      }
      return new VoiceInputError(
        'SPEECH_NOT_RECOGNIZED',
        `Azure identified ${this.noMatchLanguage} but could not transcribe the speech`,
      );
    }
    return new VoiceInputError('NO_SPEECH', 'No speech was recognized');
  }

  #emitDiagnostic(type, details = {}) {
    try {
      this.onDiagnostic({ type, ...details });
    } catch {
      // Diagnostics are observational and must never interrupt recognition.
    }
  }

  #closeRecognizer() {
    this.speechActive = false;
    this.resolveSpeechEnded?.();
    this.speechEndedPromise = null;
    this.resolveSpeechEnded = null;
    if (this.recognizer) {
      this.recognizer.close();
      this.recognizer = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks?.().forEach((track) => track.stop());
      this.#emitDiagnostic('audio-stream-stopped');
      this.mediaStream = null;
    }
    this.resolveSessionStopped?.();
    this.sessionStoppedPromise = null;
    this.resolveSessionStopped = null;
  }

  #requireState(expected) {
    if (this.state !== expected) {
      throw new VoiceInputError(
        'INVALID_STATE',
        `Voice input must be ${expected}; current state is ${this.state}`,
      );
    }
  }

  #normalizeError(error) {
    if (error instanceof VoiceInputError) {
      return error;
    }
    const message = String(error?.message || error || 'Speech recognition failed');
    if (/permission|notallowed|denied/i.test(message)) {
      return new VoiceInputError('MICROPHONE_DENIED', 'Microphone permission was denied', error);
    }
    const safeDetail = message
      .replace(/aad#[^\s"']+/gi, '[redacted authorization token]')
      .replace(/Bearer\s+[^\s"']+/gi, 'Bearer [redacted]')
      .replace(/([?&](?:authorization|token)=)[^&\s]+/gi, '$1[redacted]')
      .slice(0, 300);
    return new VoiceInputError(
      'RECOGNITION_FAILED',
      `Speech recognition failed: ${safeDetail}`,
      error,
    );
  }

  #setState(nextState) {
    if (this.state !== nextState) {
      this.state = nextState;
      this.onStateChange(nextState);
    }
  }
}
