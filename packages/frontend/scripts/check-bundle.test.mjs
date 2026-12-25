import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { checkBundle, startupScripts } from './check-bundle.mjs';

const manifest = {
  'index.html': { file: 'app.js', imports: ['a', 'b'], dynamicImports: ['demo'] },
  a: { file: 'shared.js', imports: ['b'] },
  b: { file: 'support.js', imports: ['a'] },
  demo: { file: 'demo.js' },
};

test('walks each static dependency once and excludes optional chunks', () => {
  assert.deepEqual(startupScripts(manifest), ['app.js', 'shared.js', 'support.js']);
  assert.throws(() => startupScripts({ 'index.html': manifest['index.html'] }), /Missing manifest entry: a/);
});

test('fails when compressed startup scripts exceed the byte budget', () => {
  const dir = mkdtempSync(join(tmpdir(), 'realm-bundle-'));
  try {
    mkdirSync(join(dir, '.vite'));
    writeFileSync(join(dir, '.vite', 'manifest.json'), JSON.stringify(manifest));
    for (const file of startupScripts(manifest)) writeFileSync(join(dir, file), 'const test = "payload";');
    const root = pathToFileURL(dir + '/');
    const result = checkBundle(root, 1024);
    assert.equal(result.count, 3);
    assert.throws(() => checkBundle(root, result.size - 1), /exceeds bundle budget/);
    assert.equal(checkBundle(root, result.size).size, result.size);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
