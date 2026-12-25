import { PlayerStats } from '../../types/playerStatus';
import { Player } from '@chatterealm/shared';

export const calculatePlayerStats = (player: Player): PlayerStats => {
  // The server owns HP; legacy mirrored health can lag behind combat.
  return {
    health: player.stats?.hp ?? player.health,
    maxHealth: player.stats?.maxHp ?? 100,
    mana: player.mana,
    maxMana: 50,
    stamina: player.stamina,
    maxStamina: 75,
    experience: player.experience,
    level: player.level,
    hunger: player.hunger,
    thirst: player.thirst,
  };
};
