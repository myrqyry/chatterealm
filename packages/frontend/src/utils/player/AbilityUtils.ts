import type { ClassAbilityId, Player } from '@chatterealm/shared';

export const getAbilityCooldown = (player: Player, abilityId: ClassAbilityId, now = Date.now()): number =>
  Math.max(0, (player.abilityCooldowns?.find(cooldown => cooldown.id === abilityId)?.readyAt ?? 0) - now);
