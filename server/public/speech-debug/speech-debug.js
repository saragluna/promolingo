import { VoiceInputController } from '/speech-debug/voice-input/index.js';

const elements = {
  serviceStatus: document.querySelector('#serviceStatus'),
  serviceStatusText: document.querySelector('#serviceStatusText'),
  statePill: document.querySelector('#statePill'),
  stateText: document.querySelector('#stateText'),
  microphoneSelect: document.querySelector('#microphoneSelect'),
  refreshMicrophones: document.querySelector('#refreshMicrophones'),
  microphoneStatus: document.querySelector('#microphoneStatus'),
  modeSwitch: document.querySelector('#modeSwitch'),
  modeInputs: [...document.querySelectorAll('input[name="mode"]')],
  micButton: document.querySelector('#micButton'),
  micButtonText: document.querySelector('#micButtonText'),
  interactionHint: document.querySelector('#interactionHint'),
  audioDiagnostics: document.querySelector('#audioDiagnostics'),
  azureSessionText: document.querySelector('#azureSessionText'),
  azureSignalText: document.querySelector('#azureSignalText'),
  inputLevelBar: document.querySelector('#inputLevelBar'),
  inputLevelText: document.querySelector('#inputLevelText'),
  diagnosticDetail: document.querySelector('#diagnosticDetail'),
  errorPanel: document.querySelector('#errorPanel'),
  errorCode: document.querySelector('#errorCode'),
  errorMessage: document.querySelector('#errorMessage'),
  retryButton: document.querySelector('#retryButton'),
  clearButton: document.querySelector('#clearButton'),
  detectedLanguage: document.querySelector('#detectedLanguage'),
  candidateLanguages: document.querySelector('#candidateLanguages'),
  transcript: document.querySelector('#transcript'),
  segmentsOutput: document.querySelector('#segmentsOutput'),
  segmentsDetails: document.querySelector('#segmentsDetails'),
};

const stateLabels = {
  idle: '准备就绪',
  starting: '正在连接',
  listening: '正在聆听',
  stopping: '正在完成转写',
  error: '识别失败',
};

let voice = null;
let serviceReady = false;
let serviceTokenInfo = null;
let activeMode = 'toggle';
let operation = Promise.resolve();
let meterContext = null;
let meterSource = null;
let meterFrame = null;

function enqueue(task) {
  operation = operation.then(task).catch(showError);
  return operation;
}

function updateControls(state = voice?.state || 'idle') {
  elements.statePill.dataset.state = state;
  elements.stateText.textContent = stateLabels[state] || state;
  elements.micButton.dataset.listening = String(state === 'listening');
  elements.micButton.dataset.active = String(state === 'starting' || state === 'listening');

  const busy = state === 'starting' || state === 'stopping';
  elements.modeSwitch.setAttribute('aria-disabled', String(state !== 'idle'));
  elements.modeInputs.forEach((input) => {
    input.disabled = state !== 'idle';
  });
  elements.microphoneSelect.disabled = state !== 'idle';
  elements.refreshMicrophones.disabled = state !== 'idle';
  elements.micButton.disabled = !serviceReady || state === 'stopping';

  if (!serviceReady) {
    elements.micButtonText.textContent = '等待服务';
  } else if (state === 'starting') {
    elements.micButtonText.textContent = '正在连接…';
  } else if (state === 'stopping') {
    elements.micButtonText.textContent = '正在转写…';
  } else if (activeMode === 'hold') {
    elements.micButtonText.textContent = state === 'listening' ? '松开停止' : '按住说话';
  } else {
    elements.micButtonText.textContent = state === 'listening' ? '停止并转写' : '开始录音';
  }

  elements.micButton.setAttribute('aria-busy', String(busy));
}

function setMode(mode) {
  activeMode = mode;
  elements.interactionHint.textContent =
    mode === 'hold'
      ? '按住按钮开始说话，松开后停止并返回最终文字。'
      : '点击一次开始说话，再点击一次停止并返回文字。';
  updateControls();
}

function createVoice() {
  voice = new VoiceInputController({
    speechSdk: window.SpeechSDK,
    tokenUrl: '/api/speech/token',
    initialToken: serviceTokenInfo,
    microphoneDeviceId: elements.microphoneSelect.value,
    mediaStreamFactory: (deviceId) =>
      navigator.mediaDevices.getUserMedia({
        audio: deviceId
          ? {
              deviceId: { exact: deviceId },
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            }
          : true,
      }),
    onStateChange: updateControls,
    onDiagnostic: handleDiagnostic,
  });
}

function stopAudioMeter() {
  if (meterFrame !== null) cancelAnimationFrame(meterFrame);
  meterFrame = null;
  meterSource?.disconnect();
  meterSource = null;
  meterContext?.close();
  meterContext = null;
  elements.inputLevelBar.style.width = '0%';
  elements.inputLevelText.textContent = '等待麦克风音量';
}

