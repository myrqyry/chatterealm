import type { Player } from '@chatterealm/shared';
import type { PlayerEffect } from '../../types/playerStatus';

export const getActiveEffects = (player: Player): PlayerEffect[] =>
  (player.buffs ?? []).map(buff => ({
    type: buff.type,
    strength: buff.strength,
    durationMs: buff.durationMs,
    expiresAt: buff.expiresAt,
    ...(buff.stacks !== undefined ? { stacks: buff.stacks } : {}),
    ...(buff.polarity !== undefined ? { polarity: buff.polarity } : {}),
  }));
