function toHex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map(byte => byte.toString(16).padStart(2, '0'))
    .join('');
}

export async function sha256Hex(value) {
  const buffer = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return toHex(buffer);
}

async function hmacSha256Hex(secret, value) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value));
  return toHex(signature);
}

export async function buildBrowserSignedRequest({
  method,
  requestTarget,
  body,
  bodyText,
  timestamp = Math.floor(Date.now() / 1000),
  nonce = crypto.randomUUID(),
  secret
}) {
  const upperMethod = String(method || 'GET').toUpperCase();
  const rawBody = bodyText ?? (body === undefined ? '' : JSON.stringify(body));
  const canonicalRequest = [
    upperMethod,
    requestTarget,
    String(timestamp),
    nonce,
    await sha256Hex(rawBody)
  ].join('\n');
  const signature = await hmacSha256Hex(secret, canonicalRequest);

  const headers = {
    'X-Timestamp': String(timestamp),
    'X-Nonce': nonce,
    'X-Signature': signature
  };

  if (rawBody) {
    headers['Content-Type'] = 'application/json';
  }

  return {
    bodyText: rawBody,
    canonicalRequest,
    headers
  };
}
