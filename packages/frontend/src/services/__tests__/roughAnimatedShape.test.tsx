import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { RoughAnimatedShape } from '../../components/animations/RoughAnimatedShape';

const originalGetContext = HTMLCanvasElement.prototype.getContext;

beforeEach(() => {
  const ctx = {
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    bezierCurveTo: vi.fn(),
    stroke: vi.fn(),
    fill: vi.fn(),
    setLineDash: vi.fn(),
    strokeStyle: '',
    fillStyle: '',
    lineWidth: 1,
    lineDashOffset: 0,
  };
  HTMLCanvasElement.prototype.getContext = vi.fn(() => ctx) as unknown as typeof HTMLCanvasElement.prototype.getContext;
});

afterEach(() => {
  cleanup();
  HTMLCanvasElement.prototype.getContext = originalGetContext;
});

const pathData = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('svg path')).map(path => ({
    d: path.getAttribute('d'),
    stroke: path.getAttribute('stroke'),
    fill: path.getAttribute('fill'),
  }));

describe('RoughAnimatedShape', () => {
  it('keeps declarative rough geometry stable across rerenders and changes it with the seed', () => {
    const { container, rerender } = render(
      <RoughAnimatedShape width={120} height={80} animationType="fade" seed={9} fill="#fff" />
    );
    const first = pathData(container);
    expect(first.length).toBeGreaterThan(0);
    expect(first.some(path => path.stroke && path.stroke !== 'none')).toBe(true);

    rerender(<RoughAnimatedShape width={120} height={80} animationType="fade" seed={9} fill="#fff" />);
    expect(pathData(container)).toEqual(first);

    rerender(<RoughAnimatedShape width={120} height={80} animationType="fade" seed={10} fill="#fff" />);
    expect(pathData(container)).not.toEqual(first);
  });

  it('omits fill options for outline-only shapes', () => {
    const { container } = render(
      <RoughAnimatedShape width={100} height={100} animationType="fade" seed={3} />
    );
    const paths = pathData(container);
    expect(paths.length).toBeGreaterThan(0);
    expect(paths.every(path => path.fill === 'none')).toBe(true);
  });
});
