import { describe, it, expect } from 'vitest';
import { BoundaryTracer } from '../../utils/boundaryTracing';
import { Position } from '@chatterealm/shared';

describe('BoundaryTracer', () => {
  const tracer = new BoundaryTracer();

  it('should return an empty array for empty cells', () => {
    const cells: Position[] = [];
    const boundary = tracer.march(cells, 16);
    expect(boundary).toEqual([]);
  });

  it('should create a simple square boundary', () => {
    const cells: Position[] = [
      { x: 1, y: 1 }, { x: 2, y: 1 },
      { x: 1, y: 2 }, { x: 2, y: 2 },
    ];
    const boundary = tracer.march(cells, 10);

    // The exact output depends on the marching squares implementation and simplification.
    // A reasonable expectation is a simplified polygon representing the outer boundary.
    expect(boundary.length).toBeGreaterThan(3);
    expect(Math.min(...boundary.map(p => p[0]))).toBe(10);
    expect(Math.max(...boundary.map(p => p[0]))).toBe(30);
    expect(Math.min(...boundary.map(p => p[1]))).toBe(10);
    expect(Math.max(...boundary.map(p => p[1]))).toBe(30);
  });

  it('should handle a more complex shape', () => {
    const cells: Position[] = [
      { x: 1, y: 1 }, { x: 2, y: 1 }, { x: 3, y: 1 },
      { x: 1, y: 2 }, { x: 3, y: 2 },
      { x: 1, y: 3 }, { x: 2, y: 3 }, { x: 3, y: 3 },
    ];
    const boundary = tracer.march(cells, 10);
    expect(boundary.length).toBeGreaterThan(3);
  });
});
describe('stable marching squares outlines', () => {
  const tracer = new BoundaryTracer();
  it('keeps the same contour when diagonal saddle cases produce a tie', () => {
    expect(tracer.march([{ x: 0, y: 0 }, { x: 1, y: 1 }], 10))
      .toEqual([[20, 15], [15, 20], [10, 15], [15, 10]]);
    expect(tracer.march([{ x: 1, y: 0 }, { x: 0, y: 1 }], 10))
      .toEqual([[10, 15], [5, 20], [0, 15], [5, 10]]);
  });
  it('retains the outer contour ordering around a hole', () => {
    const cells = Array.from({ length: 9 }, (_, i) => ({ x: i % 3, y: Math.floor(i / 3) }))
      .filter(({x, y}) => x !== 1 || y !== 1);
    expect(tracer.march(cells, 10)).toEqual([
      [30,25], [25,30], [5,30], [0,25], [0,5], [5,0], [25,0], [30,5], [30,15],
    ]);
  });
});
