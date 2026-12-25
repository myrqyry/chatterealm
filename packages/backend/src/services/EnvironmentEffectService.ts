import { BiomeType, Buff, type GameWorld, type Player } from '@chatterealm/shared';
import type { BuffService } from './BuffService';

export interface BiomeExposureRule {
  apply?: Array<{ buff: Buff; strength?: number; durationMs?: number }>;
  extinguish?: Buff[];
  stationaryOnly?: boolean;
  explorationOnly?: boolean;
}

export const HAZARD_BIOMES: ReadonlySet<BiomeType> = new Set<BiomeType>([
  BiomeType.TOXIC_ZONE,
  BiomeType.RADIATION_FIELD,
  BiomeType.INFECTED_NORMAL,
  BiomeType.INFECTED_HEAVY,
  BiomeType.INFECTED_CORE,
]);

export const BIOME_EXPOSURE_RULES: Partial<Record<BiomeType, BiomeExposureRule>> = {
  [BiomeType.TOXIC_ZONE]: {
    apply: [{ buff: Buff.Poison, strength: 2, durationMs: 6000 }],
  },
  [BiomeType.RADIATION_FIELD]: {
    apply: [{ buff: Buff.Irradiated, strength: 2, durationMs: 6000 }],
  },
  [BiomeType.INFECTED_NORMAL]: {
    apply: [
      { buff: Buff.SporeSlow, strength: 1, durationMs: 5000 },
      { buff: Buff.Poison, strength: 1, durationMs: 5000 },
    ],
  },
  [BiomeType.INFECTED_HEAVY]: {
    apply: [
      { buff: Buff.SporeSlow, strength: 2, durationMs: 6000 },
      { buff: Buff.Poison, strength: 2, durationMs: 6000 },
    ],
  },
  [BiomeType.INFECTED_CORE]: {
    apply: [
      { buff: Buff.SporeSlow, strength: 3, durationMs: 7000 },
      { buff: Buff.Poison, strength: 3, durationMs: 7000 },
    ],
  },
  [BiomeType.ICE]: {
    apply: [{ buff: Buff.Chill, strength: 1, durationMs: 4000 }],
  },
  [BiomeType.RIVER]: {
    extinguish: [Buff.Burn],
  },
  [BiomeType.OASIS]: {
    apply: [
      { buff: Buff.HealthRegen, strength: 1, durationMs: 4000 },
      { buff: Buff.ManaRegen, strength: 1, durationMs: 4000 },
    ],
    stationaryOnly: true,
    explorationOnly: true,
  },
  [BiomeType.FLOWER_FIELD]: {
    apply: [
      { buff: Buff.HealthRegen, strength: 1, durationMs: 4000 },
      { buff: Buff.ManaRegen, strength: 1, durationMs: 4000 },
    ],
    stationaryOnly: true,
    explorationOnly: true,
  },
};

function isTakingStormDamage(world: GameWorld, player: Player): boolean {
  if (world.phase !== 'cataclysm' || !world.cataclysmCircle.isActive) return false;
  const { center, radius } = world.cataclysmCircle;
  return Math.hypot(player.position.x - center.x, player.position.y - center.y) > radius;
}

/**
 * Applies reactive biome hazards, cleansing, and oasis regeneration via
 * BuffService so pause/shiftClock automatically governs exposure timers.
 */
export class EnvironmentEffectService {
  private lastPositions = new Map<string, string>();

  public update(world: GameWorld, now: number, buffService: BuffService): boolean {
    if (world.phase === 'rebirth') return false;
    let changed = false;
    const aliveIds = new Set<string>();

    for (const player of world.players) {
      if (!player.isAlive) continue;
      aliveIds.add(player.id);
      const tile = world.grid[player.position.y]?.[player.position.x];
      if (!tile) continue;

      const posKey = `${player.position.x},${player.position.y}`;
      const prevKey = this.lastPositions.get(player.id);
      const isStationary = prevKey === undefined || prevKey === posKey;
      this.lastPositions.set(player.id, posKey);

      const rule = BIOME_EXPOSURE_RULES[tile.type];
      if (!rule) continue;

      if (rule.extinguish && player.buffs?.length) {
        const before = player.buffs.length;
        player.buffs = player.buffs.filter((b) => !rule.extinguish!.includes(b.type));
        if (player.buffs.length !== before) changed = true;
      }

      if (!rule.apply) continue;
      if (rule.explorationOnly && world.phase !== 'exploration') continue;
      if (rule.stationaryOnly && !isStationary) continue;
      if (isTakingStormDamage(world, player)) continue;

      for (const effect of rule.apply) {
        const existing = player.buffs?.find((b) => b.type === effect.buff && b.expiresAt > now);
        const strength = effect.strength ?? 0;
        const durationMs = effect.durationMs ?? 0;
        if (existing && existing.strength >= strength) {
          // Extend expiry in place so BuffService preserves the tick clock and keeps ticking HP/mana.
          const nextExpiresAt = Math.max(existing.expiresAt, now + durationMs);
          if (nextExpiresAt !== existing.expiresAt) {
            existing.expiresAt = nextExpiresAt;
            existing.durationMs = Math.max(existing.durationMs, durationMs);
            changed = true;
          }
        } else {
          buffService.apply(player, effect.buff, now, {
            strength: effect.strength,
            durationMs: effect.durationMs,
          });
          changed = true;
        }
      }
    }

    for (const id of this.lastPositions.keys()) {
      if (!aliveIds.has(id)) this.lastPositions.delete(id);
    }

    return changed;
  }
}
