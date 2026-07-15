import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VoiceInputController, VoiceInputError } from '../src/index.js';

function createSpeechSdk({
  results = [],
  startError = null,
  startGate = null,
  canceled = null,
  resultsAfterStopCallback = false,
  resultsBeforeStopDelayMs = null,
  noMatchReason = null,
  noMatchLanguage = '',
  speechDetected = true,
} = {}) {
  const instances = [];
  const speechConfigs = [];
  const microphoneConfigs = [];
  const streamConfigs = [];

  class FakeRecognizer {
    constructor() {
      this.closed = false;
      instances.push(this);
    }

    startContinuousRecognitionAsync(resolve, reject) {
      if (startError) {
        reject(startError);
      } else if (startGate) {
        startGate.then(resolve, reject);
      } else {
        resolve();
        if (resultsBeforeStopDelayMs !== null) {
          this.sessionStarted?.(this, {});
          this.speechStartDetected?.(this, {});
          this.pendingFinalResult = setTimeout(() => {
            for (const result of results) {
              this.recognized?.(this, {
                result: { ...result, reason: 'recognized' },
              });
            }
            this.speechEndDetected?.(this, {});
            this.pendingFinalResult = null;
          }, resultsBeforeStopDelayMs);
        }
      }
    }

    stopContinuousRecognitionAsync(resolve) {
      if (resultsBeforeStopDelayMs !== null) {
        if (this.pendingFinalResult) {
          clearTimeout(this.pendingFinalResult);
          this.pendingFinalResult = null;
          this.recognized?.(this, {
            result: { reason: 'no-match', noMatchReason: 0, language: 'unknown' },
          });
        }
        this.sessionStopped?.(this, {});
        resolve();
        return;
      }

      const emitFinalEvents = () => {
        this.sessionStarted?.(this, {});
        if (results.length > 0 || (noMatchReason !== null && speechDetected)) {
          this.speechStartDetected?.(this, {});
        }
        for (const result of results) {
          this.recognized?.(this, {
            result: { ...result, reason: 'recognized' },
          });
        }
        if (noMatchReason !== null) {
          this.recognizing?.(this, {
            result: { text: '' },
          });
          this.recognized?.(this, {
            result: { reason: 'no-match', noMatchReason, language: noMatchLanguage },
          });
        }
        if (results.length > 0 || (noMatchReason !== null && speechDetected)) {
          this.speechEndDetected?.(this, {});
        }
        if (canceled) {
          this.canceled?.(this, canceled);
        }
        this.sessionStopped?.(this, {});
      };

      if (resultsAfterStopCallback) {
        resolve();
        setTimeout(emitFinalEvents, 0);
      } else {
        emitFinalEvents();
        resolve();
      }
    }

    close() {
      this.closed = true;
    }
  }

  return {
    instances,
    speechConfigs,
    microphoneConfigs,
    streamConfigs,
    sdk: {
      SpeechConfig: {
        fromAuthorizationToken: (token, region) => {
          const config = {
            mode: 'region',
            token,
            region,
            properties: {},
            setProperty(propertyId, value) {
              this.properties[propertyId] = value;
            },
          };
          speechConfigs.push(config);
          return config;
        },
        fromEndpoint: (endpoint, subscriptionKey) => {
          const config = { mode: 'endpoint', endpoint: endpoint.toString(), subscriptionKey };
          speechConfigs.push(config);
          return config;
        },
      },
      AutoDetectSourceLanguageConfig: {
        fromLanguages: (languages) => ({ languages }),
      },
      AutoDetectSourceLanguageResult: {
        fromResult: (result) => ({ language: result.language }),
      },
      NoMatchDetails: {
        fromResult: (result) => ({ reason: result.noMatchReason }),
      },
      NoMatchReason: {
        NotRecognized: 0,
        InitialSilenceTimeout: 1,
        InitialBabbleTimeout: 2,
      },
      AudioConfig: {
        fromDefaultMicrophoneInput: () => {
          const config = { microphone: true, deviceId: '' };
          microphoneConfigs.push(config);
          return config;
        },
        fromMicrophoneInput: (deviceId) => {
          const config = { microphone: true, deviceId };
          microphoneConfigs.push(config);
          return config;
        },
        fromStreamInput: (stream) => {
          const config = { stream };
          streamConfigs.push(config);
          return config;
        },
      },
      SpeechRecognizer: {
        FromConfig: () => new FakeRecognizer(),
      },
      ResultReason: {
        NoMatch: 'no-match',
        RecognizedSpeech: 'recognized',
      },
      PropertyId: {
        SpeechServiceConnection_LanguageIdMode: 'language-id-mode',
      },
    },
  };
}

