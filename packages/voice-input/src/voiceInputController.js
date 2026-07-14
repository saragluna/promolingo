const STATES = Object.freeze({
  IDLE: 'idle',
  STARTING: 'starting',
  LISTENING: 'listening',
  STOPPING: 'stopping',
  ERROR: 'error',
});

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
    onStateChange = () => {},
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
    this.onStateChange = onStateChange;
    this.state = STATES.IDLE;
    this.recognizer = null;
    this.segments = [];
    this.cancellationError = null;
    this.startPromise = null;
    this.sessionStoppedPromise = null;
    this.resolveSessionStopped = null;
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

    try {
      const token = await this.#fetchToken();
      const speechConfig = this.speechSdk.SpeechConfig.fromAuthorizationToken(
        token.token,
        token.region,
      );
      const languageConfig = this.speechSdk.AutoDetectSourceLanguageConfig.fromLanguages(
        token.languages,
      );
      const audioConfig = this.speechSdk.AudioConfig.fromDefaultMicrophoneInput();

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
      await this.#stopRecognizer();
      if (this.cancellationError) {
        throw this.cancellationError;
      }
      if (this.segments.length === 0) {
        throw new VoiceInputError('NO_SPEECH', 'No speech was recognized');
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

    this.recognizer.recognized = (_sender, event) => {
      const result = event?.result;
      const text = result?.text?.trim();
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
    };

    this.recognizer.canceled = (_sender, event) => {
      this.cancellationError = new VoiceInputError(
        'RECOGNITION_CANCELED',
        event?.errorDetails || 'Speech recognition was canceled',
      );
      this.resolveSessionStopped?.();
    };

    this.recognizer.sessionStopped = () => {
      this.resolveSessionStopped?.();
    };
  }

  async #fetchToken() {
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
    if (
      !payload?.token ||
      !payload?.region ||
      !Array.isArray(payload.languages) ||
      payload.languages.length === 0
    ) {
      throw new VoiceInputError('TOKEN_FAILED', 'Speech token response is invalid');
    }
    return payload;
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

  #closeRecognizer() {
    if (this.recognizer) {
      this.recognizer.close();
      this.recognizer = null;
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
    return new VoiceInputError('RECOGNITION_FAILED', 'Speech recognition failed', error);
  }

  #setState(nextState) {
    if (this.state !== nextState) {
      this.state = nextState;
      this.onStateChange(nextState);
    }
  }
}
