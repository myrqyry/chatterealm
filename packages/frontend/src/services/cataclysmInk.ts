import { getRebirthOrder, type GameWorld, type Position } from '@chatterealm/shared';

export interface InkCell extends Position {
  chaos: number;
  opacity: number;
  seed: number;
}

export function fnv1a(input: string | ArrayLike<number>, step = 1): number {
  let hash = 2166136261;
  if (typeof input === 'string') {
    for (let i = 0; i < input.length; i += step) {
      hash = Math.imul(hash ^ input.charCodeAt(i), 16777619);
    }
  } else {
    for (let i = 0; i < input.length; i += step) {
      hash = Math.imul(hash ^ input[i], 16777619);
    }
  }
  return hash;
}

// FNV-1a seeded geometry, adapted from Sketchy Chat's seededRandom utility.
// RoughJS treats seed=0 as nondeterministic, so always return a positive seed.
export function inkSeed(key: string): number {
  let hash = fnv1a(key);
  // Avalanche the FNV state so neighbouring coordinate suffixes decorrelate.
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
  return ((hash ^ (hash >>> 16)) >>> 1) || 1;
}

export function buildInkCells(world: GameWorld): InkCell[] {
  if (world.phase === 'exploration') return [];
  const { center, radius, isActive } = world.cataclysmCircle;
  const cell = (position: Position, chaos: number, opacity: number): InkCell => ({
    ...position, chaos, opacity,
    seed: inkSeed(world.id + ':' + world.lastResetTime + ':' + position.x + ',' + position.y)
  });
  if (world.phase === 'rebirth') {
    // Never reveal a cell before the server has actually rewritten it.
    return getRebirthOrder(world.grid, center)
      .slice(world.rebirth?.revealedCells ?? 0)
      .map(position => cell(position, 1, 1));
  }
  if (!isActive) return [];
  return world.grid.flat().flatMap(({ position }) => {
    const depth = Math.hypot(position.x - center.x, position.y - center.y) - radius;
    if (depth <= 0) return [];
    const chaos = Math.min(1, depth / 1.5);
    return [cell(position, chaos, Math.min(1, 0.25 + chaos * 0.9))];
  });
}

export function fitMapToCanvas(width: number, height: number, columns: number, rows: number, padding: number) {
  const tileSize = Math.max(0, Math.min(
    (width - padding * 2) / Math.max(1, columns),
    (height - padding * 2) / Math.max(1, rows),
    160
  ));
  return { tileSize, offset: { x: (width - columns * tileSize) / 2, y: (height - rows * tileSize) / 2 } };
}
