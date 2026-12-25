import type { Position } from '@chatterealm/shared';
import simplify from 'simplify-js';

type Point = { x: number; y: number };
type Segment = { p1: Point; p2: Point };

export class BoundaryTracer {
  public march(cells: Position[], cellSize: number): number[][] {
    if (cells.length === 0) {
      return [];
    }

    const { grid, offsetX, offsetY } = this.createGrid(cells);
    const contours = this.traceContours(grid);

    if (contours.length === 0) {
      return [];
    }

    const worldContours = this.convertToWorldCoordinates(contours, cellSize, offsetX, offsetY);

    const simplifiedContours = worldContours.map(contour => {
      const pointsToSimplify = contour.map(p => ({ x: p[0], y: p[1] }));
      const simplified = this.simplify(pointsToSimplify, cellSize / 4, true); // Tolerance based on cell size
      return simplified.map(p => [p.x, p.y]);
    });

    // This logic assumes a single, continuous biome boundary. For biomes with holes or multiple separate areas,
    // this would need to be more sophisticated (e.g., using path winding rules to determine inner/outer paths).
    // For now, we return the longest contour found.
    if (simplifiedContours.length === 0) return [];
    simplifiedContours.sort((a, b) => b.length - a.length);
    return simplifiedContours[0];
  }

  private createGrid(cells: Position[]): { grid: number[][]; offsetX: number; offsetY: number } {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const cell of cells) {
      minX = Math.min(minX, cell.x);
      minY = Math.min(minY, cell.y);
      maxX = Math.max(maxX, cell.x);
      maxY = Math.max(maxY, cell.y);
    }

    const gridWidth = maxX - minX + 3;
    const gridHeight = maxY - minY + 3;
    const grid = Array.from({ length: gridHeight }, () => Array(gridWidth).fill(0));

    const offsetX = minX - 1;
    const offsetY = minY - 1;

    for (const cell of cells) {
      grid[cell.y - offsetY][cell.x - offsetX] = 1;
    }

    return { grid, offsetX, offsetY };
  }

  private traceContours(grid: number[][]): Point[][] {
    const segments: Segment[] = [];
    const height = grid.length;
    const width = grid[0].length;

    for (let y = 0; y < height - 1; y++) {
      for (let x = 0; x < width - 1; x++) {
        const val =
          (grid[y][x]     * 1) | // top-left
          (grid[y][x+1]   * 2) | // top-right
          (grid[y+1][x+1] * 4) | // bottom-right
          (grid[y+1][x]   * 8);  // bottom-left

        if (val !== 0 && val !== 15) segments.push(...this.getSegmentsForCell(val, x, y));
      }
    }

    return this.linkSegments(segments, width, height);
  }

  private getSegmentsForCell(val: number, x: number, y: number): Segment[] {
    const top = { x: x + 0.5, y: y };
    const bottom = { x: x + 0.5, y: y + 1 };
    const left = { x: x, y: y + 0.5 };
    const right = { x: x + 1, y: y + 0.5 };

    switch(val) {
      case 0: return [];
      case 1: return [{ p1: top, p2: left }];
      case 2: return [{ p1: top, p2: right }];
      case 3: return [{ p1: left, p2: right }];
      case 4: return [{ p1: right, p2: bottom }];
      case 5: return [{ p1: top, p2: left }, { p1: right, p2: bottom }]; // Swapped with case 10
      case 6: return [{ p1: top, p2: bottom }];
      case 7: return [{ p1: left, p2: bottom }];
      case 8: return [{ p1: left, p2: bottom }];
      case 9: return [{ p1: top, p2: bottom }];
      case 10: return [{ p1: top, p2: right }, { p1: left, p2: bottom }]; // Swapped with case 5
      case 11: return [{ p1: right, p2: bottom }];
      case 12: return [{ p1: left, p2: right }];
      case 13: return [{ p1: top, p2: right }];
      case 14: return [{ p1: top, p2: left }];
      case 15: return [];
      default: return [];
    }
  }

  private linkSegments(segments: Segment[], width: number, height: number): Point[][] {
    if (segments.length === 0) return [];

    // Marching squares only emits half-grid coordinates. Index incident
    // endpoints in original segment order, then consume each list from the
    // back to match the old reverse scan, including ties.
    const stride = 2 * width;
    const pointKey = (point: Point) => 2 * point.y * stride + 2 * point.x;
    const last = new Uint32Array(stride * 2 * height);
    const previous = new Uint32Array(segments.length * 2 + 1);
    const add = (point: Point, endpoint: number): void => {
      const key = pointKey(point);
      previous[endpoint] = last[key];
      last[key] = endpoint;
    };
    for (let i = 0; i < segments.length; i++) {
      add(segments[i].p1, 2 * i + 1);
      add(segments[i].p2, 2 * i + 2);
    }

    const contours: Point[][] = [];
    const used = new Uint8Array(segments.length);
    for (let seed = segments.length - 1; seed >= 0; seed--) {
      if (used[seed]) continue;
      const { p1, p2 } = segments[seed];
      const contour = [p1, p2];
      const start = pointKey(p1);
      let end = pointKey(p2);
      used[seed] = 1;

      while (true) {
        let endpoint = last[end];
        while (endpoint && used[Math.floor((endpoint - 1) / 2)]) {
          endpoint = previous[endpoint];
        }
        last[end] = endpoint;
        if (!endpoint) break;
        const index = Math.floor((endpoint - 1) / 2);
        const next = endpoint % 2 === 1 ? segments[index].p2 : segments[index].p1;
        used[index] = 1;
        end = pointKey(next);
        if (end === start) break;
        contour.push(next);
      }
      contours.push(contour);
    }

    return contours;
  }

  private convertToWorldCoordinates(contours: Point[][], cellSize: number, offsetX: number, offsetY: number): number[][][] {
    return contours.map(contour =>
      contour.map(point => [
        (point.x + offsetX + 0.5) * cellSize,
        (point.y + offsetY + 0.5) * cellSize
      ])
    );
  }

  private simplify(points: Point[], tolerance: number, highQuality: boolean): Point[] {
    return simplify(points, tolerance, highQuality);
  }
}