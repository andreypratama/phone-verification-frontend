import {
  createBackendSettingsStore,
  clearPersistedSession,
  createInitialState,
  deriveCountdown,
  formatDisplayPhone,
  mapApiError,
  normalizePhoneInput,
  persistSession,
  restoreSession,
  shouldStopPolling,
  transitionState,
  DEFAULT_BACKEND_BASE_URL
} from './web/state.js';
import { buildBrowserSignedRequest } from './web/hmac.js';

const els = {
  step1: document.getElementById('step1'),
  step2: document.getElementById('step2'),
  step3: document.getElementById('step3'),
  phoneNumber: document.getElementById('phoneNumber'),
  createBtn: document.getElementById('createVerificationBtn'),
  backBtn: document.getElementById('backBtn'),
  checkBtn: document.getElementById('checkStatusBtn'),
  restartBtn: document.getElementById('restartBtn'),
  displayPhone: document.getElementById('displayPhone'),
  verifiedPhone: document.getElementById('verifiedPhone'),
  verificationCode: document.getElementById('verificationCode'),
  destinationNumber: document.getElementById('destinationNumber'),
  verifiedAt: document.getElementById('verifiedAt'),
  expiryText: document.getElementById('expiryText'),
  waitingText: document.getElementById('waitingText'),
  progressFill: document.getElementById('progressFill'),
  labels: [
    document.getElementById('labelStep1'),
    document.getElementById('labelStep2'),
    document.getElementById('labelStep3')
  ],
  alert: document.getElementById('alert'),
  statusChip: document.getElementById('statusChip'),
  copyCodeBtn: document.getElementById('copyCodeBtn'),
  copyDestinationBtn: document.getElementById('copyDestinationBtn'),
  openSmsAppBtn: document.getElementById('openSmsAppBtn'),
  settingsToggle: document.getElementById('settingsToggle'),
  settingsPanel: document.getElementById('settingsPanel'),
  closeSettingsBtn: document.getElementById('closeSettingsBtn'),
  backendUrl: document.getElementById('backendUrl'),
  hmacSecret: document.getElementById('hmacSecret'),
  saveBackendBtn: document.getElementById('saveBackendBtn')
};

let uiState = createInitialState();
let countdownTimer = null;
let poller = null;
let statusAbortController = null;
const backendSettings = createBackendSettingsStore(window.localStorage, window.sessionStorage);

els.backendUrl.value = backendSettings.get();
els.hmacSecret.value = backendSettings.getSecret();

function setState(event) {
  uiState = transitionState(uiState, event);
  render();
}

function showAlert(message, type = 'error') {
  els.alert.textContent = message;
  els.alert.className = `alert ${type}`;
}

function hideAlert() {
  els.alert.className = 'alert hidden';
  els.alert.textContent = '';
}

function goToStep(step) {
  [els.step1, els.step2, els.step3].forEach((el, idx) =>
    el.classList.toggle('active', idx + 1 === step)
  );
  const widths = { 1: '12%', 2: '52%', 3: '100%' };
  els.progressFill.style.width = widths[step];
  els.labels.forEach((label, idx) => label.classList.toggle('active', idx + 1 <= step));
}

function renderPendingState() {
  els.displayPhone.textContent = formatDisplayPhone(uiState.phoneNumber);
  els.verificationCode.textContent = uiState.smsText || '-';
  els.destinationNumber.textContent = uiState.destinationNumber || '-';
  els.openSmsAppBtn.href = buildSmsLink(uiState.destinationNumber, uiState.smsText);
  els.waitingText.textContent = 'Menunggu SMS verifikasi diproses gateway...';
  goToStep(2);
}

function render() {
  els.statusChip.textContent = uiState.status;

  if (uiState.status === 'IDLE' || uiState.status === 'CREATING') {
    goToStep(1);
  }

  if (uiState.status === 'PENDING') {
    renderPendingState();
  }

  if (uiState.status === 'VERIFIED') {
    els.verifiedPhone.textContent = formatDisplayPhone(uiState.phoneNumber);
    els.verifiedAt.textContent = uiState.verifiedAt
      ? new Date(uiState.verifiedAt).toLocaleString('id-ID')
      : '-';
    goToStep(3);
  }

  if (uiState.status === 'EXPIRED') {
    renderPendingState();
    els.waitingText.textContent = 'Kode telah kedaluwarsa';
  }
}

function setBusy(button, busy, busyText = 'Memproses...') {
  if (!button.dataset.defaultText) button.dataset.defaultText = button.textContent;
  button.disabled = busy;
  button.textContent = busy ? busyText : button.dataset.defaultText;
}

