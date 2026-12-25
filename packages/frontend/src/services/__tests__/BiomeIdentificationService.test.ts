import { describe, expect, it } from 'vitest';
import { BiomeType } from '@chatterealm/shared';
import { BiomeIdentificationService } from '../BiomeIdentificationService';

describe('biome grouping on a new terrain snapshot', () => {
  const service = new BiomeIdentificationService();
  const plain = BiomeType.PLAIN;
  const water = BiomeType.WATER;
  it('preserves row-major region seeds, four-way adjacency and BFS draw order', () => {
    const grid = [
      [plain, plain, water, plain],
      [plain, plain, water, plain],
      [water, plain, plain, water],
    ].map(row => row.map(type => ({ type })));
    const regions = service.identifyBiomeRegions(grid);
    expect(regions.map(({ type, cells, bounds }) => ({
      type, cells: cells.map(({x, y}) => [x, y]), bounds,
    }))).toEqual([
      { type: plain, cells: [[0,0], [1,0], [0,1], [1,1], [1,2], [2,2]], bounds: { minX: 0, minY: 0, maxX: 2, maxY: 2 } },
      { type: water, cells: [[2,0], [2,1]], bounds: { minX: 2, minY: 0, maxX: 2, maxY: 1 } },
      { type: plain, cells: [[3,0], [3,1]], bounds: { minX: 3, minY: 0, maxX: 3, maxY: 1 } },
      { type: water, cells: [[0,2]], bounds: { minX: 0, minY: 2, maxX: 0, maxY: 2 } },
      { type: water, cells: [[3,2]], bounds: { minX: 3, minY: 2, maxX: 3, maxY: 2 } },
    ]);
    expect(service.identifyBiomeRegions(grid)).toEqual(regions);
    expect(grid[0].map(cell => cell.type)).toEqual([plain, plain, water, plain]);
  });
  it('ignores an empty snapshot or a grid with no columns', () => {
    expect(service.identifyBiomeRegions([])).toEqual([]);
    expect(service.identifyBiomeRegions([[], []])).toEqual([]);
  });
});
