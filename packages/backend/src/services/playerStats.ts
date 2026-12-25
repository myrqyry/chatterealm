import { Buff, type Player, type Stats } from '@chatterealm/shared';
import { getBuffStrength } from './BuffService';

export const EQUIPMENT_BONUS_CAP = 30;
const EQUIPMENT_SLOTS = ['weapon', 'armor', 'accessory'] as const;

export function clampEquipmentBonus(value: unknown): number {
  return Math.max(0, Math.min(EQUIPMENT_BONUS_CAP, Number(value) || 0));
}

export function setPlayerHp(player: Player, hp: number): number {
  const clamped = Math.max(0, Math.min(player.stats.maxHp, hp));
  player.stats.hp = clamped;
  player.health = clamped;
  return clamped;
}

/**
 * Pure derivation of a player's effective stats from immutable baseStats
 * (lazily falling back to player.stats for legacy mocks), capped equipment
 * bonuses across weapon/armor/accessory, and active BuffService bonuses.
 */
export function computeEffectiveStats(
  player: Player,
  now = Date.now(),
  options?: { includeBuffs?: boolean }
): Stats {
  const base = player.baseStats ?? player.stats;
  let attack = base.attack;
  let defense = base.defense;
  let maxHp = base.maxHp;
  let speed = base.speed;

  for (const slot of EQUIPMENT_SLOTS) {
    const item = player.equipment?.[slot];
    if (!item?.stats) continue;
    attack += clampEquipmentBonus(item.stats.attack);
    defense += clampEquipmentBonus(item.stats.defense);
    maxHp += clampEquipmentBonus(item.stats.maxHp);
    speed += clampEquipmentBonus(item.stats.speed);
  }

  if (options?.includeBuffs !== false) {
    attack += getBuffStrength(player, Buff.DamageBoost, now);
    attack += getBuffStrength(player, Buff.Inspired, now);
    speed += getBuffStrength(player, Buff.SpeedBoost, now);
    speed -= getBuffStrength(player, Buff.Chill, now);
    speed -= getBuffStrength(player, Buff.SporeSlow, now);
    defense -= getBuffStrength(player, Buff.Irradiated, now);
  }
  defense = Math.max(0, defense);
  speed = Math.max(1, speed);

  const hp = Math.max(0, Math.min(maxHp, player.stats.hp));
  return { hp, maxHp, attack, defense, speed };
}

/**
 * Initializes immutable baseStats (when absent) and writes base + equipment
 * stats onto player.stats and player.health without baking temporary buff
 * bonuses into persistent stats (combat applies active buffs on read).
 */
export function syncEffectiveStats(player: Player, now = Date.now()): Stats {
  if (!player.baseStats) {
    player.baseStats = { ...player.stats };
  }
  const synced = computeEffectiveStats(player, now, { includeBuffs: false });
  player.stats = synced;
  player.health = synced.hp;
  return synced;
}
