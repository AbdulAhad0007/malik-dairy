import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

function extractKeys(filePath) {
  const src = fs.readFileSync(filePath, 'utf8');
  // Match top-level and nested object keys like `keyName:`
  const matches = src.match(/^\s*([a-zA-Z0-9_]+)\s*:/gm) ?? [];
  return matches.map((m) => m.replace(':', '').trim());
}

test('English and Hindi translation files have matching keys', () => {
  const enKeys = extractKeys(path.resolve('src/i18n/en.ts'));
  const hiKeys = extractKeys(path.resolve('src/i18n/hi.ts'));

  const missingInHi = enKeys.filter((k) => !hiKeys.includes(k));
  const missingInEn = hiKeys.filter((k) => !enKeys.includes(k));

  assert.deepEqual(missingInHi, [], `Keys missing in hi.ts: ${missingInHi.join(', ')}`);
  assert.deepEqual(missingInEn, [], `Keys missing in en.ts: ${missingInEn.join(', ')}`);
  assert.ok(enKeys.length > 80, 'Expected full set of translation keys');
});