function tokenFetch(payload = {}) {
  return async () =>
    new Response(
      JSON.stringify({
        token: 'token',
        region: 'japaneast',
        languages: ['ja-JP', 'en-US'],
        ...payload,
      }),
      { headers: { 'Content-Type': 'application/json' } },
    );
}

test('start and stop return combined final text and detected language', async () => {
  const { sdk, instances } = createSpeechSdk({
    results: [
      { text: 'こんにちは', language: 'ja-JP' },
      { text: 'おすすめです', language: 'ja-JP' },
    ],
  });
  const states = [];
  const voice = new VoiceInputController({
    speechSdk: sdk,
    fetchImpl: tokenFetch(),
    onStateChange: (state) => states.push(state),
  });

  await voice.start();
  const result = await voice.stop();

  assert.deepEqual(result, {
    text: 'こんにちは おすすめです',
    detectedLanguage: 'ja-JP',
    segments: [
      { text: 'こんにちは', language: 'ja-JP' },
      { text: 'おすすめです', language: 'ja-JP' },
    ],
  });
  assert.deepEqual(states, ['starting', 'listening', 'stopping', 'idle']);
  assert.equal(instances[0].closed, true);
  assert.equal(voice.state, 'idle');
});

test('automatic language recognition lets the SDK select its endpoint from the OAuth region', async () => {
  const { sdk, speechConfigs } = createSpeechSdk({
    results: [{ text: '你好', language: 'zh-CN' }],
  });
  const voice = new VoiceInputController({ speechSdk: sdk, fetchImpl: tokenFetch() });

  await voice.start();
  await voice.stop();

  assert.equal(speechConfigs[0].mode, 'region');
  assert.equal(speechConfigs[0].token, 'token');
  assert.equal(speechConfigs[0].region, 'japaneast');
  assert.equal(speechConfigs[0].properties['language-id-mode'], 'Continuous');
});

test('uses the selected browser microphone instead of the system default', async () => {
  const { sdk, microphoneConfigs } = createSpeechSdk({
    results: [{ text: '你好', language: 'zh-CN' }],
  });
  const voice = new VoiceInputController({
    speechSdk: sdk,
    fetchImpl: tokenFetch(),
    microphoneDeviceId: 'external-microphone',
  });

  await voice.start();
  await voice.stop();

  assert.equal(microphoneConfigs[0].deviceId, 'external-microphone');
});

test('reuses a valid token fetched while the page checks service readiness', async () => {
  const { sdk } = createSpeechSdk({
    results: [{ text: '你好', language: 'zh-CN' }],
  });
  let fetchCalls = 0;
  const voice = new VoiceInputController({
    speechSdk: sdk,
    initialToken: {
      token: 'ready-token',
      region: 'japaneast',
      languages: ['ja-JP', 'en-US', 'zh-CN', 'ko-KR'],
      expiresInSeconds: 3500,
    },
    fetchImpl: async () => {
      fetchCalls += 1;
      return tokenFetch()();
    },
  });

  await voice.start();
  await voice.stop();

  assert.equal(fetchCalls, 0);
});