async function startAudioMeter(stream) {
  stopAudioMeter();
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) {
    elements.inputLevelText.textContent = '浏览器不支持音量检测';
    return;
  }

  meterContext = new AudioContext();
  await meterContext.resume();
  const analyser = meterContext.createAnalyser();
  analyser.fftSize = 256;
  meterSource = meterContext.createMediaStreamSource(stream);
  meterSource.connect(analyser);
  const samples = new Uint8Array(analyser.fftSize);

  const updateMeter = () => {
    analyser.getByteTimeDomainData(samples);
    let sumSquares = 0;
    for (const sample of samples) {
      const centered = (sample - 128) / 128;
      sumSquares += centered * centered;
    }
    const rms = Math.sqrt(sumSquares / samples.length);
    const level = Math.min(100, Math.round(rms * 500));
    elements.inputLevelBar.style.width = `${level}%`;
    elements.inputLevelText.textContent = level < 3 ? '未检测到输入音量' : `输入音量 ${level}%`;
    meterFrame = requestAnimationFrame(updateMeter);
  };
  updateMeter();
}

async function loadMicrophones({ requestPermission = false } = {}) {
  if (!navigator.mediaDevices?.enumerateDevices) {
    elements.microphoneStatus.textContent = '当前浏览器不支持列出录音设备。';
    return;
  }

  let permissionStream = null;
  try {
    if (requestPermission) {
      permissionStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    }

    const previousValue = elements.microphoneSelect.value;
    const devices = (await navigator.mediaDevices.enumerateDevices()).filter(
      (device) => device.kind === 'audioinput' && device.deviceId !== 'default',
    );
    elements.microphoneSelect.replaceChildren();
    elements.microphoneSelect.add(new Option('系统默认麦克风', ''));
    devices.forEach((device, index) => {
      elements.microphoneSelect.add(
        new Option(device.label || `麦克风 ${index + 1}`, device.deviceId),
      );
    });

    if ([...elements.microphoneSelect.options].some((option) => option.value === previousValue)) {
      elements.microphoneSelect.value = previousValue;
    }
    elements.microphoneStatus.textContent = devices.length
      ? `找到 ${devices.length} 个麦克风；请选择正在使用的设备。`
      : '未发现可选择的麦克风，将使用系统默认设备。';
    createVoice();
  } catch (error) {
    elements.microphoneStatus.textContent = `无法读取麦克风：${error.message}`;
    throw error;
  } finally {
    permissionStream?.getTracks().forEach((track) => track.stop());
  }
}

function clearError() {
  elements.errorPanel.hidden = true;
  elements.errorCode.textContent = '';
  elements.errorMessage.textContent = '';
}

function showError(error) {
  const code = error?.code || 'UNEXPECTED_ERROR';
  const message = error?.message || String(error || '未知错误');
  elements.errorCode.textContent = code;
  elements.errorMessage.textContent = message;
  elements.errorPanel.hidden = false;
  elements.audioDiagnostics.dataset.tone = 'error';
  updateControls();
}

function resetDiagnostics() {
  stopAudioMeter();
  elements.audioDiagnostics.dataset.tone = 'idle';
  elements.azureSessionText.textContent = '正在连接';
  elements.azureSignalText.textContent = '等待语音';
  elements.diagnosticDetail.textContent = '请持续说话，观察 Azure SDK 状态。';
}

function handleDiagnostic(event) {
  switch (event.type) {
    case 'audio-stream-started':
      startAudioMeter(event.stream).catch(() => {
        elements.inputLevelText.textContent = '音量检测启动失败';
      });
      break;
    case 'audio-stream-stopped':
      stopAudioMeter();
      break;
    case 'session-started':
      elements.azureSessionText.textContent = '会话已连接';
      elements.diagnosticDetail.textContent = 'Azure 会话已连接，正在等待语音。';
      break;
    case 'speech-start-detected':
      elements.azureSignalText.textContent = '已检测到语音';
      elements.audioDiagnostics.dataset.tone = 'active';
      elements.diagnosticDetail.textContent = 'Azure 已检测到语音开始，正在识别文字。';
      break;
    case 'recognizing':
      if (event.text) {
        elements.azureSignalText.textContent = '正在识别';
        elements.diagnosticDetail.textContent = `临时结果：${event.text}`;
      }
      break;
    case 'recognized':
      elements.azureSignalText.textContent = '已返回文字';
      elements.diagnosticDetail.textContent = `最终片段：${event.text}`;
      break;
    case 'no-match': {
      const reasons = window.SpeechSDK?.NoMatchReason || {};
      const reasonText =
        event.reason === reasons.InitialSilenceTimeout
          ? '只收到静音，等待语音超时'
          : event.reason === reasons.InitialBabbleTimeout
            ? '只检测到噪音，等待语音超时'
            : event.reason === reasons.NotRecognized
              ? event.language
                ? `已识别语言 ${event.language}，但无法转写文字`
                : event.speechDetected
                  ? 'Azure 检测到语音，但无法判断候选语言'
                  : '所选麦克风没有送入可用语音'
              : `无法识别，原因代码 ${String(event.reason)}`;
      elements.detectedLanguage.textContent = event.language || '未知';
      elements.azureSignalText.textContent = 'NoMatch';
      elements.diagnosticDetail.textContent = reasonText;
      elements.audioDiagnostics.dataset.tone = 'error';
      break;
    }
  }
}

