export const STREAM_EVENT_BATCH_LIMIT = 12;
export const STREAM_EVENT_LABEL_LIMIT = 48;
export const STREAM_EVENT_CHANNEL = 'spectator_events';

type StreamEventFields =
  | { kind: 'hit'; actor: string; target: string; damage: number }
  | { kind: 'eliminated'; actor: string; target: string }
  | { kind: 'storm'; target: string }
  | { kind: 'loot'; actor: string; item: string }
  | { kind: 'search'; actor: string; landmark: string }
  | { kind: 'community'; actor: string; summary: string };

export type StreamEvent = { sequence: number } & StreamEventFields;
export type { StreamEventFields };

const INVALID_LABEL = /[\p{Cc}\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/u;

export function streamEventLabel(value: string): string {
  // Keep combining marks and emoji joining characters; omit bidi controls.
  const label = Array.from(value, char => INVALID_LABEL.test(char) ? ' ' : char)
    .join('').replace(/\s+/gu, ' ').trim();
  return Array.from(label).slice(0, STREAM_EVENT_LABEL_LIMIT).join('').trim();
}

function isLabel(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 &&
    value.length <= STREAM_EVENT_LABEL_LIMIT * 2 && value === streamEventLabel(value);
}

export function isStreamEvent(value: unknown): value is StreamEvent {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  if (typeof v.sequence !== 'number' || !Number.isSafeInteger(v.sequence) || v.sequence < 1) return false;
  switch (v.kind) {
    case 'hit': return isLabel(v.actor) && isLabel(v.target)
      && typeof v.damage === 'number' && Number.isSafeInteger(v.damage) && v.damage > 0 && v.damage <= 999;
    case 'eliminated': return isLabel(v.actor) && isLabel(v.target);
    case 'storm': return isLabel(v.target);
    case 'loot': return isLabel(v.actor) && isLabel(v.item);
    case 'search': return isLabel(v.actor) && isLabel(v.landmark);
    case 'community': return isLabel(v.actor) && isLabel(v.summary);
    default: return false;
  }
}
