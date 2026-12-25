// Guard JavaScript the browser must download up front, not lazy route/audio chunks.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';

const ROOT = new URL('../dist/', import.meta.url);
const LIMIT = 270 * 1024;

export function startupScripts(manifest) {
  const visited = new Set();
  const scripts = new Set();
  function visit(key) {
    if (visited.has(key)) return;
    visited.add(key);
    const asset = manifest[key];
    if (!asset) throw new Error(`Missing manifest entry: ${key}`);
    if (/\.m?js$/.test(asset.file)) scripts.add(asset.file);
    for (const dependency of asset.imports ?? []) visit(dependency);
  }
  visit('index.html');
  if (!scripts.size) throw new Error('No startup JavaScript in the Vite manifest');
  return [...scripts].sort();
}

export function checkBundle(root = ROOT, limit = LIMIT) {
  const manifest = JSON.parse(readFileSync(new URL('.vite/manifest.json', root), 'utf8'));
  const scripts = startupScripts(manifest);
  const size = scripts.reduce((sum, file) =>
    sum + gzipSync(readFileSync(new URL(file, root))).byteLength, 0);
  if (size > limit) {
    throw new Error(`Startup JS exceeds bundle budget: ${size} bytes gzip (maximum ${limit})`);
  }
  return { size, limit, count: scripts.length };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const root = process.argv[2] ? pathToFileURL(resolve(process.argv[2]) + '/') : ROOT;
    const result = checkBundle(root);
    console.log(`Startup JS: ${(result.size / 1024).toFixed(1)} KiB gzip in ${result.count} file(s), limit ${result.limit / 1024} KiB`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
