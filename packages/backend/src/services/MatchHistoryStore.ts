import { createHash, randomUUID } from 'node:crypto';
import { mkdir, open, rename, unlink } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import type { RoundResult } from '@chatterealm/shared';

const LIMIT = 1000;
const MAX_BYTES = 512 * 1024;
type Row = { at: number; reason: RoundResult['reason']; winner: { key: string; displayName: string } | null };
export type Winner = { displayName: string; wins: number };

function validRow(value: unknown): value is Row {
  if (!value || typeof value !== 'object') return false;
  const row = value as Row;
  if (!Number.isSafeInteger(row.at) || row.at < 0) return false;
  if (row.reason === 'draw') return row.winner === null;
  return (row.reason === 'survived' || row.reason === 'last-survivor') &&
    typeof row.winner?.key === 'string' && /^[a-f0-9]{64}$/.test(row.winner.key) &&
    typeof row.winner.displayName === 'string' && row.winner.displayName.length <= 48;
}

function compactName(value: string): string {
  return value.replace(/[\p{Cc}\p{Cf}]/gu, '').trim().slice(0, 48) || 'Unknown';
}

/** Opt-in single-writer local history, not a player account database. */
export class MatchHistoryStore {
  private seenRound = 0;
  private pending: Promise<void> = Promise.resolve();

  private constructor(private readonly file: string, private rows: Row[]) {}

  static async load(file: string): Promise<MatchHistoryStore> {
    const path = resolve(file);
    let handle;
    try {
      handle = await open(path, 'r');
      const info = await handle.stat();
      if (!info.isFile() || info.size > MAX_BYTES) throw new Error('History is not a bounded regular file');
      const bytes = Buffer.alloc(info.size);
      const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0);
      const rows: Row[] = [];
      for (const line of bytes.subarray(0, bytesRead).toString('utf8').split('\n')) {
        if (!line) continue;
        try {
          const row: unknown = JSON.parse(line);
          if (validRow(row)) rows.push({ at: row.at, reason: row.reason, winner: row.winner ? {
            key: row.winner.key, displayName: compactName(row.winner.displayName),
          } : null });
        } catch { /* skip a damaged record, not the whole history */ }
      }
      return new MatchHistoryStore(path, rows.slice(-LIMIT));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      return new MatchHistoryStore(path, []);
    } finally {
      await handle?.close();
    }
  }

  record(result: RoundResult, at = Date.now()): Promise<void> {
    // Copy the small result before awaiting: the authoritative world is mutable.
    const { number, reason, winner } = result;
    const row: Row = {
      at, reason, winner: winner ? {
        key: createHash('sha256').update(winner.id).digest('hex'),
        displayName: compactName(winner.displayName),
      } : null,
    };
    const write = this.pending.then(async () => {
      if (!Number.isSafeInteger(number) || number <= this.seenRound || !validRow(row)) return;
      const next = [...this.rows.slice(1 - LIMIT), row];
      const parent = dirname(this.file);
      await mkdir(parent, { recursive: true, mode: 0o700 });
      const temp = this.file + '.' + randomUUID() + '.tmp';
      try {
        const target = await open(temp, 'wx', 0o600);
        try {
          await target.writeFile(next.map(entry => JSON.stringify(entry)).join('\n') + '\n');
          await target.sync();
        } finally {
          await target.close();
        }
        await rename(temp, this.file);
      } finally {
        await unlink(temp).catch(() => {});
      }
      this.rows = next;
      this.seenRound = number;
    });
    this.pending = write.catch(() => {});
    return write;
  }

  topWinners(): Winner[] {
    const totals = new Map<string, Winner & { key: string }>();
    for (const { winner } of this.rows) {
      if (!winner) continue;
      const wins = (totals.get(winner.key)?.wins ?? 0) + 1;
      totals.set(winner.key, { ...winner, wins });
    }
    return [...totals.values()].sort((a,b) => b.wins - a.wins ||
      a.displayName.localeCompare(b.displayName) || a.key.localeCompare(b.key)).slice(0, 5)
      .map(({ displayName, wins }) => ({ displayName, wins }));
  }
}
