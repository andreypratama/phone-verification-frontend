import { buildSignedRequest } from './hmac.js';

export function getBackendConfig(overrideBaseUrl, overrideSecret) {
  const baseUrl = (
    overrideBaseUrl ||
    process.env.SMS_VERIFICATION_API_BASE_URL ||
    process.env.SMS_VERIFICATION_BASE_URL ||
    'https://sms-verification-gateway.onrender.com'
  ).replace(/\/$/, '');
  const secret =
    overrideSecret ||
    process.env.SMS_VERIFICATION_API_HMAC_SECRET ||
    process.env.API_HMAC_SECRET ||
    '';

  if (!secret) {
    throw new Error(
      'Missing SMS_VERIFICATION_API_HMAC_SECRET (or API_HMAC_SECRET fallback) on server'
    );
  }

  return { baseUrl, secret };
}

async function parseBackendResponse(response) {
  const text = await response.text();
  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
}

export async function callBackend({ method, requestTarget, body, baseUrlOverride, secretOverride }) {
  const { baseUrl, secret } = getBackendConfig(baseUrlOverride, secretOverride);
  const signedRequest = buildSignedRequest({
    method,
    requestTarget,
    body,
    secret
  });

  const response = await fetch(`${baseUrl}${requestTarget}`, {
    method,
    headers: signedRequest.headers,
    body: signedRequest.bodyText || undefined
  });

  const data = await parseBackendResponse(response);

  if (!response.ok) {
    const error = new Error(data?.message || data?.error || `Backend request failed (${response.status})`);
    error.status = response.status;
    error.payload = data;
    throw error;
  }

  return data;
}
