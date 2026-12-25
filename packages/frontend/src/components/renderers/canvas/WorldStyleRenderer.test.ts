import { describe, expect, it, vi } from 'vitest';
import type { RoughCanvas } from 'roughjs/bin/canvas';
import { drawWorldFrame, paintWorldPaper } from './WorldStyleRenderer';

describe('world style renderer', () => {
  it('paints a warm paper backdrop around the authoritative terrain', () => {
    const ctx = {
      save: vi.fn(),
      restore: vi.fn(),
      fillRect: vi.fn(),
      fillStyle: '',
    } as unknown as CanvasRenderingContext2D;
    paintWorldPaper(ctx, 200, 150);
    expect(ctx.fillStyle).toBe('#e9e0cc');
    expect(ctx.fillRect).toHaveBeenCalledWith(-8, -8, 216, 166);
    expect(ctx.save).toHaveBeenCalledOnce();
    expect(ctx.restore).toHaveBeenCalledOnce();
  });

  it('draws a restrained ink frame using the active rough settings', () => {
    const rectangle = vi.fn();
    drawWorldFrame({ rectangle } as unknown as RoughCanvas, 200, 150, { seed: 1 });
    expect(rectangle).toHaveBeenCalledOnce();
    const [x, y, width, height, options] = rectangle.mock.calls[0];
    expect([x, y, width, height]).toEqual([-4, -4, 208, 158]);
    expect(options).toMatchObject({ stroke: '#75664f', strokeWidth: 1.5 });
  });
});
