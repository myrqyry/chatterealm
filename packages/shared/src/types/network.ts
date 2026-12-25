import type { GameWorld, Player, Position } from './game';

/**
 * Options for configuring the WebSocket rate limiter.
 */
export interface RateLimiterOptions {
  /**
   * The maximum number of events allowed per window.
   * @default 10
   */
  maxEvents?: number;

  /**
   * The time window in milliseconds.
   * @default 1000 (1 second)
   */
  windowMs?: number;
}
/** Entity collections replace whole arrays; only the terrain grid supports cell patches. */
export type WorldLifecycle = Pick<GameWorld, 'phase' | 'cataclysmCircle' |
  'cataclysmRoughnessMultiplier' | 'worldAge' | 'lastResetTime' | 'rebirth' | 'round' | 'regionSeed' | 'regionTheme'>;

export type GridCellPatch = Position & { tile: GameWorld['grid'][number][number] };

// An opt-in transport capability, not a participant identity or permission.
export const COMPACT_PLAYER_AVATARS = 'compactPlayerAvatars';
export type CompactPlayer = Omit<Player, 'avatar'> & { avatar?: string };

export type GameStateDelta =
  | { type: 'players'; compact?: false; data: Player[] }
  | { type: 'players'; compact: true; data: CompactPlayer[] }
  | { type: 'npcs'; data: GameWorld['npcs'] }
  | { type: 'items'; data: GameWorld['items'] }
  | { type: 'buildings'; data: GameWorld['buildings'] }
  | { type: 'grid'; data: GameWorld['grid'] }
  | { type: 'grid_patch'; data: GridCellPatch[] }
  | { type: 'world'; data: WorldLifecycle };

export function applyGameStateDeltas(world: GameWorld, deltas: GameStateDelta[]): GameWorld {
  let next = { ...world };
  for (const delta of deltas) {
    if (delta.type === 'world') next = { ...next, ...delta.data };
    else if (delta.type === 'players') {
      if (delta.compact === true) {
        // Ordinary state still replaces the entire roster. Only omitted avatar
        // bytes inherit by player ID from this connection's full snapshot.
        const avatars = new Map(next.players.map(({id, avatar}) => [id, avatar]));
        next.players = delta.data.map(player => ({
          ...player, avatar: player.avatar ?? avatars.get(player.id) ?? ''
        }));
      } else next.players = delta.data;
    }
    else if (delta.type === 'npcs') next.npcs = delta.data;
    else if (delta.type === 'items') next.items = delta.data;
    else if (delta.type === 'buildings') next.buildings = delta.data;
    else if (delta.type === 'grid') next.grid = delta.data;
    else if (delta.type === 'grid_patch') next.grid = applyGridPatch(next.grid, delta.data);
  }
  return next;
}

/** Keep untouched rows shared, but replace the grid identity for the terrain renderer. */
function applyGridPatch(grid: GameWorld['grid'], patches: GridCellPatch[]): GameWorld['grid'] {
  let next = grid;
  const copiedRows = new Set<number>();
  for (const {x, y, tile} of patches) {
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 ||
        x >= (grid[y]?.length ?? 0)) continue;
    if (next === grid) next = grid.slice();
    if (!copiedRows.has(y)) {
      next[y] = grid[y].slice();
      copiedRows.add(y);
    }
    next[y][x] = tile;
  }
  return next;
}

/** Stable server/client perimeter-first order, with explicit row-major tie breaks. */
export function getRebirthOrder(grid: GameWorld['grid'], center: Position): Position[] {
  return grid.flat().map(tile => tile.position).sort((a, b) =>
    Math.hypot(b.x - center.x, b.y - center.y) -
    Math.hypot(a.x - center.x, a.y - center.y) || a.y - b.y || a.x - b.x
  );
}
