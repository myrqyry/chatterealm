import { describe, expect, it } from 'vitest';
import { drawHealthBar } from './PlayerRenderer';

function bar(hp: number, maxHp: number) {
  const fills: { color: string; rect: number[] }[] = [];
  const ctx = { fillStyle: '', fillRect(...rect: number[]) { fills.push({color: this.fillStyle, rect}); } };
  drawHealthBar(ctx as unknown as CanvasRenderingContext2D, 60, 80, 100, hp, maxHp);
  return fills;
}

describe('player health bar', () => {
  it('uses three native fills for ink outline, empty track and current health', () => {
    expect(bar(50, 100)).toEqual([
      { color: '#211915', rect: [25, expect.closeTo(22), 70, 8] },
      { color: '#8B0000', rect: [26, expect.closeTo(23), 68, 6] },
      { color: '#FFD700', rect: [26, expect.closeTo(23), 34, 6] },
    ]);
  });

  it('keeps threshold colors and clamps malformed or overhealed bars', () => {
    expect(bar(70, 100)[2].color).toBe('#32CD32');
    expect(bar(30, 100)[2].color).toBe('#DC143C');
    expect(bar(101, 100)[2].rect[2]).toBe(68);
    for (const [hp, max] of [[-1, 100], [100, 0], [NaN, 100], [100, Infinity]]) {
      expect(bar(hp, max)).toHaveLength(2);
    }
  });
});
