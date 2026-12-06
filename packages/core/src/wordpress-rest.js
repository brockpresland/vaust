const contentRoutes = { page: 'pages', post: 'posts' };

export function createWordPressRestProvider(restUrl, { fetch: request = globalThis.fetch } = {}) {
  const root = new URL(restUrl);
  if (!['http:', 'https:'].includes(root.protocol) || root.username || root.password) {
    throw new TypeError('Expected a WordPress HTTP(S) REST root URL');
  }

  const provider = {
    async resolve(url) {
      const target = new URL(url);
      if (target.origin !== root.origin || target.username || target.password) {
        throw new TypeError('Expected a permalink on the WordPress REST origin');
      }
      target.searchParams.set('_vaust_route', '1');

      const response = await request(target, { credentials: 'omit', redirect: 'manual' });
      if (response.status === 301 || response.status === 302) {
        const location = response.headers.get('location');
        if (!location) {
          throw new Error('WordPress redirect is missing its location');
        }
        const destination = new URL(location, target);
        if (!['http:', 'https:'].includes(destination.protocol) || destination.username || destination.password) {
          throw new TypeError('Invalid WordPress redirect location');
        }
        destination.searchParams.delete('_vaust_route');
        const path = destination.pathname + destination.search + destination.hash;
        return {
          kind: 'redirect',
          status: response.status,
          location: destination.origin === root.origin && !path.startsWith('//') ? path : destination.href,
        };
      }

      if (!response.ok && response.status !== 404) {
        throw new Error(`WordPress route request failed (HTTP ${response.status})`);
      }
      const route = await response.json();
      const missing = { kind: 'missing', status: 404, template: { key: '404', renderer: 'framework' } };
      if (response.status === 404 && route?.kind === 'missing') {
        return missing;
      }
      if (response.status === 200 && route?.kind === 'singular' &&
          ((route.type === 'page' && route.template === 'page') ||
           (route.type === 'post' && route.template === 'single'))) {
        const content = await provider.getPublishedContent(route.type, route.id);
        return content
          ? { kind: 'singular', status: 200, template: { key: route.template, renderer: 'framework' }, content }
          : missing;
      }
      if (response.status === 200 && ['archive', 'search'].includes(route?.kind) &&
          route.template === route.kind && Array.isArray(route.items)) {
        const items = await Promise.all(route.items.map(({ type, id }) => provider.getPublishedContent(type, id)));
        return {
          kind: route.kind,
          status: 200,
          template: { key: route.kind, renderer: 'framework' },
          items: items.filter((item) => item !== null),
        };
      }
      throw new TypeError('Invalid WordPress route context');
    },

    async getPublishedContent(type, id) {
      if (!Object.hasOwn(contentRoutes, type) || !Number.isSafeInteger(id) || id < 1) {
        throw new TypeError('Expected a page or post and a positive integer ID');
      }

      const route = `/wp/v2/${contentRoutes[type]}/${id}`;
      const url = new URL(root);
      if (url.searchParams.has('rest_route')) {
        url.searchParams.set('rest_route', route);
      } else {
        url.pathname = root.pathname.replace(/\/$/, '') + route;
      }
      url.searchParams.set('context', 'view');
      url.searchParams.set('_fields', 'id,type,status,link,title.rendered,content.protected,acf');

      const response = await request(url, {
        credentials: 'omit',
        headers: { Accept: 'application/json' },
      });
      if (response.status === 404) {
        const error = await response.json().catch(() => null);
        if (error?.code === 'rest_post_invalid_id') {
          return null;
        }
      }
      if (!response.ok) {
        throw new Error(`WordPress REST request failed (HTTP ${response.status})`);
      }

      const item = await response.json();
      if (item?.id !== id || item.type !== type || typeof item.status !== 'string' ||
          typeof item.content?.protected !== 'boolean') {
        throw new TypeError('Invalid WordPress REST content response');
      }
      if (item.status !== 'publish' || item.content.protected) {
        return null;
      }
      if (typeof item.link !== 'string' || typeof item.title?.rendered !== 'string') {
        throw new TypeError('Invalid WordPress REST permalink or title');
      }
      const permalink = new URL(item.link);
      if (!['http:', 'https:'].includes(permalink.protocol) || permalink.pathname.startsWith('//')) {
        throw new TypeError('Invalid WordPress REST permalink');
      }
      const acf = item.acf && typeof item.acf === 'object' && !Array.isArray(item.acf)
        ? item.acf
        : {};

      return {
        id,
        type,
        permalink: permalink.pathname + permalink.search,
        title: item.title.rendered,
        fields: Object.fromEntries(
          Object.entries(acf).filter(([, value]) => typeof value === 'string'),
        ),
      };
    },
  };
  return provider;
}
