// Checks that every t('key') used in the code exists in English and German.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.navigator ??= { languages: ['en'] };
globalThis.document ??= { documentElement: {} };
const { _dict } = await import('../js/i18n.js');

function sources(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) return d.name === 'vendor' ? [] : sources(p);
    return p.endsWith('.js') ? [p] : [];
  });
}

test('all used keys are translated', () => {
  const used = new Set();
  for (const file of sources(new URL('../js', import.meta.url).pathname)) {
    const src = fs.readFileSync(file, 'utf8');
    for (const m of src.matchAll(/\bt\(\s*'([a-z0-9_]+)'/g)) used.add(m[1]);
    // keys chosen with a ternary: t(cond ? 'a' : 'b')
    for (const m of src.matchAll(/\bt\([^)]*?\?\s*'([a-z0-9_]+)'\s*:\s*'([a-z0-9_]+)'/g)) { used.add(m[1]); used.add(m[2]); }
  }
  assert.ok(used.size > 50);
  for (const lang of ['en', 'de']) {
    const missing = [...used].filter((k) => !(k in _dict[lang]));
    assert.deepEqual(missing, [], `missing in ${lang}`);
  }
});

test('both languages have the same keys and placeholders', () => {
  assert.deepEqual(Object.keys(_dict.de).sort(), Object.keys(_dict.en).sort());
  const vars = (s) => JSON.stringify(s).match(/\{\w+\}/g)?.sort() ?? [];
  for (const k of Object.keys(_dict.en)) assert.deepEqual(vars(_dict.de[k]), vars(_dict.en[k]), k);
});
