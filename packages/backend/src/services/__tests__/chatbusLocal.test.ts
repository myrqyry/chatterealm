import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { startChatbusLocal } from '../chatbusLocal';

test('local Chatbus only connects explicitly configured channels and owns their shutdown', async () => {
  const closes = jest.fn();
  const connect = jest.fn(() => ({close: closes}));
  const load = jest.fn(() => ({createBrowserChatSource: () => ({connect})}));
  expect(await startChatbusLocal({}, load)).toBeUndefined();
  expect(load).not.toHaveBeenCalled();
  await expect(startChatbusLocal({CHATBUS_MODULE:'/tmp/chatbus.mjs', CHATBUS_CHANNELS:'twitch:room,unknown:room'}, load)).rejects.toThrow();
  expect(connect).not.toHaveBeenCalled();
  const local = await startChatbusLocal({CHATBUS_MODULE:'/tmp/chatbus.mjs', CHATBUS_CHANNELS:'twitch:room,kick:room'}, load);
  expect(connect).toHaveBeenCalledTimes(2);
  expect(connect).toHaveBeenCalledWith(expect.objectContaining({platform:'twitch',channel:'room'}));
  local?.close();
  local?.close();
  expect(closes).toHaveBeenCalledTimes(2);
});

test('local Chatbus supports async dynamic loaders and rejects production env', async () => {
  const closes = jest.fn();
  const connect = jest.fn(() => ({ close: closes }));
  const asyncLoad = jest.fn(async () => ({ createBrowserChatSource: () => ({ connect }) }));
  await expect(
    startChatbusLocal({ NODE_ENV: 'production', CHATBUS_MODULE: '/tmp/chatbus.mjs', CHATBUS_CHANNELS: 'twitch:room' }, asyncLoad)
  ).rejects.toThrow('development-only');
  const local = await startChatbusLocal(
    { CHATBUS_MODULE: '/tmp/chatbus.mjs', CHATBUS_CHANNELS: 'twitch:room' },
    asyncLoad
  );
  expect(asyncLoad).toHaveBeenCalledWith('/tmp/chatbus.mjs');
  expect(connect).toHaveBeenCalledTimes(1);
  local?.close();
  expect(closes).toHaveBeenCalledTimes(1);
});

test('native dynamic import loads an .mjs bundle via file URL on Node 20+', () => {
  const dir = mkdtempSync(join(tmpdir(), 'chatbus-esm-test-'));
  const modulePath = join(dir, 'fake-chatbus.mjs');
  try {
    writeFileSync(
      modulePath,
      'export function createBrowserChatSource() { return { connect() { return { close() {} }; } }; }\n'
    );
    const out = execFileSync(
      process.execPath,
      ['-e', 'const fn = new Function("s", "return import(s);"); fn(process.argv[1]).then(m => console.log(typeof m.createBrowserChatSource));', pathToFileURL(modulePath).href],
      { encoding: 'utf8' }
    );
    expect(out.trim()).toBe('function');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
