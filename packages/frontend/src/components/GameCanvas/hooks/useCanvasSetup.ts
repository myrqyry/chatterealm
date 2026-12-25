import { useLayoutEffect, useState } from 'react';
import type { RefObject } from 'react';
import { fitMapToCanvas } from '../../../services/cataclysmInk';

export interface CanvasSetup {
  canvas: HTMLCanvasElement | null;
  ctx: CanvasRenderingContext2D | null;
  tileSizePx: number;
  offset: { x: number; y: number };
  scaleX: number;
  scaleY: number;
  isReady: boolean;
  isContextLost: boolean;
}

const EMPTY: CanvasSetup = {
  canvas: null, ctx: null, tileSizePx: 0, offset: { x: 0, y: 0 },
  scaleX: 1, scaleY: 1, isReady: false, isContextLost: false
};

// Enforce the limit on the allocated backing pixels, not just on the CSS
// viewport before DPR. One scale preserves the map aspect at either limit.
export function backingCanvasSize(width: number, height: number, dpr: number, renderScale: number) {
  const pixelRatio = Number.isFinite(dpr) ? Math.max(1, dpr) : 1;
  const preference = Number.isFinite(renderScale) && renderScale > 0 ? renderScale : 1;
  const scale = Math.min(pixelRatio * preference, 4096 / width, 2160 / height);
  return {
    width: Math.max(1, Math.floor(width * scale)),
    height: Math.max(1, Math.floor(height * scale)),
  };
}

export const useCanvasSetup = (
  canvasRef: RefObject<HTMLCanvasElement>,
  containerSize: { width: number; height: number },
  grid: ReadonlyArray<ReadonlyArray<unknown>> | null | undefined,
  innerPadding = 8,
  renderScale = 1
): CanvasSetup => {
  const [setup, setSetup] = useState<CanvasSetup>(EMPTY);
  const rows = grid?.length ?? 0;
  const columns = grid?.[0]?.length ?? 0;
  const { width, height } = containerSize;

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !width || !height || !rows || !columns) {
      setSetup(EMPTY);
      return;
    }
    let lost = false;
    const onLost = () => {
      lost = true;
      setSetup(previous => ({ ...previous, isReady: false, isContextLost: true }));
    };
    const configure = () => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      if (ctx.isContextLost?.()) {
        onLost();
        return;
      }
      lost = false;
      canvas.style.width = width + 'px';
      canvas.style.height = height + 'px';
      // CSS content size includes layout constraints and excludes the border.
      const cssWidth = canvas.clientWidth || width;
      const cssHeight = canvas.clientHeight || height;
      const layout = fitMapToCanvas(cssWidth, cssHeight, columns, rows, innerPadding);
      const backing = backingCanvasSize(cssWidth, cssHeight, window.devicePixelRatio, renderScale);
      canvas.width = backing.width;
      canvas.height = backing.height;
      const scaleX = canvas.width / cssWidth;
      const scaleY = canvas.height / cssHeight;
      ctx.setTransform(scaleX, 0, 0, scaleY, layout.offset.x * scaleX, layout.offset.y * scaleY);
      ctx.imageSmoothingEnabled = false;
      setSetup({ canvas, ctx, tileSizePx: layout.tileSize, offset: layout.offset,
        scaleX, scaleY, isReady: layout.tileSize > 0, isContextLost: false });
    };

    // Unlike WebGL, cancelling the 2D contextlost event prevents recovery.
    // Reapply the layout and drawing state once the browser restores it.
    const onRestored = () => { if (lost) configure(); };
    canvas.addEventListener('contextlost', onLost);
    canvas.addEventListener('contextrestored', onRestored);
    configure();
    return () => {
      canvas.removeEventListener('contextlost', onLost);
      canvas.removeEventListener('contextrestored', onRestored);
    };
  }, [canvasRef, width, height, rows, columns, innerPadding, renderScale]);

  return setup;
};
