import { mountWordPressApp } from '@vaust/vue';
import { legacyPage, routeCases } from '../../../tests/route-fixtures.mjs';
import Template from './Template.vue';

const state = document.getElementById('vaust-route');
const fixture = ([path]) => path === window.location.pathname + window.location.search;
const route = state
  ? JSON.parse(state.textContent)
  : routeCases.find(fixture)?.[1] ?? routeCases[0][1];
const templates = Object.fromEntries(['page', 'single', 'archive', 'search', '404'].map((key) => [key, Template]));

if (route.template.renderer === 'php' && !state) {
  document.getElementById('vaust').textContent = legacyPage.title;
} else {
  await mountWordPressApp({ element: '#vaust', route, templates });
}
