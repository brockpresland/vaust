export { VAUST_PROTOCOL_VERSION } from '@vaust/core';

import { createApp, h } from 'vue';
import { createRouter, createWebHistory, RouterView } from 'vue-router';

export async function mountWordPressApp({ element, route, templates }) {
  const template = templates[route.template.key];
  if (!template) {
    throw new Error(`Missing Vue template: ${route.template.key}`);
  }
  const router = createRouter({
    history: createWebHistory(),
    routes: [{ path: '/:pathMatch(.*)*', component: template, props: () => ({ route }) }],
  });
  // Resolve each document through WordPress, including redirects and legacy PHP routes.
  router.beforeEach((to, from) => {
    if (from.matched.length && to.path + JSON.stringify(to.query) !== from.path + JSON.stringify(from.query)) {
      window.location.assign(to.fullPath);
      return false;
    }
  });
  const app = createApp({ render: () => h(RouterView) });
  app.use(router);
  await router.isReady();
  app.mount(element);
  return { app, router };
}

