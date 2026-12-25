import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const root = new URL('../src/vendor/sketchy-artwork/', import.meta.url);

function readEntries(text) {
  const entries = text.trim().split(/\r?\n/).map(line => {
    const match = /^([0-9a-f]{64})  ([\w.-]+(?:\/[\w.-]+)*)$/.exec(line);
    if (!match || match[2].split('/').some(part => part === '.' || part === '..')) {
      throw new Error(`Invalid artwork checksum entry: ${line}`);
    }
    return { expected: match[1], path: match[2] };
  });
  assert.equal(new Set(entries.map(entry => entry.path)).size, entries.length);
  return entries;
}

const entries = readEntries(readFileSync(new URL('SHA256SUMS', root), 'utf8'));

for (const entry of entries) {
  test(`matches the pinned artwork checksum for ${entry.path}`, () => {
    const file = fileURLToPath(new URL(entry.path, root));
    const digest = createHash('sha256').update(readFileSync(file)).digest('hex');
    assert.equal(digest, entry.expected);
  });
}

test('rejects missing or unsafe manifest entries', () => {
  assert.throws(() => readEntries(''), /Invalid artwork checksum entry/);
  assert.throws(() => readEntries(`${'a'.repeat(64)}  ../outside`), /Invalid artwork checksum entry/);
});
