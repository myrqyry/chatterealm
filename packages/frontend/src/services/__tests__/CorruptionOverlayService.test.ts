import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CorruptionOverlayService } from '../CorruptionOverlayService';
import { Biome, BiomeType } from '@chatterealm/shared';
import { RoughCanvas } from 'roughjs/bin/canvas';

vi.mock('poisson-disk-sampling', () => ({
  default: vi.fn(() => ({
    fill: vi.fn().mockReturnValue([[5, 5]]),
  })),
}));

const mockRoughCanvas = {
  circle: vi.fn(),
};

describe('CorruptionOverlayService', () => {
  let service: CorruptionOverlayService;
  const mockBiome: Biome = {
    id: 'biome-1',
    type: BiomeType.GRASSLAND,
    cells: [{x: 5, y: 5}],
    bounds: { minX: 0, minY: 0, maxX: 10, maxY: 10 },
  };

  beforeEach(() => {
    service = new CorruptionOverlayService();
    vi.clearAllMocks();
  });

  it('should not apply effects for low corruption levels', () => {
    service.applyCorruptionEffects(mockBiome, 0.05, mockRoughCanvas as any, 0);
    expect(mockRoughCanvas.circle).not.toHaveBeenCalled();
  });

  it('should apply corruption growths for high corruption levels', () => {
    service.applyCorruptionEffects(mockBiome, 0.8, mockRoughCanvas as any, 0);
    expect(mockRoughCanvas.circle).toHaveBeenCalled();
    const call = mockRoughCanvas.circle.mock.calls[0];
    const options = call[3];
    expect(options.fill).toContain('rgba(148, 0, 211');
  });

  it('keeps corruption growth options deterministic across renders', () => {
    const random = vi.spyOn(Math, 'random');
    mockRoughCanvas.circle.mockClear();
    service.applyCorruptionEffects(mockBiome, 0.8, mockRoughCanvas as any, 0);
    const first = JSON.stringify(mockRoughCanvas.circle.mock.calls);
    mockRoughCanvas.circle.mockClear();
    service.applyCorruptionEffects(mockBiome, 0.8, mockRoughCanvas as any, 0);
    expect(JSON.stringify(mockRoughCanvas.circle.mock.calls)).toBe(first);
    expect(random).not.toHaveBeenCalled();
    expect(mockRoughCanvas.circle.mock.calls[0][3].seed).toBeGreaterThan(0);
    random.mockRestore();
  });
});