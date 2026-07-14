# Speech-to-Text Voice Input Design

## Goal

Add a reusable voice-input capability for PromoLingo. A browser user can start speaking by clicking or holding a voice button, stop by clicking again or releasing the button, and receive one final transcription after recording stops.

The first version automatically identifies the spoken language from a configurable candidate list and does not store audio.

## Context

PR #2 establishes the backend as Node.js 20 with Express 5, ES modules, centralized environment configuration, and `node:test`. The speech capability will use the same runtime instead of adding a Python service.

The frontend has not been committed yet, so browser behavior must remain framework-independent and easy to wrap in React, Vue, or another UI framework later.

## Architecture

The browser uses the Azure Speech JavaScript SDK to capture microphone audio and stream it directly to Azure Speech. The PromoLingo backend uses Microsoft Entra ID by default and exposes a short-lived authorization endpoint for the browser. A resource-key exchange remains available as an optional compatibility fallback.

```text
Voice button
  -> framework-independent VoiceInputController
  -> Azure Speech JavaScript SDK
  -> final text and detected language

VoiceInputController
  -> GET /api/speech/token
  -> PromoLingo Express server
  -> Azure Speech token service
```

The backend never receives or stores microphone audio.

## Backend Components

### Configuration

Extend `server/src/config.js` with:

- `AZURE_SPEECH_ENDPOINT`: resource endpoint used to issue a token.
- `AZURE_SPEECH_KEY`: optional subscription-key fallback, available only on the server.
- `AZURE_SPEECH_RESOURCE_ID`: full Azure resource ID used to construct the Speech OAuth authorization token.
- `AZURE_SPEECH_REGION`: Azure region required by the browser Speech SDK.
- `AZURE_SPEECH_LANGUAGES`: comma-separated language candidates.

The default candidate languages are `ja-JP,en-US,zh-CN,ko-KR`. Azure at-start
language identification supports at most four candidates, so the server keeps
only the first four configured values.

### Token service

`server/src/services/speechToken.js` uses `DefaultAzureCredential` to request an Entra token for the Cognitive Services scope. It wraps the result as `aad#<resource-id>#<token>`, as required by Speech SDK authentication. If no resource ID is configured and a key is present, it requests a short-lived token from the resource-specific `/sts/v1.0/issueToken` endpoint. It validates configuration, converts Azure failures into controlled errors, and supports dependency injection for tests.

### API route

`GET /api/speech/token` returns:

```json
{
  "token": "short-lived-token",
  "region": "eastus",
  "recognitionEndpoint": "wss://your-speech-resource.cognitiveservices.azure.com/stt/speech/universal/v2",
  "languages": ["ja-JP", "en-US", "zh-CN", "ko-KR"],
  "expiresInSeconds": 540
}
```

The response uses `Cache-Control: no-store`. The subscription key and resource
endpoint are never returned. `recognitionEndpoint` is the regional universal v2
Speech endpoint required for multilingual recognition. Its host is the resource
custom domain required by Microsoft Entra authentication, while the `/stt/speech/universal/v2`
path enables language identification.

## Browser Controller

The framework-independent controller owns recognition state and exposes:

```js
await voice.start();
const result = await voice.stop();
voice.cancel();
```

It uses continuous recognition internally so users can speak multiple phrases. Intermediate events are accumulated but not returned to the UI. Calling `stop()` waits for Azure to finish stopping and returns one result:

```json
{
  "text": "final combined transcription",
  "detectedLanguage": "ja-JP",
  "segments": [
    { "text": "first phrase", "language": "ja-JP" }
  ]
}
```

The UI can map click-to-toggle and press-to-talk gestures onto the same `start()` and `stop()` methods.

## Language Identification

Use at-start language identification because one recording is expected to contain one primary language. Azure compares the audio against the configured candidate languages. The candidate list can be narrowed by merchant location, but at-start detection is limited to four candidates. Supporting more candidates later requires switching to continuous language identification.

## State and Errors

Controller states are `idle`, `starting`, `listening`, `stopping`, and `error`. Invalid transitions such as starting twice are rejected predictably.

Errors are normalized into stable codes for:

- microphone permission denied;
- unsupported browser or missing microphone;
- token acquisition failure;
- Azure recognition cancellation;
- no speech recognized;
- invalid controller state;
- network or service failure.

The controller always closes the Azure recognizer when recognition stops, fails, or is cancelled.

## Security and Privacy

- Microsoft Entra authentication is preferred, so resource keys can remain disabled.
- If key fallback is used, the Azure Speech key remains server-side.
- Token responses are not cached.
- The server does not proxy or persist audio.
- Error responses do not reveal Azure credentials or raw upstream bodies.
- Production rate limiting and user authentication can be applied to `/api/speech/token` with the rest of the API once the application authentication model exists.

## Testing

Backend tests use the existing `node:test` setup and mock the Azure token request. They cover successful token issuance, missing configuration, upstream failure, response shape, and no-store headers.

Controller tests inject a fake Speech SDK. They cover start/stop, accumulated segments, language output, cancellation, invalid state transitions, empty speech, and cleanup after failures. Tests do not require an Azure account or microphone.

## Scope Boundaries

This module does not create the final visual button, choose a frontend framework, store audio, translate the transcription, or add application authentication. It provides the secure backend contract and reusable browser behavior that the future frontend button will call.
