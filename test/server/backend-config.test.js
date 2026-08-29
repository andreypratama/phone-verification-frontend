import test from 'node:test';
import assert from 'node:assert/strict';

import { getBackendConfig } from '../../server/backend-client.js';

test('backend config falls back to the onrender URL when base url env is absent', () => {
  const originalBase = process.env.SMS_VERIFICATION_API_BASE_URL;
  const originalAltBase = process.env.SMS_VERIFICATION_BASE_URL;
  const originalSecret = process.env.SMS_VERIFICATION_API_HMAC_SECRET;
  const originalAltSecret = process.env.API_HMAC_SECRET;

  delete process.env.SMS_VERIFICATION_API_BASE_URL;
  delete process.env.SMS_VERIFICATION_BASE_URL;
  delete process.env.SMS_VERIFICATION_API_HMAC_SECRET;
  process.env.API_HMAC_SECRET = 'test-secret';

  const config = getBackendConfig();

  assert.equal(config.baseUrl, 'https://sms-verification-gateway.onrender.com');

  process.env.SMS_VERIFICATION_API_BASE_URL = originalBase;
  process.env.SMS_VERIFICATION_BASE_URL = originalAltBase;
  process.env.SMS_VERIFICATION_API_HMAC_SECRET = originalSecret;
  process.env.API_HMAC_SECRET = originalAltSecret;
});

test('backend config accepts per-request secret override', () => {
  const originalSecret = process.env.SMS_VERIFICATION_API_HMAC_SECRET;
  const originalAltSecret = process.env.API_HMAC_SECRET;

  delete process.env.SMS_VERIFICATION_API_HMAC_SECRET;
  delete process.env.API_HMAC_SECRET;

  const config = getBackendConfig(undefined, 'header-secret');

  assert.equal(config.secret, 'header-secret');

  process.env.SMS_VERIFICATION_API_HMAC_SECRET = originalSecret;
  process.env.API_HMAC_SECRET = originalAltSecret;
});
