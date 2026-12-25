import { BiomeType } from '@chatterealm/shared';
import * as crypto from 'crypto';
import {
  REGION_HAZARD_BIOMES,
  REGION_THEME_IDS,
  buildingCells,
  generateRegion,
  generateThemedRegion,
  positionKey,
  selectNewRegion,
} from '../regionPlan';

const GOLDEN_V1_SHA256 = '3b1216dca5b4e9708f0f09ba9664703e848d10fa8722b6506da98e572c83b4d3';

function isWalkableConnected(plan: ReturnType<typeof generateThemedRegion>): boolean {
  const height = plan.grid.length;
  const width = plan.grid[0]?.length ?? 0;
  const blocked = new Set(buildingCells(plan.buildings).filter((_, idx) => {
    const b = plan.buildings.find(b =>
      _.x >= b.position.x && _.x < b.position.x + b.size.width &&
      _.y >= b.position.y && _.y < b.position.y + b.size.height
    );
    return b ? !b.isPassable : true;
  }).map(positionKey));

  const open: Array<{ x: number; y: number }> = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (plan.grid[y][x].type !== BiomeType.MOUNTAIN && !blocked.has(positionKey({ x, y }))) {
        open.push({ x, y });
      }
    }
  }
  if (open.length === 0) return false;

  const seen = new Set<string>([positionKey(open[0])]);
  const queue = [open[0]];
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    for (const [dx, dy] of dirs) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const k = positionKey({ x: nx, y: ny });
      if (seen.has(k) || plan.grid[ny][nx].type === BiomeType.MOUNTAIN || blocked.has(k)) continue;
      seen.add(k);
      queue.push({ x: nx, y: ny });
    }
  }
  return seen.size === open.length;
}

describe('Multi-biome cluster templates & theme rotation (E-41)', () => {
  it('keeps generateRegion() v1 golden SHA-256 unchanged', () => {
    const plans = [];
    for (const [width, height] of [[1, 1], [2, 6], [8, 5], [20, 15], [25, 19]]) {
      for (const seed of [0, 1, 5, 10, 100, 0xffff_ffff]) {
        const reserved = [{ x: 0, y: 0 }, { x: width >> 1, y: height >> 1 }, { x: width - 1, y: height - 1 }];
        const current = generateRegion(width, height, seed, reserved);
        plans.push(current, selectNewRegion(current.grid, seed, reserved));
      }
    }
    const digest = crypto.createHash('sha256').update(JSON.stringify(plans)).digest('hex');
    expect(digest).toBe(GOLDEN_V1_SHA256);
  });

  it('satisfies biome diversity, hazard cap, safe center ring, and connectivity across all 6 themes', () => {
    const seeds = [101, 202, 303];
    for (const theme of REGION_THEME_IDS) {
      for (const seed of seeds) {
        const plan = generateThemedRegion(20, 15, seed, [], theme);
        expect(plan.theme).toBe(theme);

        const cells = plan.grid.flat();
        const biomes = new Set(cells.map((c) => c.type));
        expect(biomes.size).toBeGreaterThanOrEqual(4);

        const hazards = cells.filter((c) => REGION_HAZARD_BIOMES.has(c.type));
        expect(hazards.length / cells.length).toBeLessThanOrEqual(0.15);

        const center = { x: Math.floor(20 / 2), y: Math.floor(15 / 2) };
        for (const h of hazards) {
          expect(Math.hypot(h.position.x - center.x, h.position.y - center.y)).toBeGreaterThan(3);
        }

        expect(isWalkableConnected(plan)).toBe(true);
      }
    }
  });

  it('rotates themes on consecutive rebirths when planVersion === 2', () => {
    const initial = generateThemedRegion(20, 15, 500, [], 'valley');
    const second = selectNewRegion(initial.grid, initial.seed, [], {
      planVersion: 2,
      previousTheme: initial.theme,
    });
    expect(second.theme).toBeDefined();
    expect(second.theme).not.toBe(initial.theme);
  });
});
