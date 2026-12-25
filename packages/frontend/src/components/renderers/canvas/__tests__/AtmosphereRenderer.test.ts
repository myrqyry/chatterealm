import { describe, expect, it, vi } from 'vitest';
import { BiomeType } from '@chatterealm/shared';
import { deriveWeatherKind, drawWeatherOverlay } from '../AtmosphereRenderer';

function createMockCtx() {
  const ops: string[] = [];
  const ctx = {
    save: vi.fn(() => ops.push('save')),
    restore: vi.fn(() => ops.push('restore')),
    beginPath: vi.fn(() => ops.push('beginPath')),
    moveTo: vi.fn((x: number, y: number) => ops.push(`moveTo:${x.toFixed(1)},${y.toFixed(1)}`)),
    lineTo: vi.fn((x: number, y: number) => ops.push(`lineTo:${x.toFixed(1)},${y.toFixed(1)}`)),
    arc: vi.fn((x: number, y: number, r: number) => ops.push(`arc:${x.toFixed(1)},${y.toFixed(1)},${r.toFixed(1)}`)),
    stroke: vi.fn(() => ops.push('stroke')),
    fill: vi.fn(() => ops.push('fill')),
    fillRect: vi.fn((x: number, y: number, w: number, h: number) => ops.push(`fillRect:${x},${y},${w},${h}`)),
    strokeStyle: '',
    fillStyle: '',
    lineWidth: 1,
    globalCompositeOperation: 'source-over',
  } as unknown as CanvasRenderingContext2D;
  return { ctx, ops };
}

describe('AtmosphereRenderer weather & time-of-day overlay (E-76)', () => {
  it('derives weather kind cleanly from regionTheme and biome fallback', () => {
    expect(deriveWeatherKind('frostfall')).toBe('snow');
    expect(deriveWeatherKind('dunes')).toBe('sandstorm');
    expect(deriveWeatherKind('marsh')).toBe('rain');
    expect(deriveWeatherKind('ruins')).toBe('ash');
    expect(deriveWeatherKind('blight')).toBe('spores');
    expect(deriveWeatherKind('valley')).toBe('clear');

    const snowGrid = Array.from({ length: 4 }, () =>
      Array.from({ length: 4 }, () => ({ type: BiomeType.SNOW }))
    );
    expect(deriveWeatherKind(undefined, snowGrid)).toBe('snow');
  });

  it('batches rain and snow draws within a tight beginPath/stroke budget', () => {
    const rain = createMockCtx();
    drawWeatherOverlay(rain.ctx, 800, 600, 1234, 'rain', 'day', false);
    expect(rain.ctx.beginPath).toHaveBeenCalledTimes(1);
    expect(rain.ctx.stroke).toHaveBeenCalledTimes(1);

    const snow = createMockCtx();
    drawWeatherOverlay(snow.ctx, 800, 600, 1234, 'snow', 'night', false);
    expect(snow.ctx.beginPath).toHaveBeenCalledTimes(1);
    expect(snow.ctx.fill).toHaveBeenCalledTimes(1);
    expect(snow.ctx.fillRect).toHaveBeenCalledTimes(1);
  });

  it('is deterministic across identical time values', () => {
    const a = createMockCtx();
    const b = createMockCtx();
    drawWeatherOverlay(a.ctx, 640, 480, 5000, 'sandstorm', 'dusk', false);
    drawWeatherOverlay(b.ctx, 640, 480, 5000, 'sandstorm', 'dusk', false);
    expect(a.ops).toEqual(b.ops);
  });

  it('renders a single static wash with zero particles under reducedMotion', () => {
    const { ctx } = createMockCtx();
    drawWeatherOverlay(ctx, 800, 600, 2000, 'rain', 'night', true);
    expect(ctx.beginPath).not.toHaveBeenCalled();
    expect(ctx.stroke).not.toHaveBeenCalled();
    expect(ctx.fillRect).toHaveBeenCalledTimes(2); // night tint + static weather wash
  });

  it('produces visible particle displacement when time advances by 0.5 seconds', () => {
    const t0 = createMockCtx();
    const t1 = createMockCtx();
    drawWeatherOverlay(t0.ctx, 800, 600, 1.0, 'rain', 'day', false);
    drawWeatherOverlay(t1.ctx, 800, 600, 1.5, 'rain', 'day', false);
    expect(t0.ops).not.toEqual(t1.ops);
  });
});
