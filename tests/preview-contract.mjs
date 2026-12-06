import assert from 'node:assert/strict';
import { test } from 'node:test';
import { content, handoffCases, previewCases } from './preview-fixtures.mjs';

export function registerPreviewContract({ theme, headless }) {
  for (const scenario of previewCases) {
    test(scenario.name, async (context) => {
      const results = [];

      for (const [mode, adapter] of Object.entries({ theme, headless })) {
        await context.test(mode, async () => {
          const result = await adapter.preview(scenario.name, structuredClone(content));
          assert.equal(result.outcome, scenario.outcome);
          assert.deepEqual(result.content, scenario.content);
          assert.deepEqual(result.version, scenario.version);
          assert.match(result.headers['cache-control'], /\bprivate\b/i);
          assert.match(result.headers['cache-control'], /\bno-store\b/i);
          assert.equal(result.headers['referrer-policy'], 'no-referrer');
          assert.equal(result.sharedCacheHit, false);

          if (scenario.publicStatus !== undefined) {
            assert.equal(result.publicResponse.status, scenario.publicStatus);
            assert.deepEqual(
              result.publicResponse.content,
              scenario.publicStatus === 200 ? content.published : undefined,
            );
          }

          results.push(result.content);
        });
      }

      assert.deepEqual(results[0], results[1]);
    });
  }

  for (const scenario of handoffCases) {
    test(`headless handoff rejects ${scenario}`, async () => {
      const result = await headless.handoff(scenario, structuredClone(content));
      assert.equal(result.outcome, 'denied');
      assert.equal(result.sessionCreated, false);
      assert.equal(result.content, undefined);
    });
  }
}
