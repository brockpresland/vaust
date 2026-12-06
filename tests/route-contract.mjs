import assert from 'node:assert/strict';
import { test } from 'node:test';
import { routeCases } from './route-fixtures.mjs';

export function registerRouteContract({ theme, headless }) {
  for (const [path, expected] of routeCases) {
    test(`route parity for ${path}`, async () => {
      const results = await Promise.all([theme.route(path), headless.route(path)]);
      for (const { route } of results) {
        assert.deepEqual(route, expected);
      }

      const [themeResult, headlessResult] = results;
      if (expected.template?.renderer === 'php') {
        assert.equal(themeResult.delivery, 'wordpress-template');
        assert.equal(headlessResult.delivery, 'wordpress-origin');
        assert.equal(headlessResult.forwardedPath, path);
      } else {
        const delivery = expected.kind === 'redirect' ? 'redirect' : 'framework';
        assert.equal(themeResult.delivery, delivery);
        assert.equal(headlessResult.delivery, delivery);
      }
    });
  }
}
