(() => {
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
    labels: [document.getElementById('labelStep1'), document.getElementById('labelStep2'), document.getElementById('labelStep3')],
    alert: document.getElementById('alert'),
    copyCodeBtn: document.getElementById('copyCodeBtn'),
    settingsToggle: document.getElementById('settingsToggle'),
    settingsPanel: document.getElementById('settingsPanel'),
    closeSettingsBtn: document.getElementById('closeSettingsBtn'),
    backendUrl: document.getElementById('backendUrl'),
    saveBackendBtn: document.getElementById('saveBackendBtn')
  };

  const state = {
    currentStep: 1,
    verificationId: null,
    normalizedPhone: null,
    expiresAt: null,
    timer: null,
    poller: null,
    code: null
  };

  const STORAGE_KEY = 'phoneVerificationBackendUrl';
  els.backendUrl.value = localStorage.getItem(STORAGE_KEY) || '';

  function backendBase() {
    return (localStorage.getItem(STORAGE_KEY) || '').trim().replace(/\/$/, '');
  }

  function showAlert(message, type = 'error') {
    els.alert.textContent = message;
    els.alert.className = `alert ${type}`;
  }

  function hideAlert() {
    els.alert.className = 'alert hidden';
    els.alert.textContent = '';
  }

  function normalizePhone(value) {
    const digits = String(value || '').replace(/\D/g, '');
    if (!digits) return null;
    let local = digits;
    if (local.startsWith('62')) local = local.slice(2);
    if (local.startsWith('0')) local = local.slice(1);
    if (!/^8\d{7,13}$/.test(local)) return null;
    return `+62${local}`;
  }

  function formatPhone(phone) {
    if (!phone) return '-';
    return phone.replace(/^\+62/, '+62 ');
  }

  function goToStep(step) {
    state.currentStep = step;
    [els.step1, els.step2, els.step3].forEach((el, idx) => el.classList.toggle('active', idx + 1 === step));
    const widths = {1: '12%', 2: '52%', 3: '100%'};
    els.progressFill.style.width = widths[step];
    els.labels.forEach((label, idx) => label.classList.toggle('active', idx + 1 <= step));
    hideAlert();
  }

  function setBusy(button, busy, busyText = 'Memproses...') {
    if (!button.dataset.defaultText) button.dataset.defaultText = button.textContent;
    button.disabled = busy;
    button.textContent = busy ? busyText : button.dataset.defaultText;
  }

  async function api(path, options = {}) {
    const base = backendBase();
    if (!base) throw new Error('Backend URL belum diatur. Klik ikon pengaturan di kanan atas.');
    const response = await fetch(`${base}${path}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
    });
    let data = null;
    try { data = await response.json(); } catch (_) {}
    if (!response.ok) {
      throw new Error(data?.message || data?.error || `Request gagal (${response.status})`);
    }
    return data;
  }

  async function createVerification() {
    hideAlert();
    const normalized = normalizePhone(els.phoneNumber.value);
    if (!normalized) {
      showAlert('Masukkan nomor HP Indonesia yang valid. Contoh: 081234567890.');
      return;
    }

    setBusy(els.createBtn, true);
    try {
      const data = await api('/api/v1/phone-verifications', {
        method: 'POST',
        body: JSON.stringify({ phoneNumber: normalized })
      });

      state.verificationId = data.verificationId || data.id;
      state.normalizedPhone = data.phoneNumber || normalized;
      state.code = data.code || data.verificationCode;
      const expiresIn = Number(data.expiresIn || 300);
      state.expiresAt = data.expiresAt ? new Date(data.expiresAt) : new Date(Date.now() + expiresIn * 1000);

      if (!state.verificationId || !state.code || !data.destination) {
        throw new Error('Response backend belum lengkap. Diperlukan verificationId, code, dan destination.');
      }

      els.displayPhone.textContent = formatPhone(state.normalizedPhone);
      els.verificationCode.textContent = state.code;
      els.destinationNumber.textContent = data.destination;
      els.waitingText.textContent = 'Menunggu SMS masuk...';
      goToStep(2);
      startCountdown();
      startPolling();
    } catch (err) {
      showAlert(err.message || 'Gagal membuat permintaan verifikasi.');
    } finally {
      setBusy(els.createBtn, false);
    }
  }

  async function fetchStatus(manual = false) {
    if (!state.verificationId) return;
    try {
      if (manual) setBusy(els.checkBtn, true, 'Mengecek...');
      const data = await api(`/api/v1/phone-verifications/${encodeURIComponent(state.verificationId)}`);
      const status = String(data.status || '').toUpperCase();

      if (status === 'VERIFIED') {
        stopTimers();
        els.verifiedPhone.textContent = formatPhone(data.phoneNumber || state.normalizedPhone);
        els.verifiedAt.textContent = data.verifiedAt ? new Date(data.verifiedAt).toLocaleString('id-ID') : new Date().toLocaleString('id-ID');
        goToStep(3);
        return;
      }

      if (status === 'EXPIRED') {
        stopTimers();
        els.waitingText.textContent = 'Kode telah kedaluwarsa';
        showAlert('Kode verifikasi sudah kedaluwarsa. Kembali dan buat kode baru.', 'warning');
        return;
      }

      if (manual) showAlert('SMS belum terverifikasi. Pastikan SMS dikirim dari nomor yang sama dan kode sudah benar.', 'warning');
    } catch (err) {
      if (manual) showAlert(err.message || 'Gagal memeriksa status verifikasi.');
    } finally {
      if (manual) setBusy(els.checkBtn, false);
    }
  }

  function startPolling() {
    if (state.poller) clearInterval(state.poller);
    state.poller = setInterval(() => fetchStatus(false), 3000);
  }

  function startCountdown() {
    if (state.timer) clearInterval(state.timer);
    const tick = () => {
      const remaining = Math.max(0, state.expiresAt - new Date());
      const totalSeconds = Math.floor(remaining / 1000);
      const minutes = Math.floor(totalSeconds / 60);
      const seconds = String(totalSeconds % 60).padStart(2, '0');
      els.expiryText.textContent = `${minutes}:${seconds}`;
      if (remaining <= 0) {
        stopTimers();
        els.waitingText.textContent = 'Kode telah kedaluwarsa';
        showAlert('Waktu verifikasi habis. Silakan kembali dan generate kode baru.', 'warning');
      }
    };
    tick();
    state.timer = setInterval(tick, 1000);
  }

  function stopTimers() {
    if (state.timer) clearInterval(state.timer);
    if (state.poller) clearInterval(state.poller);
    state.timer = null;
    state.poller = null;
  }

  function reset() {
    stopTimers();
    state.verificationId = null;
    state.normalizedPhone = null;
    state.expiresAt = null;
    state.code = null;
    els.phoneNumber.value = '';
    goToStep(1);
    els.phoneNumber.focus();
  }

  els.createBtn.addEventListener('click', createVerification);
  els.phoneNumber.addEventListener('keydown', e => { if (e.key === 'Enter') createVerification(); });
  els.backBtn.addEventListener('click', () => { stopTimers(); goToStep(1); });
  els.checkBtn.addEventListener('click', () => fetchStatus(true));
  els.restartBtn.addEventListener('click', reset);

  els.copyCodeBtn.addEventListener('click', async () => {
    if (!state.code) return;
    try {
      await navigator.clipboard.writeText(state.code);
      const original = els.copyCodeBtn.textContent;
      els.copyCodeBtn.textContent = 'Tersalin';
      setTimeout(() => { els.copyCodeBtn.textContent = original; }, 1200);
    } catch (_) {
      showAlert('Browser tidak mengizinkan salin otomatis. Silakan salin kode secara manual.', 'warning');
    }
  });

  els.settingsToggle.addEventListener('click', () => {
    els.settingsPanel.classList.toggle('hidden');
    if (!els.settingsPanel.classList.contains('hidden')) setTimeout(() => els.backendUrl.focus(), 50);
  });
  els.closeSettingsBtn.addEventListener('click', () => els.settingsPanel.classList.add('hidden'));
  els.saveBackendBtn.addEventListener('click', () => {
    const url = els.backendUrl.value.trim().replace(/\/$/, '');
    if (url && !/^https?:\/\//i.test(url)) {
      showAlert('Backend URL harus diawali http:// atau https://.');
      return;
    }
    localStorage.setItem(STORAGE_KEY, url);
    els.settingsPanel.classList.add('hidden');
    showAlert(url ? 'Backend URL tersimpan di browser ini.' : 'Backend URL dikosongkan.', 'success');
  });

  window.addEventListener('beforeunload', stopTimers);
})();
