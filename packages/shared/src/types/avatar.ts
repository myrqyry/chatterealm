/** Stable, bounded reference to native Twitch artwork, not an arbitrary URL. */
export function twitchAvatarRef(id:unknown):string|undefined {
  return typeof id==='string'&&/^(?:[0-9]{1,32}|emotesv2_[a-zA-Z0-9]{1,80})$/.test(id)
    ? 'emote:twitch:'+id : undefined;
}
export function twitchAvatarAssetUrl(ref:string):string|undefined {
  const prefix='emote:twitch:';
  if(!ref.startsWith(prefix))return;
  const id=ref.slice(prefix.length);
  if(twitchAvatarRef(id)!==ref)return;
  return 'https://static-cdn.jtvnw.net/emoticons/v2/'+id+'/static/light/3.0';
}

const UNSAFE_SVG_PATTERN = /<\s*(?:script|foreignObject|iframe|object|embed|image|link|meta|style)\b|\bon[a-z]+\s*=|javascript\s*:|(?:xlink:)?href\s*=\s*["']\s*(?:https?:|\/\/|data:text\/html)/i;

/**
 * Validates and sanitizes a client-supplied avatar payload (emoji, Twitch emote ref, or rough SVG).
 * Returns a safe fallback emoji when the input fails validation.
 */
export function sanitizeAvatarPayload(raw: unknown, fallback = '⚔️'): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 512000) return fallback;
  if (trimmed.startsWith('emote:twitch:')) {
    const id = trimmed.slice('emote:twitch:'.length);
    return twitchAvatarRef(id) ?? fallback;
  }
  if (trimmed.startsWith('<svg')) {
    if (!/<\/svg\s*>$/i.test(trimmed)) return fallback;
    if (UNSAFE_SVG_PATTERN.test(trimmed)) return fallback;
    return trimmed;
  }
  // Plain emoji / short text token
  if (trimmed.length <= 32 && !/[<>]/.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}
