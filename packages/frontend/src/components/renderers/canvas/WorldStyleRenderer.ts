import type { RoughCanvas } from 'roughjs/bin/canvas';
import { makeRoughOptions, type RoughSettingsInput } from '../../../services/roughSettings';

const PAPER = '#e9e0cc';
const INK = '#75664f';
const PADDING = 8;

export function paintWorldPaper(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  ctx.save();
  try {
    ctx.fillStyle = PAPER;
    ctx.fillRect(-PADDING, -PADDING, width + PADDING * 2, height + PADDING * 2);
  } finally {
    ctx.restore();
  }
}

export function drawWorldFrame(rc: RoughCanvas, width: number, height: number, settings?: RoughSettingsInput): void {
  const options = makeRoughOptions(settings)('world-frame', {
    stroke: INK,
    strokeWidth: 1.5,
    roughness: 1.1,
    bowing: 0.8,
  });
  rc.rectangle(-PADDING / 2, -PADDING / 2, width + PADDING, height + PADDING, options);
}
