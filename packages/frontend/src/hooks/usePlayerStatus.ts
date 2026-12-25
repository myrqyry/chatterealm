import type { Player } from '@chatterealm/shared';
import { calculatePlayerStats } from '../services/player/StatusCalculator';
import { getActiveEffects } from '../services/player/EffectManager';

/** Display the current authoritative snapshot; effects are indicators, not local stat modifiers. */
export const usePlayerStatus = (player: Player) => ({
  stats: calculatePlayerStats(player),
  effects: getActiveEffects(player),
});
