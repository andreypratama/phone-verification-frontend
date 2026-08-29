import test from 'node:test';
import assert from 'node:assert/strict';

import { buildSignedRequest, sha256Hex } from '../../server/hmac.js';

test('sha256Hex hashes empty string correctly', () => {
  assert.equal(
    sha256Hex(''),
    'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
  );
});

test('buildSignedRequest signs actual backend target and serialized body', () => {
  const request = buildSignedRequest({
    method: 'POST',
    requestTarget: '/api/v1/verifications',
    body: { phoneNumber: '0812 3456 7890' },
    timestamp: 1_725_123_456,
    nonce: '123e4567-e89b-12d3-a456-426614174000',
    secret: 'test-secret'
  });

  assert.equal(request.bodyText, '{"phoneNumber":"0812 3456 7890"}');
  assert.deepEqual(request.headers, {
    'Content-Type': 'application/json',
    'X-Timestamp': '1725123456',
    'X-Nonce': '123e4567-e89b-12d3-a456-426614174000',
    'X-Signature': '84d41d4c2f53de9a10c1a6bb26cd464bac46d4d6ea680c8686692e68355465ba'
  });
});

test('buildSignedRequest signs GET requests with empty body hash', () => {
  const request = buildSignedRequest({
    method: 'GET',
    requestTarget: '/api/v1/verifications/abc/status',
    body: undefined,
    timestamp: 1_725_123_456,
    nonce: '123e4567-e89b-12d3-a456-426614174001',
    secret: 'test-secret'
  });

  assert.equal(request.bodyText, '');
  assert.equal(
    request.headers['X-Signature'],
    '0c43b3a31fa9b1a6d591ac204b5c0c060e55eadb9fe48f4aea2d1fd046365554'
  );
});