async function api(path, options = {}) {
  const secret = backendSettings.getSecret();
  if (!secret) {
    const error = new Error('HMAC secret wajib diisi sebelum memulai verifikasi.');
    error.payload = { code: 'SERVER_CONFIGURATION_ERROR' };
    throw error;
  }

  const backendBaseUrl = backendSettings.get();
  const request = await buildBrowserSignedRequest({
    method: options.method || 'GET',
    requestTarget: path,
    bodyText: options.body,
    secret
  });

  let response;
  try {
    response = await fetch(`${backendBaseUrl}${path}`, {
      ...options,
      method: options.method || 'GET',
      headers: {
        ...request.headers,
        ...(options.headers || {})
      },
      body: request.bodyText || undefined,
      signal: options.signal
    });
  } catch {
    const error = new Error('Gagal menghubungi backend verifikasi.');
    error.payload = {
      code: 'UPSTREAM_ERROR',
      message: 'Gagal menghubungi backend verifikasi.'
    };
    throw error;
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const error = new Error(data?.message || `Request gagal (${response.status})`);
    error.status = response.status;
    error.payload = data;
    throw error;
  }

  return data;
}

async function saveBackendUrl() {
  const candidate = els.backendUrl.value.trim() || DEFAULT_BACKEND_BASE_URL;
  const secret = els.hmacSecret.value.trim();

  try {
    if (!/^https?:\/\//i.test(candidate)) {
      throw new Error('Backend URL harus diawali http:// atau https://.');
    }
    const saved = backendSettings.set(candidate);
    backendSettings.setSecret(secret);
    els.backendUrl.value = saved;
    els.hmacSecret.value = '';
    els.settingsPanel.classList.add('hidden');
    showAlert(`Backend URL aktif: ${saved}`, 'success');
  } catch (error) {
    showAlert(mapApiError(error.payload || error), 'error');
  }
}

function startCountdown() {
  stopCountdown();
  const tick = () => {
    if (!uiState.expiresAt) return;

    const countdown = deriveCountdown(uiState.expiresAt, new Date());
    els.expiryText.textContent = countdown.label;

    if (countdown.expired && uiState.status === 'PENDING') {
      stopPolling();
      setState({ type: 'EXPIRE' });
      showAlert('Masa berlaku verifikasi habis. Silakan buat sesi baru.', 'warning');
    }
  };

  tick();
  countdownTimer = window.setInterval(tick, 1000);
}

function stopCountdown() {
  if (countdownTimer) {
    window.clearInterval(countdownTimer);
    countdownTimer = null;
  }
}

function stopPolling() {
  if (poller) {
    window.clearInterval(poller);
    poller = null;
  }
  if (statusAbortController) {
    statusAbortController.abort();
    statusAbortController = null;
  }
}

function maybeStopWorkers() {
  if (shouldStopPolling(uiState.status)) {
    stopPolling();
    if (uiState.status !== 'PENDING') {
      stopCountdown();
    }
  }
}

function persistCurrentSession() {
  persistSession(window.sessionStorage, uiState);
}

function clearCurrentSession() {
  clearPersistedSession(window.sessionStorage);
}

function buildSmsLink(destinationNumber, smsText) {
  const number = encodeURIComponent(destinationNumber || '');
  const body = encodeURIComponent(smsText || '');
  return `sms:${number}?body=${body}`;
}

async function createVerification() {
  hideAlert();
  if (!backendSettings.getSecret()) {
    showAlert('Isi HMAC secret terlebih dulu melalui pengaturan koneksi.', 'warning');
    els.backendUrl.value = backendSettings.get();
    els.hmacSecret.value = backendSettings.getSecret();
    els.settingsPanel.classList.remove('hidden');
    return;
  }
  const phoneNumber = normalizePhoneInput(els.phoneNumber.value);
  if (!phoneNumber) {
    showAlert('Masukkan nomor HP Indonesia yang valid. Contoh: 081234567890.');
    return;
  }

  setState({ type: 'CREATE_START' });
  setBusy(els.createBtn, true);

  try {
    const data = await api('/api/v1/verifications', {
      method: 'POST',
      body: JSON.stringify({ phoneNumber })
    });

    setState({
      type: 'CREATE_SUCCESS',
      payload: {
        verificationId: data.verificationId,
        phoneNumber: data.phoneNumber,
        smsText: data.smsText,
        destinationNumber: data.destinationNumber,
        expiresAt: data.expiresAt
      }
    });

    persistCurrentSession();
    startCountdown();
    startPolling();
  } catch (error) {
    setState({ type: 'FAIL', message: mapApiError(error.payload || error) });
    showAlert(uiState.errorMessage, 'error');
  } finally {
    setBusy(els.createBtn, false);
  }
}

