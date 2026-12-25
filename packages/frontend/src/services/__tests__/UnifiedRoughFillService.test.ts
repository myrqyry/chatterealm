import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UnifiedRoughFillService } from '../UnifiedRoughFillService';
import { Biome, BiomeType } from '@chatterealm/shared';
import { RoughCanvas } from 'roughjs/bin/canvas';

// Mocking BoundaryTracer dependency
vi.mock('../../utils/boundaryTracing', () => ({
  BoundaryTracer: vi.fn(() => ({
    march: vi.fn().mockReturnValue([
      [10, 10], [100, 10], [100, 100], [10, 100]
    ]),
  })),
}));

// Mocking RoughCanvas
const mockRoughCanvas = {
  polygon: vi.fn(),
};

describe('UnifiedRoughFillService', () => {
  let service: UnifiedRoughFillService;
  const mockBiome: Biome = {
    id: 'biome-1',
    type: BiomeType.GRASSLAND,
    cells: [{x: 0, y: 0}],
    bounds: { minX: 0, minY: 0, maxX: 10, maxY: 10 },
  };

  beforeEach(() => {
    service = new UnifiedRoughFillService(mockRoughCanvas as unknown as RoughCanvas);
    vi.clearAllMocks();
  });

  it('should call boundary tracer and draw a polygon', () => {
    service.applyUnifiedBiomeFill(mockBiome, 16, 0);
    expect(mockRoughCanvas.polygon).toHaveBeenCalledOnce();
  });

  it('keeps static region ink stable across animation frames', () => {
    service.applyUnifiedBiomeFill(mockBiome, 32, 0);
    service.applyUnifiedBiomeFill(mockBiome, 32, 150);
    const first = mockRoughCanvas.polygon.mock.calls[0][1];
    const second = mockRoughCanvas.polygon.mock.calls[1][1];
    expect(first.seed).toBeGreaterThan(0);
    expect(second).toEqual(first);
  });

  it('should apply animation properties to the render config', () => {
    const animatedBiome: Biome = { ...mockBiome, type: BiomeType.TOXIC_ZONE };
    service.applyUnifiedBiomeFill(animatedBiome, 16, 100);

    const call = mockRoughCanvas.polygon.mock.calls[0];
    const options = call[1];

    expect(options.roughness).not.toBe(3);
    expect(options.bowing).not.toBe(2.5);
    expect(options.fill).not.toBe('#7FFF00');
  });

  it('reuses generated drawables for unchanged static biomes and applies changed settings', () => {
    const drawable = { shape: 'polygon', sets: [], options: {} };
    const generated = vi.fn(() => drawable);
    const draw = vi.fn();
    const cachedCanvas = {
      polygon: vi.fn(),
      generator: { polygon: generated },
      draw,
    };
    const cachedService = new UnifiedRoughFillService(cachedCanvas as unknown as RoughCanvas);

    cachedService.applyUnifiedBiomeFill(mockBiome, 32, 0);
    cachedService.applyUnifiedBiomeFill(mockBiome, 32, 150);
    expect(generated).toHaveBeenCalledTimes(1);
    expect(draw).toHaveBeenCalledTimes(2);

    cachedService.applyUnifiedBiomeFill(mockBiome, 32, 200, { roughness: 2.5 });
    expect(generated).toHaveBeenCalledTimes(2);
    expect(generated.mock.calls[1][1].roughness).toBe(2.5);
  });
});