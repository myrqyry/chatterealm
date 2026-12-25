import type { Biome, Position, BiomeType } from '@chatterealm/shared';

export class BiomeIdentificationService {
  public identifyBiomeRegions(grid: { type: BiomeType }[][]): Biome[] {
    if (!grid || grid.length === 0) return [];

    const height = grid.length;
    const width = grid[0].length;
    const visited = new Uint8Array(width * height);
    const regions: Biome[] = [];

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const start = y * width + x;
        if (visited[start]) continue;

        const type = grid[y][x].type;
        const cells: Position[] = [{ x, y }];
        const bounds = { minX: x, minY: y, maxX: x, maxY: y };
        visited[start] = 1;
        const visit = (nx: number, ny: number, index: number): void => {
          if (visited[index] || grid[ny][nx].type !== type) return;
          visited[index] = 1;
          cells.push({ x: nx, y: ny });
        };

        // The output itself is the BFS queue. Preserve the renderer's cell order.
        for (let head = 0; head < cells.length; head++) {
          const { x: cx, y: cy } = cells[head];
          const index = cy * width + cx;
          bounds.minX = Math.min(bounds.minX, cx);
          bounds.minY = Math.min(bounds.minY, cy);
          bounds.maxX = Math.max(bounds.maxX, cx);
          bounds.maxY = Math.max(bounds.maxY, cy);
          if (cx + 1 < width) visit(cx + 1, cy, index + 1);
          if (cx > 0) visit(cx - 1, cy, index - 1);
          if (cy + 1 < height) visit(cx, cy + 1, index + width);
          if (cy > 0) visit(cx, cy - 1, index - width);
        }
        regions.push({ type, cells, bounds });
      }
    }
    return regions;
  }
}