async function fetchStatus({ manual = false } = {}) {
  if (!uiState.verificationId || shouldStopPolling(uiState.status)) {
    maybeStopWorkers();
    return;
  }

  if (statusAbortController) {
    statusAbortController.abort();
  }
  statusAbortController = new AbortController();

  try {
    if (manual) setBusy(els.checkBtn, true, 'Memuat...');

    const data = await api(
      `/api/v1/verifications/${encodeURIComponent(uiState.verificationId)}/status`,
      { signal: statusAbortController.signal }
    );
    const nextStatus = String(data.status || '').toUpperCase();

    setState({
      type: 'STATUS_SYNC',
      payload: {
        status: nextStatus,
        verifiedAt: data.verifiedAt || null
      }
    });

    if (nextStatus === 'VERIFIED') {
      persistCurrentSession();
      clearCurrentSession();
      hideAlert();
    } else if (nextStatus === 'EXPIRED') {
      clearCurrentSession();
      showAlert('Kode verifikasi sudah kedaluwarsa. Silakan buat sesi baru.', 'warning');
    } else {
      persistCurrentSession();
      if (manual) {
        showAlert('Status masih PENDING. Pastikan SMS dikirim dari nomor yang sama.', 'warning');
      }
    }

    maybeStopWorkers();
  } catch (error) {
    if (error.name === 'AbortError') {
      return;
    }

    if (error.status === 404) {
      clearCurrentSession();
      stopPolling();
      stopCountdown();
      setState({ type: 'RESET' });
      showAlert(
        'Sesi verifikasi tidak lagi tersedia di backend. Mungkin service baru restart, jadi silakan mulai ulang.',
        'warning'
      );
      return;
    }

    if (manual) {
      showAlert(mapApiError(error.payload || error), 'error');
    }
  } finally {
    if (manual) setBusy(els.checkBtn, false);
  }
}

function startPolling() {
  stopPolling();
  poller = window.setInterval(() => {
    void fetchStatus();
  }, 3000);
}

function resetFlow() {
  stopPolling();
  stopCountdown();
  clearCurrentSession();
  setState({ type: 'RESET' });
  hideAlert();
  els.expiryText.textContent = '0:00';
  els.phoneNumber.value = '';
  els.phoneNumber.focus();
}

async function restoreExistingSession() {
  const restored = restoreSession(window.sessionStorage);
  if (!restored) {
    render();
    return;
  }

  setState({ type: 'RESTORE_SUCCESS', payload: restored });
  startCountdown();
  await fetchStatus();

  if (uiState.status === 'PENDING') {
    startPolling();
  }
}

async function copyText(value, button, successText) {
  if (!value) return;

  try {
    await navigator.clipboard.writeText(value);
    const original = button.textContent;
    button.textContent = successText;
    window.setTimeout(() => {
      button.textContent = original;
    }, 1200);
  } catch {
    showAlert('Browser tidak mengizinkan salin otomatis. Silakan salin manual.', 'warning');
  }
}

els.createBtn.addEventListener('click', () => void createVerification());
els.phoneNumber.addEventListener('keydown', event => {
  if (event.key === 'Enter') {
    void createVerification();
  }
});
els.backBtn.addEventListener('click', resetFlow);
els.checkBtn.addEventListener('click', () => void fetchStatus({ manual: true }));
els.restartBtn.addEventListener('click', resetFlow);
els.copyCodeBtn.addEventListener('click', () =>
  void copyText(uiState.smsText, els.copyCodeBtn, 'Isi SMS tersalin')
);
els.copyDestinationBtn.addEventListener('click', () =>
  void copyText(uiState.destinationNumber, els.copyDestinationBtn, 'Nomor tersalin')
);
els.settingsToggle.addEventListener('click', () => {
  els.backendUrl.value = backendSettings.get();
  els.hmacSecret.value = backendSettings.getSecret();
  els.settingsPanel.classList.toggle('hidden');
});
els.closeSettingsBtn.addEventListener('click', () => {
  els.settingsPanel.classList.add('hidden');
});
els.saveBackendBtn.addEventListener('click', () => {
  void saveBackendUrl();
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && uiState.status === 'PENDING') {
    void fetchStatus({ manual: false });
  }
});
window.addEventListener('beforeunload', () => {
  stopPolling();
  stopCountdown();
});

render();
void restoreExistingSession();
