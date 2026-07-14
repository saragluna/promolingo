import { VoiceInputController } from '/speech-debug/voice-input/index.js';

const elements = {
  serviceStatus: document.querySelector('#serviceStatus'),
  serviceStatusText: document.querySelector('#serviceStatusText'),
  statePill: document.querySelector('#statePill'),
  stateText: document.querySelector('#stateText'),
  modeSwitch: document.querySelector('#modeSwitch'),
  modeInputs: [...document.querySelectorAll('input[name="mode"]')],
  micButton: document.querySelector('#micButton'),
  micButtonText: document.querySelector('#micButtonText'),
  interactionHint: document.querySelector('#interactionHint'),
  audioDiagnostics: document.querySelector('#audioDiagnostics'),
  micSignalText: document.querySelector('#micSignalText'),
  azureSignalText: document.querySelector('#azureSignalText'),
  micLevelFill: document.querySelector('#micLevelFill'),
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
let activeMode = 'toggle';
let operation = Promise.resolve();
let micMonitor = null;
let heardLocalAudio = false;
let azureSpeechDetected = false;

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

function clearError() {
  elements.errorPanel.hidden = true;
  elements.errorCode.textContent = '';
  elements.errorMessage.textContent = '';
}

function showError(error) {
  let code = error?.code || 'UNEXPECTED_ERROR';
  let message = error?.message || String(error || '未知错误');
  const noSpeechCodes = new Set([
    'NO_SPEECH',
    'INITIAL_SILENCE_TIMEOUT',
    'INITIAL_BABBLE_TIMEOUT',
  ]);
  if (noSpeechCodes.has(code) && !heardLocalAudio) {
    code = 'MICROPHONE_SILENT';
    message = '浏览器没有检测到麦克风输入音量。请检查 Chrome 的麦克风设备和系统输入音量。';
  } else if (noSpeechCodes.has(code) && !azureSpeechDetected) {
    code = 'AUDIO_NOT_REACHING_AZURE';
    message = '浏览器检测到了音量，但 Azure 没有检测到语音开始。';
  }
  elements.errorCode.textContent = code;
  elements.errorMessage.textContent = message;
  elements.errorPanel.hidden = false;
  elements.audioDiagnostics.dataset.tone = 'error';
  updateControls();
}

function resetDiagnostics() {
  heardLocalAudio = false;
  azureSpeechDetected = false;
  elements.audioDiagnostics.dataset.tone = 'idle';
  elements.micSignalText.textContent = '正在等待音量';
  elements.azureSignalText.textContent = '正在连接会话';
  elements.micLevelFill.style.width = '0%';
  elements.diagnosticDetail.textContent = '请持续说话，观察音量条和 Azure 状态。';
}

async function startMicMonitor() {
  stopMicMonitor();
  if (!navigator.mediaDevices?.getUserMedia) {
    elements.micSignalText.textContent = '浏览器不支持音量检测';
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    const context = new AudioContextClass();
    await context.resume();
    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    const source = context.createMediaStreamSource(stream);
    source.connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);

    micMonitor = { stream, context, analyser, source, animationFrame: 0 };
    const updateLevel = () => {
      if (!micMonitor) return;
      analyser.getByteTimeDomainData(samples);
      let sumSquares = 0;
      for (const sample of samples) {
        const normalized = (sample - 128) / 128;
        sumSquares += normalized * normalized;
      }
      const rms = Math.sqrt(sumSquares / samples.length);
      const percentage = Math.min(100, Math.round(rms * 500));
      elements.micLevelFill.style.width = `${percentage}%`;
      if (rms >= 0.025) {
        heardLocalAudio = true;
        elements.micSignalText.textContent = '已检测到声音';
        elements.audioDiagnostics.dataset.tone = 'active';
      }
      micMonitor.animationFrame = requestAnimationFrame(updateLevel);
    };
    updateLevel();
  } catch (error) {
    elements.micSignalText.textContent = '无法读取麦克风';
    elements.diagnosticDetail.textContent = error?.message || '麦克风权限或设备不可用。';
    elements.audioDiagnostics.dataset.tone = 'error';
  }
}

function stopMicMonitor() {
  if (!micMonitor) return;
  cancelAnimationFrame(micMonitor.animationFrame);
  micMonitor.stream.getTracks().forEach((track) => track.stop());
  micMonitor.source.disconnect();
  micMonitor.analyser.disconnect();
  micMonitor.context.close();
  micMonitor = null;
  elements.micLevelFill.style.width = '0%';
}

function handleDiagnostic(event) {
  switch (event.type) {
    case 'session-started':
      elements.azureSignalText.textContent = '会话已连接';
      elements.diagnosticDetail.textContent = 'Azure 会话已连接，正在等待语音。';
      break;
    case 'speech-start-detected':
      azureSpeechDetected = true;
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
              ? '检测到语音，但无法识别文字'
              : `无法识别，原因代码 ${String(event.reason)}`;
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
  await startMicMonitor();
  try {
    await voice.start();
  } catch (error) {
    stopMicMonitor();
    throw error;
  }
}

async function stopRecognition() {
  if (!voice || (voice.state !== 'listening' && voice.state !== 'starting')) return;
  try {
    const result = await voice.stop();
    showResult(result);
  } finally {
    stopMicMonitor();
  }
}

async function checkService() {
  serviceReady = false;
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
    elements.serviceStatus.dataset.tone = 'ready';
    elements.serviceStatusText.textContent = `Azure 已就绪 · ${tokenInfo.region}`;
    serviceReady = true;
    voice = new VoiceInputController({
      speechSdk: window.SpeechSDK,
      tokenUrl: '/api/speech/token',
      onStateChange: updateControls,
      onDiagnostic: handleDiagnostic,
    });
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
  stopMicMonitor();
  voice?.cancel();
});

setMode('toggle');
checkService();
