import { describe, expect, it } from 'vitest';
import { BiomeType, type GameWorld } from '@chatterealm/shared';
import { buildInkCells, fitMapToCanvas, inkSeed } from '../cataclysmInk';

const grid = Array.from({ length: 5 }, (_, y) => Array.from({ length: 5 }, (_, x) => ({
  position: { x, y }, type: BiomeType.PLAIN, movementCost: 1, defenseBonus: 0, visibilityModifier: 1
})));
const world: GameWorld = {
  id: 'ink-test', grid, players: [], npcs: [], items: [], buildings: [],
  phase: 'cataclysm', worldAge: 0, lastResetTime: 123,
  cataclysmCircle: { center: { x: 2, y: 2 }, radius: 1, isActive: true, shrinkRate: 1, nextShrinkTime: 300 },
  cataclysmRoughnessMultiplier: 3
};

describe('cataclysm ink visibility', () => {
  it('keeps the safe circle clear and makes deeper cells more illegible', () => {
    const ink = buildInkCells(world);
    expect(ink.find(c => c.x === 2 && c.y === 2)).toBeUndefined();
    expect(ink.find(c => c.x === 3 && c.y === 2)).toBeUndefined();
    const edge = ink.find(c => c.x === 3 && c.y === 3)!;
    const far = ink.find(c => c.x === 0 && c.y === 0)!;
    expect(far.chaos).toBeGreaterThan(edge.chaos);
    expect(far.opacity).toBe(1);
    expect(buildInkCells({ ...world, worldAge: 100 })).toEqual(ink);
  });

  it('covers all old tiles at rebirth start and reveals exactly the server-rewritten prefix', () => {
    const rebirth = { startedAt: 100, endsAt: 200, revealedCells: 0, totalCells: 25 };
    const rebuilding: GameWorld = { ...world, phase: 'rebirth', rebirth };
    expect(buildInkCells(rebuilding)).toHaveLength(25);
    const partial = buildInkCells({ ...rebuilding, rebirth: { ...rebirth, revealedCells: 4 } });
    expect(partial).toHaveLength(21);
    for (const x of [0,4]) for (const y of [0,4]) {
      expect(partial.find(c => c.x === x && c.y === y)).toBeUndefined();
    }
    expect(partial.find(c => c.x === 2 && c.y === 2)?.opacity).toBe(1);
    expect(buildInkCells({ ...world, phase: 'exploration' })).toEqual([]);
  });

  it('uses stable nonzero tile seeds in both destruction and rebirth', () => {
    const before = buildInkCells(world);
    const after = buildInkCells({ ...world, phase: 'rebirth', rebirth: {
      startedAt: 100, endsAt: 200, revealedCells: 0, totalCells: 25
    }});
    for (const cell of before) {
      expect(cell.seed).toBeGreaterThan(0);
      expect(after.find(c => c.x === cell.x && c.y === cell.y)?.seed).toBe(cell.seed);
    }
  });
});

describe('map fit', () => {
  it('fits a 20x15 map even into a smaller non-square canvas', () => {
    const layout = fitMapToCanvas(320, 240, 20, 15, 8);
    expect(layout.tileSize).toBeCloseTo(224 / 15);
    expect(layout.offset.x).toBeGreaterThanOrEqual(8);
    expect(layout.offset.y).toBeCloseTo(8);
    expect(layout.offset.x + layout.tileSize * 20).toBeLessThanOrEqual(312);
  });
});

it('decorrelates adjacent stroke coordinates instead of producing parallel stripes', () => {
  const samples = Array.from({ length: 10 }, (_, i) => inkSeed('1234:0:' + i) / 2147483648);
  expect(Math.max(...samples) - Math.min(...samples)).toBeGreaterThan(0.65);
});
