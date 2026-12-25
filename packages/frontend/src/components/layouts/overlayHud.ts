const CORNERS = ['top-left', 'top-right', 'bottom-left', 'bottom-right'] as const;
type Corner = typeof CORNERS[number];

export interface OverlayHudOptions {
  corner: Corner | 'off';
  scale: number;
  inset: number;
}

export const DEFAULT_OVERLAY_HUD: Readonly<OverlayHudOptions> = {
  corner: 'top-left',
  scale: 1,
  inset: 12,
};

function bounded(value: string | null, fallback: number, min: number, max: number): number {
  if (!value || !/^\d+(?:\.\d+)?$/.test(value)) return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
}

export function parseOverlayHud(search: string): OverlayHudOptions {
  const params = new URLSearchParams(search);
  const hud = params.get('hud');
  const corner = CORNERS.find(candidate => candidate === hud);
  return {
    corner: hud === 'off' ? 'off' : (corner ?? DEFAULT_OVERLAY_HUD.corner),
    scale: bounded(params.get('scale'), DEFAULT_OVERLAY_HUD.scale, 0.75, 1.5),
    inset: bounded(params.get('inset'), DEFAULT_OVERLAY_HUD.inset, 4, 96),
  };
}
