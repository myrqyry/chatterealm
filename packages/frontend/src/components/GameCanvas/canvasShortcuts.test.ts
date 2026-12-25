import { describe, expect, it } from 'vitest';
import { getCanvasShortcut } from './canvasShortcuts';

describe('focused realm map shortcuts', () => {
  it.each([
    ['ArrowUp', { direction: 'up' }],
    ['S', { direction: 'down' }],
    ['a', { direction: 'left' }],
    ['ArrowRight', { direction: 'right' }],
    ['e', { command: 'loot_nearby' }],
    ['F', { command: 'attack' }],
    ['h', { command: 'heal' }],
    [' ', { command: 'toggle_wander' }],
    ['x', undefined],
  ])('maps %s to the existing browser command', (key, expected) => {
    expect(getCanvasShortcut(new KeyboardEvent('keydown', { key }), false)).toEqual(expected);
  });

  it('uses authoritative search status to toggle a search', () => {
    const event = new KeyboardEvent('keydown', { key: 'r' });
    expect(getCanvasShortcut(event, false)).toEqual({ command: 'search_nearby' });
    expect(getCanvasShortcut(event, true)).toEqual({ command: 'stop_search' });
  });

  it.each(['altKey', 'ctrlKey', 'metaKey', 'isComposing'] as const)(
    'does not intercept %s', modifier => {
      expect(getCanvasShortcut(new KeyboardEvent('keydown', { key: 'f', [modifier]: true }), false)).toBeUndefined();
    },
  );
});
