import { describe, expect, it } from 'vitest';
import { DEFAULT_OVERLAY_HUD, parseOverlayHud } from './overlayHud';

describe('OBS overlay HUD options', () => {
  it('preserves defaults for a bare or malformed URL', () => {
    expect(parseOverlayHud('')).toEqual(DEFAULT_OVERLAY_HUD);
    expect(parseOverlayHud('?hud=middle&scale=Infinity&inset=10px')).toEqual(DEFAULT_OVERLAY_HUD);
    expect(parseOverlayHud('?scale=&inset=1e4')).toEqual(DEFAULT_OVERLAY_HUD);
  });

  it.each(['top-left', 'top-right', 'bottom-left', 'bottom-right', 'off'])(
    'recognizes the %s preset',
    corner => expect(parseOverlayHud('?hud=' + corner).corner).toBe(corner),
  );

  it('bounds scale and inset without changing a valid custom preset', () => {
    expect(parseOverlayHud('?hud=bottom-right&scale=1.2&inset=24')).toEqual({
      corner: 'bottom-right', scale: 1.2, inset: 24,
    });
    expect(parseOverlayHud('?scale=100&inset=200')).toMatchObject({ scale: 1.5, inset: 96 });
    expect(parseOverlayHud('?scale=0.1&inset=0')).toMatchObject({ scale: 0.75, inset: 4 });
  });
});
