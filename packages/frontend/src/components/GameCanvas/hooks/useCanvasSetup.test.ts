import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { backingCanvasSize, useCanvasSetup } from './useCanvasSetup';

describe('realm canvas backing size', () => {
  it('honors render scale and DPR when below the limit', () => {
    expect(backingCanvasSize(800, 600, 2, 0.75)).toEqual({ width: 1200, height: 900 });
  });
  it('limits both dimensions after DPR without stretching the map', () => {
    expect(backingCanvasSize(3840, 2160, 3, 1)).toEqual({ width: 3840, height: 2160 });
    expect(backingCanvasSize(8000, 2000, 2, 1)).toEqual({ width: 4096, height: 1024 });
    expect(backingCanvasSize(1080, 1920, 3, 1)).toEqual({ width: 1215, height: 2160 });
  });
  it('treats a malformed scale like the default and keeps tiny dimensions usable', () => {
    expect(backingCanvasSize(640, 480, 0, Number.NaN)).toEqual({ width: 640, height: 480 });
    expect(backingCanvasSize(0.5, 0.5, 1, 0.2)).toEqual({ width: 1, height: 1 });
  });
});

it('pauses the canvas and reapplies its layout and drawing state on restoration', () => {
  const canvas = document.createElement('canvas');
  const context = { setTransform: vi.fn(), isContextLost: vi.fn(() => false), imageSmoothingEnabled: true };
  const getContext = vi.spyOn(canvas, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D);
  const canvasRef = { current: canvas };
  const size = { width: 800, height: 600 };
  const grid = [[0, 0]];
  const { result, unmount } = renderHook(() => useCanvasSetup(canvasRef, size, grid));
  expect(result.current.isReady).toBe(true);
  const expected = context.setTransform.mock.lastCall;
  const loss = new Event('contextlost', { cancelable: true });
  act(() => { canvas.dispatchEvent(loss); });
  expect(loss.defaultPrevented).toBe(false);
  expect(result.current).toMatchObject({ isContextLost: true, isReady: false });
  context.imageSmoothingEnabled = true;
  context.setTransform.mockClear();
  act(() => { canvas.dispatchEvent(new Event('contextrestored')); });
  expect(context.setTransform).toHaveBeenCalledWith(...expected!);
  expect(context.imageSmoothingEnabled).toBe(false);
  expect(result.current).toMatchObject({ isContextLost: false, isReady: true });
  unmount();
  getContext.mockRestore();
});
