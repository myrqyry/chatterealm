import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CharacterClass } from '@chatterealm/shared';
import { EmojiCharacterService } from '../EmojiCharacterService';

const originalGetContext = HTMLCanvasElement.prototype.getContext;

beforeEach(() => {
  const data = new Uint8ClampedArray(64 * 64 * 4);
  for (let y = 16; y < 48; y++) {
    for (let x = 16; x < 48; x++) {
      data[(y * 64 + x) * 4] = 200;
      data[(y * 64 + x) * 4 + 1] = 120;
      data[(y * 64 + x) * 4 + 2] = 80;
      data[(y * 64 + x) * 4 + 3] = 255;
    }
  }
  HTMLCanvasElement.prototype.getContext = vi.fn(() => ({
    clearRect: vi.fn(),
    fillText: vi.fn(),
    getImageData: vi.fn(() => ({ width: 64, height: 64, data })),
  })) as unknown as typeof HTMLCanvasElement.prototype.getContext;
});

afterEach(() => {
  HTMLCanvasElement.prototype.getContext = originalGetContext;
});

const characterClass = {
  id: 'test-class',
  primaryColor: '#aa3377',
  secondaryColor: '#223344',
  roughnessBase: 1.5,
  animationSpeed: 100,
} as CharacterClass;

describe('EmojiCharacterService', () => {
  it('materializes separate seeded outline and fill paths without merging drawable sets', async () => {
    const first = await new EmojiCharacterService().createCharacterFromEmoji('🧙', characterClass);
    const second = await new EmojiCharacterService().createCharacterFromEmoji('🧙', characterClass);

    expect(first.animationFrames).toHaveLength(8);
    expect(first.animationFrames).toEqual(second.animationFrames);

    for (const frame of first.animationFrames) {
      const doc = new DOMParser().parseFromString(frame, 'image/svg+xml');
      const paths = Array.from(doc.querySelectorAll('path'));
      expect(paths.length).toBeGreaterThan(1);
      expect(paths.some(path => path.getAttribute('stroke') === 'none')).toBe(true);
      expect(paths.some(path => path.getAttribute('stroke') && path.getAttribute('stroke') !== 'none')).toBe(true);
      expect(paths.some(path => path.getAttribute('fill') === 'none')).toBe(true);
    }
  });
});
