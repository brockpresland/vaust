import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createWordPressRestProvider } from '../packages/core/src/index.js';

const page = {
  id: 1,
  type: 'page',
  status: 'publish',
  link: 'https://wp.example/site/about/',
  title: { rendered: 'About' },
  content: { protected: false },
  acf: { subtitle: 'Example', gallery: [123] },
};

test('normalizes a page using the public view and a subdirectory REST root', async () => {
  const provider = createWordPressRestProvider('https://wp.example/site/wp-json/', {
    fetch: async (url, options) => {
      assert.equal(url.pathname, '/site/wp-json/wp/v2/pages/1');
      assert.equal(url.searchParams.get('context'), 'view');
      assert.equal(options.credentials, 'omit');
      return Response.json(page);
    },
  });
  assert.deepEqual(await provider.getPublishedContent('page', 1), {
    id: 1, type: 'page', permalink: '/site/about/', title: 'About', fields: { subtitle: 'Example' },
  });
});

test('reads a post with plain permalinks and preserves the permalink query', async () => {
  const provider = createWordPressRestProvider('https://wp.example/site/index.php?rest_route=/', {
    fetch: async (url) => {
      assert.equal(url.pathname, '/site/index.php');
      assert.equal(url.searchParams.get('rest_route'), '/wp/v2/posts/2');
      return Response.json({ ...page, id: 2, type: 'post', link: 'https://wp.example/site/?p=2', acf: null });
    },
  });
  assert.equal((await provider.getPublishedContent('post', 2)).permalink, '/site/?p=2');
});

test('suppresses protected and unpublished records and recognizes a missing WordPress ID', async () => {
  const responses = [
    Response.json({ ...page, content: { protected: true } }),
    Response.json({ ...page, status: 'draft' }),
    Response.json({ code: 'rest_post_invalid_id' }, { status: 404 }),
  ];
  const provider = createWordPressRestProvider('https://wp.example/wp-json/', {
    fetch: async () => responses.shift(),
  });
  for (let index = 0; index < 3; index++) {
    assert.equal(await provider.getPublishedContent('page', 1), null);
  }
});

test('surfaces endpoint failures and rejects malformed content responses', async () => {
  const responses = [
    new Response('Not Found', { status: 404 }),
    Response.json({ ...page, id: 2 }),
  ];
  const provider = createWordPressRestProvider('https://wp.example/wp-json/', {
    fetch: async () => responses.shift(),
  });
  await assert.rejects(provider.getPublishedContent('page', 1), /HTTP 404/);
  await assert.rejects(provider.getPublishedContent('page', 1), /Invalid WordPress REST content/);
});

test('resolves a native WordPress permalink before reading published content', async () => {
  const provider = createWordPressRestProvider('https://wp.example/site/wp-json/', {
    fetch: async (url, options) => {
      if (url.pathname === '/site/about/') {
        assert.equal(url.searchParams.get('source'), 'nav');
        assert.equal(url.searchParams.get('_vaust_route'), '1');
        assert.equal(options.redirect, 'manual');
        assert.equal(options.credentials, 'omit');
        return Response.json({ kind: 'singular', template: 'page', type: 'page', id: 1 });
      }
      assert.equal(url.pathname, '/site/wp-json/wp/v2/pages/1');
      return Response.json(page);
    },
  });
  const route = await provider.resolve(new URL('https://wp.example/site/about/?source=nav'));
  assert.deepEqual(route.template, { key: 'page', renderer: 'framework' });
  assert.equal(route.content.permalink, '/site/about/');
  await assert.rejects(provider.resolve(new URL('https://other.example/')), /WordPress REST origin/);
});

test('preserves WordPress redirects, empty searches, and 404 status', async () => {
  const responses = [
    new Response(null, { status: 301, headers: { location: '/site/about/?source=nav&_vaust_route=1' } }),
    Response.json({ kind: 'search', template: 'search', items: [] }),
    Response.json({ kind: 'missing', template: '404' }, { status: 404 }),
  ];
  const provider = createWordPressRestProvider('https://wp.example/site/wp-json/', {
    fetch: async () => responses.shift(),
  });
  assert.deepEqual(await provider.resolve(new URL('https://wp.example/old/')), {
    kind: 'redirect', status: 301, location: '/site/about/?source=nav',
  });
  assert.deepEqual(await provider.resolve(new URL('https://wp.example/?s=empty')), {
    kind: 'search', status: 200, template: { key: 'search', renderer: 'framework' }, items: [],
  });
  assert.deepEqual(await provider.resolve(new URL('https://wp.example/missing/')), {
    kind: 'missing', status: 404, template: { key: '404', renderer: 'framework' },
  });
});
