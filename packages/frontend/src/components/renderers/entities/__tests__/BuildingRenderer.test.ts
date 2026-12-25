import { describe, expect, it, vi } from 'vitest';
import { BiomeType, Buff, BuildingType, PlayerClass, type Building, type Player } from '@chatterealm/shared';
import type { RoughCanvas } from 'roughjs/bin/canvas';
import { drawAnimatedBuilding, drawLandmarkOverlay } from '../BuildingRenderer';

function createMockCtx() {
  return {
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillText: vi.fn(),
    drawImage: vi.fn(),
  } as unknown as CanvasRenderingContext2D;
}

const makeBuilding = (overrides: Partial<Building> = {}): Building => ({
  id: 'b-1',
  type: BuildingType.HOUSE,
  emoji: '🏠',
  position: { x: 2, y: 3 },
  name: 'Test House',
  description: 'Fixture',
  size: { width: 1, height: 1 },
  isAccessible: true,
  spawnChance: 1,
  terrainPreference: [BiomeType.PLAIN],
  ...overrides,
});

const makeSearcher = (buildingId: string, found: number, total: number): Player => ({
  id: 'p-1',
  displayName: 'Scout',
  avatar: '🧸',
  position: { x: 1, y: 3 },
  class: PlayerClass.MOCHI,
  health: 100,
  mana: 100,
  stamina: 100,
  hunger: 100,
  thirst: 100,
  stats: { hp: 100, maxHp: 100, attack: 10, defense: 10, speed: 10 },
  level: 1,
  experience: 0,
  inventory: [],
  equipment: {},
  achievements: [],
  titles: [],
  isAlive: true,
  lastMoveTime: 0,
  spawnTime: 0,
  connected: true,
  lastActive: 0,
  buildingSearch: {
    buildingId,
    buildingName: 'Test House',
    status: 'searching',
    found,
    total,
    message: 'Searching',
  },
});

describe('BuildingRenderer diegetic landmark overlay (E-12)', () => {
  it('draws depleted buildings at 0.58 alpha with a subtle corner dash mark', () => {
    const ctx = createMockCtx();
    const rc = { rectangle: vi.fn(), polygon: vi.fn(), line: vi.fn() } as unknown as RoughCanvas;
    const building = makeBuilding({ suppliesRemaining: 0 });
    let capturedAlpha = 1;
    (rc.rectangle as ReturnType<typeof vi.fn>).mockImplementation(() => {
      capturedAlpha = ctx.globalAlpha;
    });

    drawAnimatedBuilding(rc, 2, 3, 32, building, 0, 1, ctx);
    expect(capturedAlpha).toBeCloseTo(0.58, 2);
    expect(ctx.save).toHaveBeenCalled();
    expect(ctx.restore).toHaveBeenCalled();

    const overlayCtx = createMockCtx();
    drawLandmarkOverlay(overlayCtx, building, 32);
    expect(overlayCtx.moveTo).toHaveBeenCalledTimes(1);
    expect(overlayCtx.lineTo).toHaveBeenCalledTimes(1);
  });

  it('draws 2 filled amber pips and 1 hollow pip for 2/3 supplies, hiding pips below 18px', () => {
    const ctx = createMockCtx();
    const building = makeBuilding({ suppliesRemaining: 2, maxSupplies: 3 });

    drawLandmarkOverlay(ctx, building, 32);
    expect(ctx.arc).toHaveBeenCalledTimes(3);
    expect(ctx.fill).toHaveBeenCalledTimes(2);
    expect(ctx.stroke).toHaveBeenCalledTimes(3);

    const tinyCtx = createMockCtx();
    drawLandmarkOverlay(tinyCtx, building, 16);
    expect(tinyCtx.arc).not.toHaveBeenCalled();
    expect(tinyCtx.fillText).not.toHaveBeenCalled();
  });

  it('draws a top-right buff sigil only when supplies remain and providesBuff is set', () => {
    const ctx = createMockCtx();
    const building = makeBuilding({ suppliesRemaining: 2, providesBuff: Buff.HealthRegen });

    drawLandmarkOverlay(ctx, building, 32);
    expect(ctx.fillText).toHaveBeenCalledWith('+', expect.any(Number), expect.any(Number));

    const depletedCtx = createMockCtx();
    drawLandmarkOverlay(depletedCtx, makeBuilding({ suppliesRemaining: 0, providesBuff: Buff.HealthRegen }), 32);
    expect(depletedCtx.fillText).not.toHaveBeenCalled();
  });

  it('draws a radial search progress arc when a player is actively searching this landmark', () => {
    const ctx = createMockCtx();
    const building = makeBuilding({ id: 'search-target', suppliesRemaining: 2 });
    const searcher = makeSearcher('search-target', 1, 3);

    drawLandmarkOverlay(ctx, building, 32, searcher);
    // 3 pips + 2 arc calls (track + active progress arc)
    expect(ctx.arc).toHaveBeenCalledTimes(5);
    expect((ctx.arc as ReturnType<typeof vi.fn>).mock.calls[4][4]).toBeCloseTo(-Math.PI / 2 + (Math.PI * 2) / 3, 5);
  });
});
