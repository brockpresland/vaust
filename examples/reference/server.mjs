import { createHash, randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createServer as createSecureServer } from 'node:https';
import { createWordPressRestProvider } from './wordpress-rest.mjs';

const entry = JSON.parse(await readFile(new URL('./entry.json', import.meta.url), 'utf8'));
const asset = await readFile(new URL(entry, import.meta.url));
const origin = new URL(process.env.VAUST_ORIGIN ?? 'http://localhost:4173');
const home = new URL(process.env.VAUST_WORDPRESS_HOME);
const rest = new URL(process.env.VAUST_WORDPRESS_REST);
const provider = createWordPressRestProvider(rest);
const admin = process.env.VAUST_WORDPRESS_ADMIN_POST ? new URL(process.env.VAUST_WORDPRESS_ADMIN_POST) : null;
const callback = new URL('/_vaust/preview', origin);
const fallbackPath = new URL('legacy/', home).pathname;
const fallbackOrigin = process.env.VAUST_PHP_FALLBACK_ORIGIN
  ? new URL(process.env.VAUST_PHP_FALLBACK_ORIGIN).origin : null;
if (fallbackOrigin === origin.origin || (fallbackOrigin && !/^https?:\/\//.test(fallbackOrigin))) {
  throw new Error('Set VAUST_PHP_FALLBACK_ORIGIN to a different HTTP(S) origin');
}
if (admin && (origin.protocol !== 'https:' || admin.origin !== rest.origin || admin.protocol !== 'https:')) {
  throw new Error('Headless previews require HTTPS on both hosts and a WordPress admin URL on the REST origin');
}

const sessions = new Map();
const random = () => randomBytes(32).toString('hex');
const hex = (value) => /^[0-9a-f]{64}$/.test(value ?? '');
const cookie = (name, value, seconds) =>
  `__Host-${name}=${value}; Path=/; Max-Age=${seconds}; Secure; HttpOnly; SameSite=Lax`;
const readCookie = (request, name) =>
  request.headers.cookie?.match(new RegExp(`(?:^|; *)__Host-${name}=([0-9a-f]{64})(?:;|$)`))?.[1];

function privateHeaders(response) {
  response.setHeader('Cache-Control', 'private, no-store');
  response.setHeader('Referrer-Policy', 'no-referrer');
}

function send(response, status, body, type = 'text/plain; charset=utf-8') {
  response.writeHead(status, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff' });
  response.end(body);
}

function redirect(response, status, location) {
  response.writeHead(status, { Location: location });
  response.end();
}

function render(response, route) {
  const state = JSON.stringify(route).replaceAll('<', '\\u003c');
  send(response, route.status, `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Vaust</title></head>
<body><main id="vaust"></main><script id="vaust-route" type="application/json">${state}</script>
<script type="module" src="/${entry}"></script></body></html>`, 'text/html; charset=utf-8');
}

function restEndpoint(route) {
  const url = new URL(rest);
  if (url.searchParams.has('rest_route')) {
    url.searchParams.set('rest_route', route);
  } else {
    url.pathname = url.pathname.replace(/\/$/, '') + route;
  }
  return url;
}

async function previewApi(operation, payload) {
  const result = await fetch(restEndpoint(`/vaust/v1/preview/${operation}`), {
    method: 'POST',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return { ok: result.ok, status: result.status, data: await result.json() };
}

async function preview(request, response, url) {
  privateHeaders(response);
  const denied = () => send(response, 403, 'Reopen the preview from the WordPress editor.');
  if (!admin || (request.headers.origin && request.headers.origin !== origin.origin) ||
      (request.headers['sec-fetch-mode'] === 'cors' && request.headers['sec-fetch-site'] === 'cross-site')) {
    return denied();
  }
  if (url.pathname === callback.pathname + '/start') {
    let launch;
    try {
      launch = new URL(url.searchParams.get('launch'));
    } catch {
      return denied();
    }
    if (launch.origin !== admin.origin || launch.pathname !== admin.pathname ||
        launch.username || launch.password || launch.searchParams.get('action') !== 'vaust_preview') {
      return denied();
    }
    const verifier = random();
    launch.searchParams.set('challenge', createHash('sha256').update(verifier).digest('hex'));
    response.setHeader('Set-Cookie', cookie('vaust-verifier', verifier, 180));
    return redirect(response, 302, launch.href);
  }

  const code = url.searchParams.get('code');
  if (code !== null) {
    const verifier = readCookie(request, 'vaust-verifier');
    if (!hex(code) || !verifier) {
      return denied();
    }
    const { ok, data } = await previewApi('exchange', { code, verifier, callback: callback.href });
    if (!ok || typeof data.grant !== 'string') {
      return denied();
    }
    const now = Date.now();
    for (const [id, session] of sessions) {
      if (session.expiresAt <= now) sessions.delete(id);
    }
    if (sessions.size >= 1000) {
      return send(response, 503, 'Preview capacity reached. Try again shortly.');
    }
    const id = random();
    sessions.set(id, { grant: data.grant, expiresAt: now + 900_000 });
    response.setHeader('Set-Cookie', [cookie('vaust-verifier', '', 0), cookie('vaust-preview', id, 900)]);
    return redirect(response, 303, callback.pathname);
  }

  const id = readCookie(request, 'vaust-preview');
  const session = sessions.get(id);
  if (!session || session.expiresAt <= Date.now()) {
    sessions.delete(id);
    return denied();
  }
  const { ok, data, status } = await previewApi('read', { grant: session.grant });
  if (!ok || data.outcome !== 'ok') {
    sessions.delete(id);
    return status === 404 ? send(response, 404, 'Preview unavailable.') : denied();
  }
  render(response, {
    kind: 'singular',
    status: 200,
    template: { key: data.content.type === 'page' ? 'page' : 'single', renderer: 'framework' },
    content: data.content,
  });
}

async function handle(request, response) {
  if (request.method !== 'GET' || !request.url.startsWith('/') || /^\/[\\/]/.test(request.url)) {
    return send(response, 405, 'Method not allowed');
  }
  const url = new URL(request.url, origin);
  if (url.pathname === '/_vaust/capabilities') {
    const source = await fetch(restEndpoint('/vaust/v1/capabilities'), { redirect: 'error' });
    if (!source.ok) {
      return send(response, 502, 'WordPress capabilities unavailable.');
    }
    const { runtime } = await source.json();
    return send(response, 200, JSON.stringify({
      mode: 'headless',
      provider: 'rest',
      authenticatedPreview: admin !== null,
      phpFallback: fallbackOrigin !== null,
      acf: runtime.acf === true,
    }), 'application/json; charset=utf-8');
  }
  if (url.pathname === callback.pathname || url.pathname === callback.pathname + '/start') {
    return preview(request, response, url);
  }
  if (url.pathname === '/' + entry) {
    response.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    return send(response, 200, asset, 'text/javascript; charset=utf-8');
  }
  if (url.pathname === fallbackPath || url.pathname === fallbackPath.replace(/\/$/, '')) {
    return fallbackOrigin
      ? redirect(response, 302, new URL(url.pathname + url.search, fallbackOrigin).href)
      : send(response, 503, 'Configure the WordPress PHP fallback origin.');
  }
  const target = new URL(home);
  target.pathname = url.pathname;
  target.search = url.search;
  const route = await provider.resolve(target);
  if (route.kind === 'redirect') {
    return redirect(response, route.status, route.location);
  }
  render(response, route);
}

const listener = (request, response) => {
  handle(request, response).catch(() => send(response, 502, 'WordPress request failed.'));
};
const server = process.env.VAUST_TLS_CERT && process.env.VAUST_TLS_KEY
  ? createSecureServer({
    cert: await readFile(process.env.VAUST_TLS_CERT),
    key: await readFile(process.env.VAUST_TLS_KEY),
  }, listener)
  : createServer(listener);
server.listen(Number(process.env.PORT ?? (origin.port || 4173)), '127.0.0.1');