test('uses one shared browser MediaStream and closes its tracks after recognition', async () => {
  const { sdk, streamConfigs } = createSpeechSdk({
    results: [{ text: '你好', language: 'zh-CN' }],
  });
  const track = { stopped: false, stop() { this.stopped = true; } };
  const stream = { getTracks: () => [track] };
  const requestedDevices = [];
  const voice = new VoiceInputController({
    speechSdk: sdk,
    fetchImpl: tokenFetch(),
    microphoneDeviceId: 'jabra-microphone',
    mediaStreamFactory: async (deviceId) => {
      requestedDevices.push(deviceId);
      return stream;
    },
  });

  await voice.start();
  await voice.stop();

  assert.deepEqual(requestedDevices, ['jabra-microphone']);
  assert.equal(streamConfigs[0].stream, stream);
  assert.equal(track.stopped, true);
});

test('stop rejects when no speech was recognized and still closes resources', async () => {
  const { sdk, instances } = createSpeechSdk();
  const voice = new VoiceInputController({ speechSdk: sdk, fetchImpl: tokenFetch() });

  await voice.start();
  await assert.rejects(
    voice.stop(),
    (error) => error instanceof VoiceInputError && error.code === 'NO_SPEECH',
  );
  assert.equal(instances[0].closed, true);
  assert.equal(voice.state, 'idle');
});

test('stop waits for final recognized events after the SDK stop callback', async () => {
  const { sdk } = createSpeechSdk({
    results: [{ text: 'おすすめです', language: 'ja-JP' }],
    resultsAfterStopCallback: true,
  });
  const voice = new VoiceInputController({ speechSdk: sdk, fetchImpl: tokenFetch() });

  await voice.start();
  const result = await voice.stop();

  assert.equal(result.text, 'おすすめです');
  assert.equal(result.detectedLanguage, 'ja-JP');
});

test('stop lets an active utterance finish before stopping the SDK', async () => {
  const { sdk } = createSpeechSdk({
    results: [{ text: '你好', language: 'zh-CN' }],
    resultsBeforeStopDelayMs: 20,
  });
  const voice = new VoiceInputController({ speechSdk: sdk, fetchImpl: tokenFetch() });

  await voice.start();
  const result = await voice.stop();

  assert.equal(result.text, '你好');
  assert.equal(result.detectedLanguage, 'zh-CN');
});

test('NoMatch reports when language identification succeeded but transcription failed', async () => {
  const { sdk } = createSpeechSdk({ noMatchReason: 0, noMatchLanguage: 'zh-CN' });
  const diagnostics = [];
  const voice = new VoiceInputController({
    speechSdk: sdk,
    fetchImpl: tokenFetch(),
    onDiagnostic: (event) => diagnostics.push(event),
  });

  await voice.start();
  await assert.rejects(
    voice.stop(),
    (error) =>
      error instanceof VoiceInputError &&
      error.code === 'SPEECH_NOT_RECOGNIZED' &&
      /zh-CN/.test(error.message),
  );
  assert.ok(diagnostics.some((event) => event.type === 'speech-start-detected'));
  assert.ok(
    diagnostics.some(
      (event) =>
        event.type === 'no-match' && event.reason === 0 && event.language === 'zh-CN',
    ),
  );
});

test('NoMatch reports when Azure could not identify a candidate language', async () => {
  const { sdk } = createSpeechSdk({ noMatchReason: 0, noMatchLanguage: 'unknown' });
  const diagnostics = [];
  const voice = new VoiceInputController({
    speechSdk: sdk,
    fetchImpl: tokenFetch(),
    onDiagnostic: (event) => diagnostics.push(event),
  });

  await voice.start();
  await assert.rejects(
    voice.stop(),
    (error) => error.code === 'LANGUAGE_NOT_IDENTIFIED',
  );
  assert.ok(
    diagnostics.some(
      (event) => event.type === 'no-match' && event.language === '',
    ),
  );
});

test('NoMatch without a speech-start event reports unusable microphone audio', async () => {
  const { sdk } = createSpeechSdk({
    noMatchReason: 0,
    noMatchLanguage: 'unknown',
    speechDetected: false,
  });
  const diagnostics = [];
  const voice = new VoiceInputController({
    speechSdk: sdk,
    fetchImpl: tokenFetch(),
    onDiagnostic: (event) => diagnostics.push(event),
  });

  await voice.start();
  await assert.rejects(voice.stop(), (error) => error.code === 'NO_SPEECH');
  assert.ok(
    diagnostics.some(
      (event) => event.type === 'no-match' && event.speechDetected === false,
    ),
  );
});

