export const page = {
  id: 1,
  type: 'page',
  permalink: '/about/',
  title: 'About',
  fields: { subtitle: 'An ACF text field' },
};

export const post = {
  id: 2,
  type: 'post',
  permalink: '/journal/first-post/',
  title: 'First post',
  fields: {},
};

export const legacyPage = {
  id: 3,
  type: 'page',
  permalink: '/legacy/',
  title: 'Legacy',
  fields: {},
};

export const routeCases = [
  ['/about/', { kind: 'singular', status: 200, template: { key: 'page', renderer: 'framework' }, content: page }],
  [post.permalink, { kind: 'singular', status: 200, template: { key: 'single', renderer: 'framework' }, content: post }],
  ['/journal/', { kind: 'archive', status: 200, template: { key: 'archive', renderer: 'framework' }, items: [post] }],
  ['/?s=first', { kind: 'search', status: 200, template: { key: 'search', renderer: 'framework' }, items: [post] }],
  ['/?s=unknown', { kind: 'search', status: 200, template: { key: 'search', renderer: 'framework' }, items: [] }],
  ['/old-about/', { kind: 'redirect', status: 301, location: page.permalink }],
  ['/unknown/', { kind: 'missing', status: 404, template: { key: '404', renderer: 'framework' } }],
  ['/legacy/?source=nav', { kind: 'singular', status: 200, template: { key: 'page', renderer: 'php' }, content: legacyPage }],
];
