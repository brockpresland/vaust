import { legacyPage, page, post } from './route-fixtures.mjs';

function singular(content, renderer = 'framework') {
  const key = content.type === 'page' ? 'page' : 'single';
  return { kind: 'singular', status: 200, template: { key, renderer }, content };
}

function resolve(path) {
  const url = new URL(path, 'https://fixture.invalid');
  const search = url.searchParams.get('s');
  if (search !== null) {
    const items = [post].filter(({ title }) => title.toLowerCase().includes(search.toLowerCase()));
    return { kind: 'search', status: 200, template: { key: 'search', renderer: 'framework' }, items };
  }

  switch (url.pathname) {
    case page.permalink: return singular(page);
    case post.permalink: return singular(post);
    case legacyPage.permalink: return singular(legacyPage, 'php');
    case '/journal/':
      return { kind: 'archive', status: 200, template: { key: 'archive', renderer: 'framework' }, items: [post] };
    case '/old-about/':
      return { kind: 'redirect', status: 301, location: page.permalink };
    default:
      return { kind: 'missing', status: 404, template: { key: '404', renderer: 'framework' } };
  }
}

function preview(name, fixtures) {
  const response = {
    headers: { 'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer' },
    sharedCacheHit: false,
  };
  switch (name) {
    case 'saved draft':
      return {
        ...response,
        outcome: 'ok',
        content: fixtures.draft,
        version: { kind: 'draft' },
        publicResponse: { status: 404 },
      };
    case 'draft saved in place':
      return {
        ...response,
        outcome: 'ok',
        content: fixtures.updatedDraft,
        version: { kind: 'draft' },
        publicResponse: { status: 404 },
      };
    case 'editor autosave':
      return {
        ...response,
        outcome: 'ok',
        content: { ...fixtures.published, title: fixtures.editorAutosave.title },
        version: { kind: 'autosave', revisionId: fixtures.editorAutosave.id },
        publicResponse: { status: 200, content: fixtures.published },
      };
    case 'missing autosave':
    case 'another user’s autosave':
    case 'autosave belongs to a different post':
      return { ...response, outcome: 'unavailable' };
    default:
      return { ...response, outcome: 'denied' };
  }
}

export const theme = {
  preview,
  async route(path) {
    const route = resolve(path);
    if (route.template?.renderer === 'php') {
      return { route, delivery: 'wordpress-template' };
    }
    return { route, delivery: route.kind === 'redirect' ? 'redirect' : 'framework' };
  },
};

export const headless = {
  preview,
  async route(path) {
    const route = resolve(path);
    if (route.template?.renderer === 'php') {
      return { route, delivery: 'wordpress-origin', forwardedPath: path };
    }
    return { route, delivery: route.kind === 'redirect' ? 'redirect' : 'framework' };
  },
  async handoff() {
    return { outcome: 'denied', sessionCreated: false };
  },
};