function clearResult() {
  elements.detectedLanguage.textContent = '—';
  elements.transcript.dataset.empty = 'true';
  elements.transcript.textContent = '停止录音后，最终文字会显示在这里。';
  elements.segmentsOutput.textContent = '[]';
  elements.segmentsDetails.open = false;
}

function showResult(result) {
  elements.detectedLanguage.textContent = result.detectedLanguage || '未识别';
  elements.transcript.dataset.empty = 'false';
  elements.transcript.textContent = result.text;
  elements.segmentsOutput.textContent = JSON.stringify(result.segments, null, 2);
}

async function startRecognition() {
  if (!voice || voice.state !== 'idle') return;
  clearError();
  clearResult();
  resetDiagnostics();
  const startedAt = performance.now();
  await voice.start();
  const connectionSeconds = (performance.now() - startedAt) / 1000;
  elements.azureSessionText.textContent = `会话已连接 · ${connectionSeconds.toFixed(2)}s`;
}

async function stopRecognition() {
  if (!voice || (voice.state !== 'listening' && voice.state !== 'starting')) return;
  const result = await voice.stop();
  showResult(result);
}

async function checkService() {
  serviceReady = false;
  serviceTokenInfo = null;
  elements.serviceStatus.dataset.tone = 'checking';
  elements.serviceStatusText.textContent = '正在检查 Token 服务';
  updateControls();
  clearError();

  if (!window.SpeechSDK) {
    elements.serviceStatus.dataset.tone = 'error';
    elements.serviceStatusText.textContent = 'Speech SDK 加载失败';
    showError({ code: 'SDK_LOAD_FAILED', message: '无法加载 Microsoft Speech SDK。' });
    return;
  }

  try {
    const response = await fetch('/api/speech/token', {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(body.error || `Token 服务返回 ${response.status}`);
    }

    const tokenInfo = await response.json();
    if (!tokenInfo.region || !Array.isArray(tokenInfo.languages)) {
      throw new Error('Token 服务响应缺少 Region 或候选语言。');
    }

    elements.candidateLanguages.textContent = tokenInfo.languages.join(', ');
    serviceTokenInfo = tokenInfo;
    elements.serviceStatus.dataset.tone = 'ready';
    elements.serviceStatusText.textContent = `Azure 已就绪 · ${tokenInfo.region}`;
    serviceReady = true;
    createVoice();
    await loadMicrophones();
    updateControls();
  } catch (error) {
    elements.serviceStatus.dataset.tone = 'error';
    elements.serviceStatusText.textContent = 'Token 服务不可用';
    showError({ code: 'TOKEN_CHECK_FAILED', message: error.message });
  }
}

elements.modeInputs.forEach((input) => {
  input.addEventListener('change', () => {
    if (input.checked) setMode(input.value);
  });
});

elements.microphoneSelect.addEventListener('change', () => {
  elements.microphoneStatus.textContent = elements.microphoneSelect.value
    ? `已选择：${elements.microphoneSelect.selectedOptions[0].textContent}`
    : '将使用浏览器的系统默认输入设备。';
  createVoice();
});

elements.refreshMicrophones.addEventListener('click', () => {
  enqueue(() => loadMicrophones({ requestPermission: true }));
});

elements.micButton.addEventListener('click', () => {
  if (activeMode !== 'toggle') return;
  if (voice?.state === 'idle') {
    enqueue(startRecognition);
  } else {
    enqueue(stopRecognition);
  }
});

elements.micButton.addEventListener('pointerdown', (event) => {
  if (activeMode !== 'hold' || elements.micButton.disabled) return;
  event.preventDefault();
  elements.micButton.setPointerCapture?.(event.pointerId);
  enqueue(startRecognition);
});

elements.micButton.addEventListener('pointerup', (event) => {
  if (activeMode !== 'hold') return;
  event.preventDefault();
  enqueue(stopRecognition);
});

elements.micButton.addEventListener('pointercancel', () => {
  if (activeMode === 'hold') enqueue(stopRecognition);
});

elements.micButton.addEventListener('keydown', (event) => {
  if (activeMode !== 'hold' || event.repeat || ![' ', 'Enter'].includes(event.key)) return;
  event.preventDefault();
  enqueue(startRecognition);
});

elements.micButton.addEventListener('keyup', (event) => {
  if (activeMode !== 'hold' || ![' ', 'Enter'].includes(event.key)) return;
  event.preventDefault();
  enqueue(stopRecognition);
});

elements.retryButton.addEventListener('click', () => enqueue(checkService));
elements.clearButton.addEventListener('click', clearResult);

window.addEventListener('pagehide', () => {
  stopAudioMeter();
  voice?.cancel();
});

setMode('toggle');
checkService();
