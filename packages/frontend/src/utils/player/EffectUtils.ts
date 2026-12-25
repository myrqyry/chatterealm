import type { PlayerEffect } from '../../types/playerStatus';
import { STATUS_EFFECT_REGISTRY } from '@chatterealm/shared';

export const getEffectDescription = (effect: PlayerEffect): string =>
  STATUS_EFFECT_REGISTRY[effect.type]?.label ?? effect.type;

export const getEffectColor = (effect: PlayerEffect): string =>
  STATUS_EFFECT_REGISTRY[effect.type]?.color ?? '#64748b';

export const getEffectDetails = (effect: PlayerEffect): string => {
  const descriptor = STATUS_EFFECT_REGISTRY[effect.type];
  const details: string[] = [];
  if (effect.strength !== undefined) {
    const sign = descriptor?.polarity === 'negative' ? '-' : '+';
    const unit = descriptor?.unit ?? '';
    details.push(`${sign}${effect.strength}${unit ? ' ' + unit : ''}`);
  }
  if (effect.stacks !== undefined && effect.stacks > 1) {
    details.push(`x${effect.stacks}`);
  }
  if (effect.durationMs !== undefined) details.push(Math.round(effect.durationMs / 1000) + 's');
  return details.join(' · ');
};
