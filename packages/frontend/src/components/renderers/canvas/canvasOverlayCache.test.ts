import { afterEach, describe, expect, it, vi } from 'vitest';
import rough from 'roughjs';
import type { RoughCanvas } from 'roughjs/bin/canvas';
import { drawAnimatedGridLines } from './GridRenderer';
import { drawAtmosphere } from './AtmosphereRenderer';

function gridFixture() {
  const canvas = document.createElement('canvas');
  canvas.width = 200;
  canvas.height = 150;
  const layerTransform = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () => ({setTransform: layerTransform}) as unknown as CanvasRenderingContext2D,
  );
  const generateLine = vi.fn();
  vi.spyOn(rough, 'canvas').mockReturnValue({line: generateLine} as unknown as RoughCanvas);
  const matrix = {a: 1, b: 0, c: 0, d: 1, e: 0, f: 0};
  const target = {
    canvas, getTransform: () => matrix, globalAlpha: 1,
    save: vi.fn(), setTransform: vi.fn(), drawImage: vi.fn(),
    restore: () => { target.globalAlpha = 1; },
  };
  const composite = vi.spyOn(target, 'drawImage');
  const directLine = vi.fn();
  const direct = {line: directLine} as unknown as RoughCanvas;
  const frame = (time: number, tile = 20, seed = 1) =>
    drawAnimatedGridLines(target as unknown as CanvasRenderingContext2D, direct, 3, 2, tile, time, {seed});
  return {canvas, matrix, generateLine, composite, directLine, layerTransform, frame, target};
}

afterEach(() => vi.restoreAllMocks());

describe('canvas overlay caching', () => {
  it('reuses grid geometry and backing pixels while keeping the pulse', () => {
    const {frame, generateLine, composite, directLine, target} = gridFixture();
    const alphas: number[] = [];
    composite.mockImplementation(() => { alphas.push(target.globalAlpha); });
    frame(0);
    frame(105);
    expect(generateLine).toHaveBeenCalledTimes(7);
    expect(composite).toHaveBeenCalledTimes(2);
    expect(composite.mock.calls[0][0]).toBe(composite.mock.calls[1][0]);
    expect(alphas[0]).toBeCloseTo(0.19);
    expect(alphas[1]).toBeCloseTo(0.22);
    expect(target.globalAlpha).toBe(1);
    expect(directLine).not.toHaveBeenCalled();
  });

  it('rebuilds grid on resize, viewport, tile size and rough setting changes', () => {
    const {frame, canvas, matrix, generateLine, layerTransform} = gridFixture();
    frame(0);
    canvas.width = 230;
    frame(1);
    matrix.e = 5;
    frame(2);
    frame(3, 22);
    frame(4, 22, 2);
    frame(5, 22, 2);
    expect(generateLine).toHaveBeenCalledTimes(35);
    expect(layerTransform).toHaveBeenCalledTimes(5);
  });

  it('uses direct drawing instead of allocating an oversized layer', () => {
    const {canvas, frame, generateLine, composite, directLine} = gridFixture();
    canvas.width = 4096;
    canvas.height = 4096;
    frame(0);
    expect(generateLine).not.toHaveBeenCalled();
    expect(composite).not.toHaveBeenCalled();
    expect(directLine).toHaveBeenCalledTimes(7);
  });

  it('retains cloud motion and shaft pulse while allocating only on resize', () => {
    const createGradient = () => ({addColorStop: vi.fn()});
    const ctx = {
      createRadialGradient: vi.fn(createGradient), createLinearGradient: vi.fn(createGradient),
      save: vi.fn(), restore: vi.fn(), translate: vi.fn(), beginPath: vi.fn(),
      ellipse: vi.fn(), fill: vi.fn(), fillRect: vi.fn(), globalAlpha: 1,
    };
    const target = ctx as unknown as CanvasRenderingContext2D;
    drawAtmosphere(target, 200, 150, 0);
    const firstPulse = ctx.globalAlpha;
    drawAtmosphere(target, 200, 150, 100);
    expect(ctx.globalAlpha).not.toBe(firstPulse);
    expect(ctx.translate.mock.calls[0]).not.toEqual(ctx.translate.mock.calls[10]);
    expect(ctx.createRadialGradient).toHaveBeenCalledTimes(3);
    expect(ctx.createLinearGradient).toHaveBeenCalledTimes(1);
    expect(ctx.ellipse).toHaveBeenCalledTimes(6);
    expect(ctx.fillRect).toHaveBeenCalledTimes(4);
    drawAtmosphere(target, 220, 150, 100);
    expect(ctx.createRadialGradient).toHaveBeenCalledTimes(6);
    expect(ctx.createLinearGradient).toHaveBeenCalledTimes(2);
    expect(ctx.save).toHaveBeenCalledTimes(6);
    expect(ctx.restore).toHaveBeenCalledTimes(6);
  });
});
