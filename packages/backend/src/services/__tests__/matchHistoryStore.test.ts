import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile, mkdir, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RoundResult } from '@chatterealm/shared';
import { MatchHistoryStore } from '../MatchHistoryStore';

let scratch: string;
let file: string;

beforeEach(async () => {
  scratch = await mkdtemp(join(tmpdir(), 'realm-match-history-'));
  file = join(scratch, 'history.jsonl');
});
afterEach(async () => { await rm(scratch, { recursive: true, force: true }); });

const winner = (number: number, id = 'provider-account-id', displayName = 'Scout'): RoundResult => ({
  number, winner: { id, displayName }, reason: 'last-survivor',
});

test('one write per round, no raw account identifier, history survives restart', async () => {
  const first = await MatchHistoryStore.load(file);
  await Promise.all([first.record(winner(1)), first.record(winner(1)), first.record(winner(2, 'other', 'Rook'))]);
  await first.record({ number: 3, winner: null, reason: 'draw' });
  const raw = await readFile(file, 'utf8');
  expect(raw.trim().split('\n')).toHaveLength(3);
  expect(raw).not.toContain('provider-account-id');
  expect((await stat(file)).mode & 0o077).toBe(0);
  const reopened = await MatchHistoryStore.load(file);
  await reopened.record(winner(1, 'provider-account-id', 'New Scout\n'));
  expect(reopened.topWinners()).toEqual([{ displayName: 'New Scout', wins: 2 }, { displayName: 'Rook', wins: 1 }]);
});

test('damaged rows recover, retention remains bounded on disk, and large files are untouched', async () => {
  const row = JSON.stringify({ at: 0, reason: 'survived', winner: {
    key: createHash('sha256').update('old').digest('hex'), displayName: 'Old',
  } });
  await writeFile(file, [row, '{bad', ...Array(1000).fill(row)].join('\n'));
  const history = await MatchHistoryStore.load(file);
  expect(history.topWinners()).toEqual([{ displayName: 'Old', wins: 1000 }]);
  await history.record(winner(1));
  expect((await readFile(file, 'utf8')).trim().split('\n')).toHaveLength(1000);
  expect(history.topWinners()[0]).toEqual({ displayName: 'Old', wins: 999 });
  await writeFile(file, Buffer.alloc(600_000));
  await expect(MatchHistoryStore.load(file)).rejects.toThrow('bounded');
  expect((await stat(file)).size).toBe(600_000);
});

test('failed atomic write does not advance the cursor or poison subsequent writes', async () => {
  const history = await MatchHistoryStore.load(file);
  await mkdir(file);
  await expect(history.record(winner(1))).rejects.toThrow();
  expect(history.topWinners()).toEqual([]);
  await rm(file, { recursive: true });
  await history.record(winner(1));
  expect(history.topWinners()).toEqual([{ displayName: 'Scout', wins: 1 }]);
});
