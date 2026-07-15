# Speech Debug Page Design

## Goal

Provide a small browser page for manually testing PromoLingo's real Azure Speech-to-Text flow before the production frontend is available.

## Delivery

The existing Express server hosts the page at `/speech-debug/`. The page and `/api/speech/token` share an origin, so local testing does not need CORS configuration or another frontend server.

The page loads Microsoft's browser Speech SDK, imports the existing framework-independent `VoiceInputController`, and never displays or logs the authorization token.

## Interface

The page contains:

- a token-service readiness indicator;
- a mode selector for click-to-toggle and push-to-talk;
- one primary microphone button;
- visible recognition state;
- detected language and final transcript;
- expandable segment details;
- concise error codes and a reset action.

Only one interaction mode is active at a time so click and pointer events cannot trigger duplicate recognition operations.

## Server Integration

Express serves:

- `server/public/speech-debug/index.html` at `/speech-debug/`;
- `server/public/speech-debug/speech-debug.js` as the page controller;
- the existing `packages/voice-input/src` modules under a debug-only static path.

The Microsoft Speech SDK is loaded from Microsoft's official browser package URL to avoid adding a frontend build system for this temporary page.

## States and Errors

The page maps controller states (`idle`, `starting`, `listening`, `stopping`, `error`) to visible labels and disables incompatible controls. It surfaces normalized controller errors without exposing credentials or raw tokens.

## Verification

Server tests verify the page and module assets are reachable. Existing backend and controller suites remain green. Manual browser verification checks page load, token readiness, microphone permission, recording controls, detected language, and returned text.
