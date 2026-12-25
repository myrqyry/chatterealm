import rough from 'roughjs';
import type { RoughCanvas } from 'roughjs/bin/canvas';
import { makeRoughOptions, roughSettingsKey, type RoughSettingsInput } from '../../../services/roughSettings';

const MAX_LAYER_PIXELS = 4_194_304; // One extra layer, at most 16 MiB of RGBA per canvas.
const layers = new WeakMap<CanvasRenderingContext2D, {key: string; canvas: HTMLCanvasElement}>();

function drawGrid(
  rc: RoughCanvas, tilesX: number, tilesY: number, tile: number,
  stroke: string, settings?: RoughSettingsInput,
) {
  const opts = makeRoughOptions(settings);
  for (let x = 0; x <= tilesX; x++) {
    rc.line(x * tile, 0, x * tile, tilesY * tile, opts('grid:x:' + x, {stroke, strokeWidth: 2}));
  }
  for (let y = 0; y <= tilesY; y++) {
    rc.line(0, y * tile, tilesX * tile, y * tile, opts('grid:y:' + y, {stroke, strokeWidth: 2}));
  }
}

export function drawAnimatedGridLines(
  ctx: CanvasRenderingContext2D, rc: RoughCanvas,
  tilesX: number, tilesY: number, tile: number, time: number, settings?: RoughSettingsInput,
) {
  const opacity = 0.1 + (0.6 + Math.sin(time * 0.015) * 0.2) * 0.15;
  const {width, height} = ctx.canvas;
  const transform = ctx.getTransform();
  if (width > 0 && height > 0 && width * height <= MAX_LAYER_PIXELS) {
    const key = [
      width, height, tilesX, tilesY, tile,
      transform.a, transform.b, transform.c, transform.d, transform.e, transform.f,
      roughSettingsKey(settings),
    ].join('|');
    let layer = layers.get(ctx);
    if (layer?.key !== key) {
      // Keep one backing store per target across settings and viewport changes.
      const canvas = layer?.canvas ?? ctx.canvas.ownerDocument.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const gridCtx = canvas.getContext('2d');
      if (gridCtx) {
        gridCtx.setTransform(transform);
        drawGrid(rough.canvas(canvas), tilesX, tilesY, tile, '#75664f', settings);
        layer = {key, canvas};
        layers.set(ctx, layer);
      } else {
        layer = undefined;
      }
    }
    if (layer) {
      ctx.save();
      try {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha *= opacity;
        ctx.drawImage(layer.canvas, 0, 0);
      } finally {
        ctx.restore();
      }
      return;
    }
  }
  layers.delete(ctx);
  drawGrid(rc, tilesX, tilesY, tile, `rgba(117,102,79,${opacity})`, settings);
}
