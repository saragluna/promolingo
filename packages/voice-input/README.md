# `@promolingo/voice-input`

Framework-independent browser voice input for PromoLingo. The module uses the
Azure Speech JavaScript SDK but receives it as a dependency, so the future
frontend can use its own bundler and SDK version.

```js
import * as SpeechSDK from 'microsoft-cognitiveservices-speech-sdk';
import { VoiceInputController } from '@promolingo/voice-input';

const voice = new VoiceInputController({
  speechSdk: SpeechSDK,
  tokenUrl: '/api/speech/token',
  onStateChange: (state) => console.log(state),
});

await voice.start();
const { text, detectedLanguage } = await voice.stop();
```

For a click-to-toggle button, call `start()` on the first click and `stop()` on
the second. For push-to-talk, call `start()` on pointer down and `stop()` on
pointer up. `stop()` safely waits if startup is still in progress, so a short
press is supported. Call and await `cancel()` when a component unmounts.

The backend token endpoint and the frontend page must be served over HTTPS in
production for browser microphone access.