test('initial silence timeout reports that Azure did not receive speech', async () => {
  const { sdk } = createSpeechSdk({ noMatchReason: 1 });
  const voice = new VoiceInputController({ speechSdk: sdk, fetchImpl: tokenFetch() });

  await voice.start();
  await assert.rejects(
    voice.stop(),
    (error) => error.code === 'INITIAL_SILENCE_TIMEOUT',
  );
});

test('Azure cancellation is returned as a normalized error', async () => {
  const { sdk } = createSpeechSdk({
    canceled: { errorDetails: 'connection dropped' },
  });
  const voice = new VoiceInputController({ speechSdk: sdk, fetchImpl: tokenFetch() });

  await voice.start();
  await assert.rejects(
    voice.stop(),
    (error) => error.code === 'RECOGNITION_CANCELED' && /connection dropped/.test(error.message),
  );
});

test('invalid state transitions are rejected', async () => {
  const { sdk } = createSpeechSdk();
  const voice = new VoiceInputController({ speechSdk: sdk, fetchImpl: tokenFetch() });

  await assert.rejects(
    voice.stop(),
    (error) => error instanceof VoiceInputError && error.code === 'INVALID_STATE',
  );
  await voice.start();
  await assert.rejects(voice.start(), (error) => error.code === 'INVALID_STATE');
  await voice.cancel();
});

test('stop waits for recognition startup to support short push-to-talk presses', async () => {
  let releaseStart;
  const startGate = new Promise((resolve) => {
    releaseStart = resolve;
  });
  const { sdk } = createSpeechSdk({
    startGate,
    results: [{ text: 'hello', language: 'en-US' }],
  });
  const voice = new VoiceInputController({ speechSdk: sdk, fetchImpl: tokenFetch() });

  const starting = voice.start();
  await Promise.resolve();
  const stopping = voice.stop();
  releaseStart();

  await starting;
  assert.equal((await stopping).text, 'hello');
});

test('microphone permission errors are normalized and controller becomes reusable', async () => {
  const { sdk, instances } = createSpeechSdk({ startError: 'NotAllowedError: permission denied' });
  const voice = new VoiceInputController({ speechSdk: sdk, fetchImpl: tokenFetch() });

  await assert.rejects(
    voice.start(),
    (error) => error.code === 'MICROPHONE_DENIED',
  );
  assert.equal(instances[0].closed, true);
  assert.equal(voice.state, 'idle');
});

test('recognition startup errors retain safe Azure details', async () => {
  const { sdk } = createSpeechSdk({ startError: 'WebSocket error code: 1006' });
  const voice = new VoiceInputController({ speechSdk: sdk, fetchImpl: tokenFetch() });

  await assert.rejects(
    voice.start(),
    (error) =>
      error.code === 'RECOGNITION_FAILED' &&
      /WebSocket error code: 1006/.test(error.message),
  );
});

test('invalid token responses fail before microphone recognition starts', async () => {
  const { sdk, instances } = createSpeechSdk();
  const voice = new VoiceInputController({
    speechSdk: sdk,
    fetchImpl: tokenFetch({ languages: [] }),
  });

  await assert.rejects(voice.start(), (error) => error.code === 'TOKEN_FAILED');
  assert.equal(instances.length, 0);
  assert.equal(voice.state, 'idle');
});

test('token fetch uses the global receiver for WebKit compatibility', async () => {
  const { sdk } = createSpeechSdk();
  let receiver;
  function contextSensitiveFetch() {
    receiver = this;
    return tokenFetch()();
  }
  const voice = new VoiceInputController({
    speechSdk: sdk,
    fetchImpl: contextSensitiveFetch,
  });

  await voice.start();
  await voice.cancel();

  assert.equal(receiver, globalThis);
});
