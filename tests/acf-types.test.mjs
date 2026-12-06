import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateAcfTypes } from '../packages/cli/src/acf-types.js';

test('generates declarations for string fields exposed by the ACF REST schema', () => {
  const result = generateAcfTypes({
    schema: { properties: { acf: { properties: {
      subtitle: { type: ['string', 'null'] },
      gallery: { type: 'array' },
      'call-to-action': { type: 'string' },
    } } } },
  });
  assert.equal(result, 'export interface AcfFields {\n  "call-to-action"?: string;\n  "subtitle"?: string;\n}\n');
});

test('explains how to enable REST schema visibility when ACF is absent', () => {
  assert.throws(() => generateAcfTypes({ schema: { properties: {} } }), /Enable Show in REST API/);
});
