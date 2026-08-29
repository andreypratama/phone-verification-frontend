import crypto from 'node:crypto';

export function sha256Hex(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function buildSignedRequest({
  method,
  requestTarget,
  body,
  timestamp = Math.floor(Date.now() / 1000),
  nonce = crypto.randomUUID(),
  secret
}) {
  const upperMethod = String(method || 'GET').toUpperCase();
  const bodyText = body === undefined ? '' : JSON.stringify(body);
  const canonicalRequest = [
    upperMethod,
    requestTarget,
    String(timestamp),
    nonce,
    sha256Hex(bodyText)
  ].join('\n');
  const signature = crypto
    .createHmac('sha256', secret)
    .update(canonicalRequest)
    .digest('hex');

  const headers = {
    'X-Timestamp': String(timestamp),
    'X-Nonce': nonce,
    'X-Signature': signature
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  return {
    bodyText,
    canonicalRequest,
    headers
  };
}
