import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { setTimeout } from 'node:timers/promises';
import { test } from 'node:test';

const fixture = JSON.parse(await readFile(process.env.VAUST_TEST_PREVIEWS, 'utf8'));
const wp = new URL(process.env.VAUST_WORDPRESS_HOME);
const app = new URL(process.env.VAUST_ORIGIN);
const get = (url, headers) => fetch(url, { redirect: 'manual', headers });
const location = (response) => new URL(response.headers.get('location'), response.url);
const cookie = (response, name) => response.headers.getSetCookie()
  .find((value) => value.startsWith(name + '='))?.split(';')[0];

async function route(response) {
  const html = await response.text();
  const json = html.match(/<script id="vaust-route" type="application\/json">([^<]+)<\/script>/)?.[1];
  assert.ok(json, 'The app embeds the normalized route');
  return JSON.parse(json);
}

function privateResponse(response, status) {
  assert.equal(response.status, status);
  assert.match(response.headers.get('cache-control') ?? '', /\bprivate\b/);
  assert.match(response.headers.get('cache-control') ?? '', /\bno-store\b/);
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
}

async function issue(kind) {
  const start = await get(fixture.headless[kind]);
  privateResponse(start, 302);
  const verifier = cookie(start, '__Host-vaust-verifier');
  assert.ok(verifier);
  const launch = await get(location(start), { cookie: fixture.headless.cookie });
  privateResponse(launch, 302);
  return { verifier, url: location(launch) };
}

test('installed theme and headless build share public routes and ACF data', async () => {
  const themeCapabilities = await (await get(new URL('/wp-json/vaust/v1/capabilities', wp))).json();
  const headlessCapabilities = await (await get(new URL('/_vaust/capabilities', app))).json();
  assert.deepEqual(themeCapabilities.runtime, {
    mode: 'theme', provider: 'rest', authenticatedPreview: true, phpFallback: true, acf: true,
  });
  assert.deepEqual(headlessCapabilities, { ...themeCapabilities.runtime, mode: 'headless' });

  const cases = [
    ['/', 200, 'archive'],
    ['/about/', 200, 'page'],
    ['/journal/first-post/', 200, 'single'],
    ['/?s=first', 200, 'search'],
    ['/?s=zzzz-vaust-no-result', 200, 'search'],
    ['/zzzz-vaust-404/', 404, '404'],
  ];
  for (const [path, status, key] of cases) {
    const [theme, headless] = await Promise.all([get(new URL(path, wp)), get(new URL(path, app))]);
    assert.equal(theme.status, status, path);
    assert.equal(headless.status, status, path);
    const themeRoute = await route(theme);
    assert.equal(themeRoute.template.key, key);
    assert.deepEqual(await route(headless), themeRoute);
    if (key === 'page') assert.ok(themeRoute.content.fields.subtitle);
  }
  const themeRedirect = await get(new URL('/about', wp));
  const appRedirect = await get(new URL('/about', app));
  assert.equal(themeRedirect.status, 301);
  assert.equal(appRedirect.status, themeRedirect.status);
  assert.equal(location(appRedirect).pathname, location(themeRedirect).pathname);

  const fallback = await get(new URL('/legacy/?source=nav', app));
  assert.equal(fallback.status, 302);
  assert.equal(location(fallback).href, new URL('/legacy/?source=nav', wp).href);
  const php = await get(location(fallback));
  assert.equal(php.status, 200);
  assert.match(await php.text(), /data-renderer="php"/);
});

for (const kind of ['draft', 'autosave']) {
  test(`both outputs render the same private ${kind} and deny invalid access`, async () => {
    const themeUrl = new URL(fixture.theme[kind]);
    themeUrl.protocol = wp.protocol;
    const theme = await get(themeUrl, { cookie: fixture.theme.cookie });
    privateResponse(theme, 200);
    const themeRoute = await route(theme);
    privateResponse(await get(themeUrl), 403);
    privateResponse(await get(themeUrl, { cookie: fixture.theme.cookie, origin: 'https://invalid.example' }), 403);
    const expired = new URL(themeUrl);
    expired.searchParams.set('vaust_until', '1');
    privateResponse(await get(expired, { cookie: fixture.theme.cookie }), 403);

    const handoff = await issue(kind);
    privateResponse(await get(handoff.url, { cookie: '__Host-vaust-verifier=' + randomBytes(32).toString('hex') }), 403);
    const tampered = new URL(handoff.url);
    tampered.searchParams.set('code', randomBytes(32).toString('hex'));
    privateResponse(await get(tampered, { cookie: handoff.verifier }), 403);
    const invalidCallback = await fetch(new URL('/wp-json/vaust/v1/preview/exchange', wp), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: handoff.url.searchParams.get('code'),
        verifier: handoff.verifier.split('=')[1],
        callback: 'https://invalid.example/_vaust/preview',
      }),
    });
    privateResponse(invalidCallback, 403);
    const exchange = await get(handoff.url, { cookie: handoff.verifier });
    privateResponse(exchange, 303);
    const session = cookie(exchange, '__Host-vaust-preview');
    assert.ok(session);
    assert.match(exchange.headers.getSetCookie().join('\n'), /Secure; HttpOnly; SameSite=Lax/);
    privateResponse(await get(handoff.url, { cookie: handoff.verifier }), 403);

    const clean = location(exchange);
    assert.equal(clean.search, '');
    const headless = await get(clean, { cookie: session });
    privateResponse(headless, 200);
    assert.deepEqual(await route(headless), themeRoute);
    privateResponse(await get(clean), 403);
    privateResponse(await get(clean, { cookie: session, origin: 'https://invalid.example' }), 403);
    const publicPost = await route(await get(new URL('/journal/first-post/', app)));
    assert.notEqual(publicPost.content.title, themeRoute.content.title);
  });
}

test('the browser-bound code expires after 60 seconds', {
  skip: process.env.VAUST_TEST_CODE_EXPIRY !== '1',
}, async () => {
  const handoff = await issue('draft');
  await setTimeout(61_000);
  privateResponse(await get(handoff.url, { cookie: handoff.verifier }), 403);
});

test('WordPress logout immediately invalidates a redeemed headless session', {
  skip: !fixture.headless.logout,
}, async () => {
  const handoff = await issue('draft');
  const exchange = await get(handoff.url, { cookie: handoff.verifier });
  privateResponse(exchange, 303);
  const session = cookie(exchange, '__Host-vaust-preview');
  privateResponse(await get(location(exchange), { cookie: session }), 200);
  const logout = await get(fixture.headless.logout, { cookie: fixture.headless.cookie });
  assert.equal(logout.status, 302);
  privateResponse(await get(location(exchange), { cookie: session }), 403);
});
