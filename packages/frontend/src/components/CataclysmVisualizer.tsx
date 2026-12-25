import { useLayoutEffect, useRef, useState } from 'react';
import rough from 'roughjs';
import type { GameWorld } from '@chatterealm/shared';
import { buildInkCells, inkSeed, type InkCell } from '../services/cataclysmInk';
import type { CanvasSetup } from './GameCanvas/hooks/useCanvasSetup';
import { RebirthTimeline, drawingProgress } from '../services/rebirthDrawing';
import { buildCellDrafts, paintCellDraft } from '../services/rebirthDraft';

const TILE = 96;
const cellKey = (cell: InkCell) => cell.x + ',' + cell.y;

// Rasterize each deterministic scribble only when its density changes. The
// animation loop composites these small textures, never runs RoughJS per frame.
function makeInkTexture(seed: number, level: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = TILE;
  const ctx = canvas.getContext('2d')!;
  const rc = rough.canvas(canvas);
  ctx.fillStyle = '#e6d9bd';
  ctx.fillRect(0, 0, TILE, TILE);
  const density = level / 4;
  const tones = ['#574338', '#2b2825', '#766052', '#3b3430'];
  const random = (i: number, n: number) => inkSeed(seed + ':' + i + ':' + n) / 2147483648;
  for (let i = 0; i < 5 + level * 5; i++) {
    const x = random(i, 0) * TILE;
    const y = random(i, 1) * TILE;
    const points = Array.from({ length: 5 }, (_, n) => [
      x + (random(i, n * 2 + 2) - 0.5) * TILE * 1.7,
      y + (random(i, n * 2 + 3) - 0.5) * TILE * 1.7
    ] as [number, number]);
    rc.curve(points, {
      seed: inkSeed(seed + ':stroke:' + i), stroke: tones[i % tones.length],
      strokeWidth: 0.9 + density * 1.5, roughness: 1.5 + density * 3,
      bowing: 1 + density * 2, disableMultiStroke: true
    });
  }
  return canvas;
}

interface Props {
  gameWorld: GameWorld;
  setup: CanvasSetup;
}

export function CataclysmVisualizer({ gameWorld, setup }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const timeline = useRef(new RebirthTimeline());
  const textures = useRef(new Map<string, HTMLCanvasElement>());

  const [inkContextLost, setInkContextLost] = useState(false);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const lost = () => setInkContextLost(true);
    const restored = () => setInkContextLost(false);
    canvas.addEventListener('contextlost', lost);
    canvas.addEventListener('contextrestored', restored);
    return () => {
      canvas.removeEventListener('contextlost', lost);
      canvas.removeEventListener('contextrestored', restored);
    };
  }, []);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const main = setup.canvas;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !main || !ctx || !setup.isReady || inkContextLost || ctx.isContextLost?.()) return;
    canvas.width = main.width;
    canvas.height = main.height;
    canvas.style.left = main.offsetLeft + main.clientLeft + 'px';
    canvas.style.top = main.offsetTop + main.clientTop + 'px';
    canvas.style.width = main.clientWidth + 'px';
    canvas.style.height = main.clientHeight + 'px';
    const cells = buildInkCells(gameWorld);
    const covered = new Set(cells.map(cellKey));
    const started = performance.now();
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const released = timeline.current.update(gameWorld,started,reduceMotion);
    const drafts=buildCellDrafts(gameWorld,released,covered);

    const texture = (cell: InkCell) => {
      const level = Math.max(1, Math.ceil(cell.chaos * 4));
      const key = cell.seed + ':' + level;
      let image = textures.current.get(key);
      if (!image) {
        image = makeInkTexture(cell.seed, level);
        textures.current.set(key, image);
      }
      return image;
    };
    // Keep only textures currently visible or fading, bounding cache size.
    const retained = new Set([...cells, ...released].map(cell =>
      cell.seed + ':' + Math.max(1, Math.ceil(cell.chaos * 4))
    ));
    for (const key of textures.current.keys()) if (!retained.has(key)) textures.current.delete(key);
    [...cells, ...released].forEach(texture);

    let frame = 0;
    const paint = (now: number) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(setup.scaleX, 0, 0, setup.scaleY,
        setup.offset.x * setup.scaleX, setup.offset.y * setup.scaleY);
      const draw = (cell: InkCell, alpha: number) => {
        ctx.globalAlpha = alpha;
        ctx.drawImage(texture(cell), cell.x * setup.tileSizePx, cell.y * setup.tileSizePx,
          setup.tileSizePx, setup.tileSizePx);
      };
      cells.forEach(cell => draw(cell, cell.opacity));
      const pending=timeline.current.pending(now);
      for(const cell of pending){
        if(covered.has(cellKey(cell)))continue;
        const progress=drawingProgress(cell.startedAt,now);
        const draft=drafts.get(cellKey(cell));
        ctx.globalAlpha=1;
        if(progress.ink<1&&draft)paintCellDraft(ctx,draft,cell,setup.tileSizePx,progress);
        if(progress.ink>0)draw(cell,progress.ink);
      }
      if (gameWorld.phase === 'cataclysm' && gameWorld.cataclysmCircle?.isActive && gameWorld.cataclysmCircle.radius > 0) {
        const cx = (gameWorld.cataclysmCircle.center.x + 0.5) * setup.tileSizePx;
        const cy = (gameWorld.cataclysmCircle.center.y + 0.5) * setup.tileSizePx;
        const r = gameWorld.cataclysmCircle.radius * setup.tileSizePx;
        ctx.save();
        ctx.globalAlpha = 0.85;
        ctx.strokeStyle = '#7a261f';
        ctx.lineWidth = Math.max(1.5, setup.tileSizePx * 0.06);
        ctx.setLineDash([Math.max(4, setup.tileSizePx * 0.2), Math.max(3, setup.tileSizePx * 0.12)]);
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      if(pending.length)frame=requestAnimationFrame(paint);
    };
    paint(started);
    return () => cancelAnimationFrame(frame);
  }, [gameWorld, setup, inkContextLost]);

  return <canvas ref={canvasRef} aria-hidden="true" data-testid="cataclysm-ink"
    style={{ position: 'absolute', pointerEvents: 'none', zIndex: 10 }} />;
}
