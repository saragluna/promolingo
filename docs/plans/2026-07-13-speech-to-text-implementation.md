# Speech-to-Text Implementation Plan

1. Extend server configuration and `.env.example` with Azure Speech OAuth identity, optional key fallback, region, and candidate languages.
2. Add a token service that prefers `DefaultAzureCredential` and produces the Speech SDK OAuth token format, with an optional key exchange fallback and controlled errors.
3. Add and mount `GET /api/speech/token`, including `Cache-Control: no-store`.
4. Add a framework-independent `@promolingo/voice-input` JavaScript module with start, stop, cancel, state notifications, auto language detection, and normalized errors.
5. Unit test the token service, HTTP route, and browser controller with injected fakes.
6. Update backend and voice-module documentation, run both test suites, and inspect the final diff.
