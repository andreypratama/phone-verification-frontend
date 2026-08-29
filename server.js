import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { callBackend } from './server/backend-client.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const BACKEND_URL_COOKIE = 'phoneVerificationBackendUrl';
const HMAC_SECRET_HEADER = 'x-bff-hmac-secret';

const STATIC_FILES = {
  '/': 'index.html',
  '/index.html': 'index.html',
  '/styles.css': 'styles.css',
  '/app.js': 'app.js',
  '/web/state.js': 'web/state.js'
};

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(payload));
}

function parseCookies(headerValue) {
  return String(headerValue || '')
    .split(';')
    .map(part => part.trim())
    .filter(Boolean)
    .reduce((result, entry) => {
      const separatorIndex = entry.indexOf('=');
      if (separatorIndex === -1) return result;
      const key = entry.slice(0, separatorIndex);
      const value = entry.slice(separatorIndex + 1);
      result[key] = decodeURIComponent(value);
      return result;
    }, {});
}

function sanitizeBackendBaseUrl(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) {
    return 'https://sms-verification-gateway.onrender.com';
  }

  if (!/^https?:\/\//i.test(trimmed)) {
    const error = new Error('Backend URL harus diawali http:// atau https://.');
    error.status = 400;
    error.payload = {
      status: 400,
      code: 'INVALID_REQUEST',
      message: 'Backend URL harus diawali http:// atau https://.'
    };
    throw error;
  }

  return trimmed.replace(/\/+$/, '');
}

function sendText(response, statusCode, message) {
  response.writeHead(statusCode, { 'Content-Type': 'text/plain; charset=utf-8' });
  response.end(message);
}

function getContentType(filePath) {
  if (filePath.endsWith('.html')) return 'text/html; charset=utf-8';
  if (filePath.endsWith('.css')) return 'text/css; charset=utf-8';
  if (filePath.endsWith('.js')) return 'text/javascript; charset=utf-8';
  return 'application/octet-stream';
}

async function readRequestJson(request) {
  const chunks = [];
  for await (const chunk of request) {
    chunks.push(chunk);
  }

  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};

  try {
    return JSON.parse(raw);
  } catch {
    const error = new Error('Request body is not valid JSON');
    error.status = 400;
    error.payload = {
      status: 400,
      code: 'INVALID_JSON',
      message: 'Request body is not valid JSON'
    };
    throw error;
  }
}

function mapRoute(method, pathname) {
  if (method === 'POST' && pathname === '/bff/verifications') {
    return { method: 'POST', requestTarget: '/api/v1/verifications' };
  }

  const statusMatch = pathname.match(/^\/bff\/verifications\/([^/]+)\/status$/);
  if (method === 'GET' && statusMatch) {
    const verificationId = decodeURIComponent(statusMatch[1]);
    return {
      method: 'GET',
      requestTarget: `/api/v1/verifications/${encodeURIComponent(verificationId)}/status`
    };
  }

  if (method === 'GET' && pathname === '/bff/debug/storage') {
    return { method: 'GET', requestTarget: '/api/v1/debug/storage' };
  }

  return null;
}

async function handleBff(request, response, pathname) {
  const route = mapRoute(request.method, pathname);
  if (!route) {
    sendJson(response, 404, {
      status: 404,
      code: 'RESOURCE_NOT_FOUND',
      message: 'BFF endpoint not found'
    });
    return;
  }

  try {
    const body = request.method === 'POST' ? await readRequestJson(request) : undefined;
    const cookies = parseCookies(request.headers.cookie);
    const data = await callBackend({
      method: route.method,
      requestTarget: route.requestTarget,
      body,
      baseUrlOverride: sanitizeBackendBaseUrl(cookies[BACKEND_URL_COOKIE])
      ,
      secretOverride: String(request.headers[HMAC_SECRET_HEADER] || '').trim()
    });
    const statusCode = request.method === 'POST' ? 201 : 200;
    sendJson(response, statusCode, data);
  } catch (error) {
    if (String(error?.message || '').includes('Missing SMS_VERIFICATION_API_HMAC_SECRET')) {
      sendJson(response, 500, {
        status: 500,
        code: 'SERVER_CONFIGURATION_ERROR',
        message: 'HMAC secret belum diisi.'
      });
      return;
    }

    if (error?.payload) {
      sendJson(response, error.status || 502, error.payload);
      return;
    }

    sendJson(response, 502, {
      status: 502,
      code: 'UPSTREAM_ERROR',
      message: 'Gagal menghubungi backend verifikasi.'
    });
  }
}

async function handleSettings(request, response) {
  try {
    if (request.method === 'GET') {
      const cookies = parseCookies(request.headers.cookie);
      const backendBaseUrl = sanitizeBackendBaseUrl(cookies[BACKEND_URL_COOKIE]);
      sendJson(response, 200, { backendBaseUrl });
      return;
    }

    if (request.method === 'POST') {
      const body = await readRequestJson(request);
      const backendBaseUrl = sanitizeBackendBaseUrl(body.backendBaseUrl);
      response.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Set-Cookie': `${BACKEND_URL_COOKIE}=${encodeURIComponent(backendBaseUrl)}; Path=/; SameSite=Lax`
      });
      response.end(JSON.stringify({ backendBaseUrl }));
      return;
    }

    sendJson(response, 405, {
      status: 405,
      code: 'METHOD_NOT_ALLOWED',
      message: 'Method not allowed'
    });
  } catch (error) {
    sendJson(response, error.status || 400, error.payload || {
      status: 400,
      code: 'INVALID_REQUEST',
      message: error.message
    });
  }
}

async function handleStatic(response, pathname) {
  const relativePath = STATIC_FILES[pathname];
  if (!relativePath) {
    sendText(response, 404, 'Not found');
    return;
  }

  const filePath = path.join(__dirname, relativePath);
  const content = await fs.readFile(filePath);
  response.writeHead(200, { 'Content-Type': getContentType(filePath) });
  response.end(content);
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);

  if (url.pathname.startsWith('/bff/')) {
    await handleBff(request, response, url.pathname);
    return;
  }

  if (url.pathname === '/internal/settings/backend') {
    await handleSettings(request, response);
    return;
  }

  try {
    await handleStatic(response, url.pathname);
  } catch {
    sendText(response, 500, 'Failed to serve asset');
  }
});

server.listen(PORT, () => {
  const backendBaseUrl =
    process.env.SMS_VERIFICATION_API_BASE_URL ||
    process.env.SMS_VERIFICATION_BASE_URL ||
    'https://sms-verification-gateway.onrender.com';
  console.log(`Frontend+BFF ready on http://localhost:${PORT}`);
  console.log(`Proxying signed requests to ${backendBaseUrl}`);
});
