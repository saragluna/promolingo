import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import speechsdk from 'microsoft-cognitiveservices-speech-sdk';
import { createApp } from '../src/app.js';

const fixtureDir = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');

let server;
let baseUrl;

before(async () => {
  server = createApp().listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });

  const address = server.address();
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  if (server?.listening) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});

async function requestSpeechAccess() {
  const response = await fetch(`${baseUrl}/api/speech/token`);
  const body = await response.json();

  assert.equal(response.status, 200, body.error || 'Speech token request failed');
  assert.equal(typeof body.token, 'string');
  assert.ok(body.token.length > 0);
  assert.equal(typeof body.region, 'string');
  assert.ok(Array.isArray(body.languages));

  return body;
}

async function recognizeFixture(filename) {
  const access = await requestSpeechAccess();
  const audioBytes = await readFile(join(fixtureDir, filename));
  const speechConfig = speechsdk.SpeechConfig.fromAuthorizationToken(
    access.token,
    access.region,
  );
  speechConfig.setProperty(
    speechsdk.PropertyId.SpeechServiceConnection_InitialSilenceTimeoutMs,
    '3000',
  );
  const autoDetectConfig = speechsdk.AutoDetectSourceLanguageConfig.fromLanguages(
    access.languages,
  );
  const audioConfig = speechsdk.AudioConfig.fromWavFileInput(
    audioBytes,
    basename(filename),
  );
  const recognizer = speechsdk.SpeechRecognizer.FromConfig(
    speechConfig,
    autoDetectConfig,
    audioConfig,
  );

  try {
    return await new Promise((resolve, reject) => {
      recognizer.recognizeOnceAsync(resolve, reject);
    });
  } finally {
    recognizer.close();
  }
}

async function recognizeFixtureContinuously(filename) {
  const access = await requestSpeechAccess();
  const audioBytes = await readFile(join(fixtureDir, filename));
  const speechConfig = speechsdk.SpeechConfig.fromAuthorizationToken(
    access.token,
    access.region,
  );
  speechConfig.setProperty(
    speechsdk.PropertyId.SpeechServiceConnection_LanguageIdMode,
    'Continuous',
  );
  const autoDetectConfig = speechsdk.AutoDetectSourceLanguageConfig.fromLanguages(
    access.languages,
  );
  const audioConfig = speechsdk.AudioConfig.fromWavFileInput(
    audioBytes,
    basename(filename),
  );
  const recognizer = speechsdk.SpeechRecognizer.FromConfig(
    speechConfig,
    autoDetectConfig,
    audioConfig,
  );
  const segments = [];

  recognizer.recognized = (_sender, event) => {
    if (event.result.reason !== speechsdk.ResultReason.RecognizedSpeech) return;
    const detected = speechsdk.AutoDetectSourceLanguageResult.fromResult(event.result);
    segments.push({ text: event.result.text, language: detected.language });
  };

  try {
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error('Continuous recognition did not finish')),
        20_000,
      );
      const finish = (callback) => (value) => {
        clearTimeout(timeout);
        callback(value);
      };
      recognizer.sessionStopped = (_sender, event) => finish(resolve)(event);
      recognizer.canceled = (_sender, event) => {
        if (event.reason === speechsdk.CancellationReason.EndOfStream) {
          finish(resolve)(event);
          return;
        }
        finish((cancellation) =>
          reject(
            new Error(
              cancellation.errorDetails ||
                `Continuous recognition was canceled: reason=${cancellation.reason}, code=${cancellation.errorCode}`,
            ),
          ),
        )(event);
      };
      recognizer.startContinuousRecognitionAsync(() => {}, finish(reject));
    });
    await new Promise((resolve, reject) => {
      recognizer.stopContinuousRecognitionAsync(resolve, reject);
    });
    return segments;
  } finally {
    recognizer.close();
  }
}

test('recognizes a short English WAV and identifies en-US', { timeout: 30_000 }, async (t) => {
  const result = await recognizeFixture('en-US.wav');
  const detected = speechsdk.AutoDetectSourceLanguageResult.fromResult(result);

  t.diagnostic(`en-US => ${detected.language}: ${result.text}`);
  assert.equal(result.reason, speechsdk.ResultReason.RecognizedSpeech, result.errorDetails);
  assert.equal(detected.language, 'en-US');
  assert.match(result.text, /PromoLingo|special|sushi/i);
});

test('recognizes a short Mandarin WAV and identifies zh-CN', { timeout: 30_000 }, async (t) => {
  const result = await recognizeFixture('zh-CN.wav');
  const detected = speechsdk.AutoDetectSourceLanguageResult.fromResult(result);

  t.diagnostic(`zh-CN => ${detected.language}: ${result.text}`);
  assert.equal(result.reason, speechsdk.ResultReason.RecognizedSpeech, result.errorDetails);
  assert.equal(detected.language, 'zh-CN');
  assert.match(result.text, /欢迎|菜单|寿司/);
});

test('continuous language identification recognizes a short Mandarin WAV', { timeout: 30_000 }, async (t) => {
  const segments = await recognizeFixtureContinuously('zh-CN.wav');

  t.diagnostic(`continuous zh-CN => ${JSON.stringify(segments)}`);
  assert.ok(segments.some((segment) => segment.language === 'zh-CN'));
  assert.match(segments.map((segment) => segment.text).join(' '), /欢迎|菜单|寿司/);
});

test('recognizes a short Japanese WAV and identifies ja-JP', { timeout: 30_000 }, async (t) => {
  const result = await recognizeFixture('ja-JP.wav');
  const detected = speechsdk.AutoDetectSourceLanguageResult.fromResult(result);

  t.diagnostic(`ja-JP => ${detected.language}: ${result.text}`);
  assert.equal(result.reason, speechsdk.ResultReason.RecognizedSpeech, result.errorDetails);
  assert.equal(detected.language, 'ja-JP');
  assert.match(result.text, /ようこそ|メニュー|寿司/);
});

test('returns NoMatch for a silent WAV', { timeout: 30_000 }, async (t) => {
  const result = await recognizeFixture('silence.wav');
  const noMatch = speechsdk.NoMatchDetails.fromResult(result);

  t.diagnostic(`silence => ${speechsdk.NoMatchReason[noMatch.reason] || noMatch.reason}`);
  assert.equal(result.reason, speechsdk.ResultReason.NoMatch, result.errorDetails);
  assert.ok(!result.text);
});
