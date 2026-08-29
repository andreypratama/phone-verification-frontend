export const SESSION_STORAGE_KEY = 'phoneVerificationSession';
export const BACKEND_URL_STORAGE_KEY = 'phoneVerificationBackendUrl';
export const HMAC_SECRET_STORAGE_KEY = 'phoneVerificationHmacSecret';
export const DEFAULT_BACKEND_BASE_URL = 'https://sms-verification-gateway.onrender.com';

const SAFE_SESSION_FIELDS = [
  'verificationId',
  'phoneNumber',
  'smsText',
  'destinationNumber',
  'expiresAt'
];

export function createInitialState() {
  return {
    status: 'IDLE',
    verificationId: null,
    phoneNumber: null,
    smsText: null,
    destinationNumber: null,
    expiresAt: null,
    verifiedAt: null,
    errorMessage: null
  };
}

export function sanitizeBackendBaseUrl(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) {
    return DEFAULT_BACKEND_BASE_URL;
  }

  return trimmed.replace(/\/+$/, '');
}

export function createBackendSettingsStore(storage, sessionStorage = storage) {
  return {
    get() {
      return sanitizeBackendBaseUrl(storage.getItem(BACKEND_URL_STORAGE_KEY));
    },
    set(value) {
      const sanitized = sanitizeBackendBaseUrl(value);
      storage.setItem(BACKEND_URL_STORAGE_KEY, sanitized);
      return sanitized;
    },
    getSecret() {
      return String(sessionStorage.getItem(HMAC_SECRET_STORAGE_KEY) || '');
    },
    setSecret(value) {
      const trimmed = String(value || '').trim();
      if (trimmed) {
        sessionStorage.setItem(HMAC_SECRET_STORAGE_KEY, trimmed);
      } else {
        sessionStorage.removeItem(HMAC_SECRET_STORAGE_KEY);
      }
      return trimmed;
    }
  };
}

export function normalizePhoneInput(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (!digits) return null;

  let local = digits;
  if (local.startsWith('62')) local = local.slice(2);
  if (local.startsWith('0')) local = local.slice(1);

  if (!/^8\d{7,13}$/.test(local)) {
    return null;
  }

  return `0${local}`;
}

export function formatDisplayPhone(value) {
  if (!value) return '-';
  const digits = String(value).replace(/\D/g, '');
  if (digits.startsWith('62')) {
    return `+${digits}`;
  }
  return value;
}

export function persistSession(storage, state) {
  const payload = SAFE_SESSION_FIELDS.reduce((result, key) => {
    if (state[key]) {
      result[key] = state[key];
    }
    return result;
  }, {});

  if (Object.keys(payload).length === SAFE_SESSION_FIELDS.length) {
    storage.setItem(SESSION_STORAGE_KEY, JSON.stringify(payload));
  }
}

export function clearPersistedSession(storage) {
  storage.removeItem(SESSION_STORAGE_KEY);
}

export function restoreSession(storage) {
  const raw = storage.getItem(SESSION_STORAGE_KEY);
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw);
    const safe = SAFE_SESSION_FIELDS.reduce((result, key) => {
      if (typeof parsed[key] === 'string' && parsed[key].trim()) {
        result[key] = parsed[key];
      }
      return result;
    }, {});

    const expiresAtValid =
      safe.expiresAt && !Number.isNaN(new Date(safe.expiresAt).getTime());

    if (Object.keys(safe).length !== SAFE_SESSION_FIELDS.length || !expiresAtValid) {
      clearPersistedSession(storage);
      return null;
    }

    return {
      ...safe,
      status: 'PENDING'
    };
  } catch {
    clearPersistedSession(storage);
    return null;
  }
}

export function deriveCountdown(expiresAt, now = new Date()) {
  const remainingMs = Math.max(0, new Date(expiresAt).getTime() - now.getTime());
  const totalSeconds = Math.floor(remainingMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, '0');

  return {
    remainingMs,
    label: `${minutes}:${seconds}`,
    expired: remainingMs === 0
  };
}

export function shouldStopPolling(status) {
  return status === 'VERIFIED' || status === 'EXPIRED' || status === 'ERROR' || status === 'IDLE';
}

export function transitionState(state, event) {
  switch (event.type) {
    case 'CREATE_START':
      return { ...state, status: 'CREATING', errorMessage: null };
    case 'CREATE_SUCCESS':
      return {
        ...state,
        status: 'PENDING',
        errorMessage: null,
        verifiedAt: null,
        ...event.payload
      };
    case 'RESTORE_SUCCESS':
      return {
        ...state,
        errorMessage: null,
        verifiedAt: null,
        ...event.payload
      };
    case 'STATUS_SYNC':
      return {
        ...state,
        status: event.payload.status,
        verifiedAt: event.payload.verifiedAt || null
      };
    case 'EXPIRE':
      return {
        ...state,
        status: 'EXPIRED'
      };
    case 'FAIL':
      return {
        ...state,
        status: 'ERROR',
        errorMessage: event.message
      };
    case 'RESET':
      return createInitialState();
    default:
      return state;
  }
}

export function mapApiError(error) {
  const code = error?.code;

  switch (code) {
    case 'VALIDATION_ERROR':
    case 'INVALID_JSON':
    case 'INVALID_REQUEST':
      return 'Nomor HP belum valid. Periksa kembali isian Anda.';
    case 'RESOURCE_NOT_FOUND':
      return 'Sesi verifikasi tidak ditemukan. Mungkin backend baru saja restart.';
    case 'SERVER_CONFIGURATION_ERROR':
      return 'HMAC secret wajib diisi sebelum memulai verifikasi.';
    case 'HMAC_HEADERS_REQUIRED':
    case 'HMAC_TIMESTAMP_INVALID':
    case 'HMAC_NONCE_INVALID':
    case 'HMAC_SIGNATURE_INVALID':
    case 'HMAC_REPLAY_DETECTED':
    case 'INTERNAL_ERROR':
      return 'Terjadi gangguan saat menghubungi layanan verifikasi. Coba lagi beberapa saat lagi.';
    default:
      return error?.message || 'Terjadi kesalahan yang tidak terduga.';
  }
}
