import test from 'node:test';
import assert from 'node:assert/strict';

import {
  clearPersistedSession,
  createBackendSettingsStore,
  createInitialState,
  deriveCountdown,
  mapApiError,
  restoreSession,
  shouldStopPolling,
  transitionState
} from '../../web/state.js';

function createSessionStorageMock(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    }
  };
}

test('restoreSession keeps only safe fields and enters pending state for valid session', () => {
  const storage = createSessionStorageMock({
    phoneVerificationSession: JSON.stringify({
      verificationId: 'abc',
      phoneNumber: '+6281234567890',
      smsText: 'VERIF K7P4M9QX',
      destinationNumber: '081100009999',
      expiresAt: '2026-08-29T10:10:00.000Z',
      secret: 'must-not-survive'
    })
  });

  const result = restoreSession(storage);

  assert.deepEqual(result, {
    verificationId: 'abc',
    phoneNumber: '+6281234567890',
    smsText: 'VERIF K7P4M9QX',
    destinationNumber: '081100009999',
    expiresAt: '2026-08-29T10:10:00.000Z',
    status: 'PENDING'
  });
});

test('restoreSession clears invalid session payloads', () => {
  const storage = createSessionStorageMock({
    phoneVerificationSession: '{"verificationId":"abc"}'
  });

  const result = restoreSession(storage);

  assert.equal(result, null);
  assert.equal(storage.getItem('phoneVerificationSession'), null);
});

test('deriveCountdown uses server expiresAt and marks expiration', () => {
  assert.deepEqual(
    deriveCountdown('2026-08-29T10:10:00.000Z', new Date('2026-08-29T10:08:29.000Z')),
    { remainingMs: 91_000, label: '1:31', expired: false }
  );

  assert.deepEqual(
    deriveCountdown('2026-08-29T10:10:00.000Z', new Date('2026-08-29T10:10:01.000Z')),
    { remainingMs: 0, label: '0:00', expired: true }
  );
});

test('state transitions cover create, verify, expire, and reset', () => {
  let state = createInitialState();
  state = transitionState(state, { type: 'CREATE_START' });
  state = transitionState(state, {
    type: 'CREATE_SUCCESS',
    payload: {
      verificationId: 'abc',
      phoneNumber: '+6281234567890',
      smsText: 'VERIF K7P4M9QX',
      destinationNumber: '081100009999',
      expiresAt: '2026-08-29T10:10:00.000Z'
    }
  });
  state = transitionState(state, {
    type: 'STATUS_SYNC',
    payload: { status: 'VERIFIED', verifiedAt: '2026-08-29T10:09:00.000Z' }
  });

  assert.equal(state.status, 'VERIFIED');
  assert.equal(shouldStopPolling(state.status), true);

  state = transitionState(state, { type: 'RESET' });

  assert.equal(state.status, 'IDLE');
  assert.equal(state.verificationId, null);
});

test('mapApiError turns backend contract into friendly messages', () => {
  assert.equal(
    mapApiError({ code: 'VALIDATION_ERROR', fieldErrors: { phoneNumber: 'must not be blank' } }),
    'Nomor HP belum valid. Periksa kembali isian Anda.'
  );
  assert.equal(
    mapApiError({ code: 'RESOURCE_NOT_FOUND' }),
    'Sesi verifikasi tidak ditemukan. Mungkin backend baru saja restart.'
  );
  assert.equal(
    mapApiError({ code: 'HMAC_SIGNATURE_INVALID' }),
    'Terjadi gangguan saat menghubungi layanan verifikasi. Coba lagi beberapa saat lagi.'
  );
});

test('clearPersistedSession removes stored session', () => {
  const storage = createSessionStorageMock({
    phoneVerificationSession: '{"verificationId":"abc"}'
  });

  clearPersistedSession(storage);

  assert.equal(storage.getItem('phoneVerificationSession'), null);
});

test('backend settings use onrender URL by default and sanitize saved values', () => {
  const storage = createSessionStorageMock();
  const settings = createBackendSettingsStore(storage);

  assert.equal(settings.get(), 'https://sms-verification-gateway.onrender.com');

  settings.set('https://example.com///');
  assert.equal(settings.get(), 'https://example.com');
  assert.equal(
    storage.getItem('phoneVerificationBackendUrl'),
    'https://example.com'
  );
});

test('backend settings keep HMAC secret empty by default and only in session storage', () => {
  const localStorage = createSessionStorageMock();
  const sessionStorage = createSessionStorageMock();
  const settings = createBackendSettingsStore(localStorage, sessionStorage);

  assert.equal(settings.getSecret(), '');

  settings.setSecret('secret-123');

  assert.equal(settings.getSecret(), 'secret-123');
  assert.equal(localStorage.getItem('phoneVerificationHmacSecret'), null);
  assert.equal(sessionStorage.getItem('phoneVerificationHmacSecret'), 'secret-123');
});
