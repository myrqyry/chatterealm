import {
  Buff,
  MAX_ACTIVE_STATUS_EFFECTS,
  MAX_COMBINED_DOT_DPS,
  STATUS_EFFECT_REGISTRY,
  type ActiveBuff,
  type GameWorld,
  type Player,
} from '@chatterealm/shared';
import { setPlayerHp } from './playerStats';

export const BUFF_DEFAULTS: Record<Buff, { strength: number; durationMs: number }> = Object.fromEntries(
  Object.values(STATUS_EFFECT_REGISTRY).map(desc => [
    desc.id,
    { strength: desc.defaultStrength, durationMs: desc.defaultDurationMs },
  ])
) as Record<Buff, { strength: number; durationMs: number }>;

const MAX_MANA = 100;
const buffKey = (playerId: string, type: Buff) => playerId + ':' + type;
const dotKey = (playerId: string) => playerId + ':__dot__';

export const getBuffStrength = (player: Pick<Player, 'buffs'>, type: Buff, now = Date.now()): number =>
  (player.buffs ?? []).reduce((total, buff) =>
    total + (buff.type === type && buff.expiresAt > now ? buff.strength * (buff.stacks ?? 1) : 0), 0);

/**
 * Absorbs incoming damage with active Shielded status strength before HP.
 * Returns the unabsorbed remainder.
 */
export function absorbDamage(player: Player, amount: number, now = Date.now()): number {
  if (amount <= 0) return 0;
  let remaining = amount;
  const buffs = player.buffs ?? [];
  const next: ActiveBuff[] = [];
  for (const buff of buffs) {
    if (remaining > 0 && buff.type === Buff.Shielded && buff.expiresAt > now && buff.strength > 0) {
      const absorbed = Math.min(buff.strength, remaining);
      remaining -= absorbed;
      const left = buff.strength - absorbed;
      if (left > 0) next.push({ ...buff, strength: left });
    } else {
      next.push(buff);
    }
  }
  if (next.length !== buffs.length || remaining !== amount) {
    player.buffs = next;
  }
  return remaining;
}

export class BuffService {
  private clocks = new Map<string, number>();
  private fractional = new Map<string, number>();

  public apply(
    player: Player,
    type: Buff,
    now = Date.now(),
    overrides?: { strength?: number; durationMs?: number }
  ): ActiveBuff {
    const descriptor = STATUS_EFFECT_REGISTRY[type];
    const strength = overrides?.strength ?? descriptor.defaultStrength;
    const durationMs = overrides?.durationMs ?? descriptor.defaultDurationMs;
    const current = player.buffs ?? [];
    const existing = current.find(candidate => candidate.type === type && candidate.expiresAt > now);

    let applied: ActiveBuff;
    if (existing && descriptor.stackPolicy === 'stack') {
      const stacks = Math.min(descriptor.maxStacks, (existing.stacks ?? 1) + 1);
      applied = {
        type,
        strength,
        durationMs,
        expiresAt: now + durationMs,
        stacks,
        polarity: descriptor.polarity,
      };
    } else if (existing && descriptor.stackPolicy === 'max') {
      applied = {
        type,
        strength: Math.max(existing.strength, strength),
        durationMs: Math.max(existing.durationMs, durationMs),
        expiresAt: Math.max(existing.expiresAt, now + durationMs),
        stacks: existing.stacks ?? 1,
        polarity: descriptor.polarity,
      };
    } else {
      applied = {
        type,
        strength,
        durationMs,
        expiresAt: now + durationMs,
        ...(descriptor.stackPolicy === 'stack' ? { stacks: 1 } : {}),
        ...(descriptor.polarity === 'negative' ? { polarity: 'negative' as const } : {}),
      };
    }

    const filtered = current.filter(candidate => candidate.type !== type);
    const updated = [...filtered, applied];
    player.buffs = updated.length > MAX_ACTIVE_STATUS_EFFECTS
      ? updated.slice(updated.length - MAX_ACTIVE_STATUS_EFFECTS)
      : updated;

    const key = buffKey(player.id, type);
    if (descriptor.tickKind !== 'hp_dot') {
      this.clocks.set(key, now);
      this.fractional.delete(key);
    } else {
      this.clocks.set(key, now);
    }
    return applied;
  }

  public update(world: GameWorld, now = Date.now()): boolean {
    let changed = false;
    const active = new Set<string>();
    for (const player of world.players) {
      const remaining: ActiveBuff[] = [];
      let playerChanged = false;
      let dotRate = 0;
      let dotElapsed = 0;

      for (const buff of player.buffs ?? []) {
        const descriptor = STATUS_EFFECT_REGISTRY[buff.type];
        const key = buffKey(player.id, buff.type);
        active.add(key);
        const appliedAt = buff.expiresAt - buff.durationMs;
        const last = this.clocks.get(key) ?? appliedAt;
        const until = Math.max(last, Math.min(now, buff.expiresAt));
        const elapsed = Math.max(0, until - last);
        const stacks = buff.stacks ?? 1;

        if (player.isAlive && elapsed > 0 && buff.strength > 0) {
          if (descriptor.tickKind === 'hp_regen' && player.stats.hp < player.stats.maxHp) {
            const total = (this.fractional.get(key) ?? 0) + (buff.strength * stacks) * elapsed / 1000;
            const whole = Math.floor(total);
            this.fractional.set(key, total - whole);
            if (whole > 0) {
              setPlayerHp(player, player.stats.hp + whole);
              playerChanged = true;
            }
          } else if (descriptor.tickKind === 'mana_regen' && player.mana < MAX_MANA) {
            const total = (this.fractional.get(key) ?? 0) + (buff.strength * stacks) * elapsed / 1000;
            const whole = Math.floor(total);
            this.fractional.set(key, total - whole);
            if (whole > 0) {
              player.mana = Math.min(MAX_MANA, player.mana + whole);
              playerChanged = true;
            }
          } else if (descriptor.tickKind === 'hp_dot') {
            dotRate += buff.strength * stacks;
            dotElapsed = Math.max(dotElapsed, elapsed);
          } else {
            this.fractional.delete(key);
          }
        }

        if (buff.expiresAt <= now) {
          this.clocks.delete(key);
          this.fractional.delete(key);
          playerChanged = true;
        } else {
          remaining.push(buff);
          this.clocks.set(key, Math.max(last, now));
        }
      }

      if (dotRate > 0 && dotElapsed > 0 && player.isAlive) {
        const dKey = dotKey(player.id);
        active.add(dKey);
        const cappedDps = Math.min(MAX_COMBINED_DOT_DPS, dotRate);
        const total = (this.fractional.get(dKey) ?? 0) + cappedDps * dotElapsed / 1000;
        const whole = Math.floor(total);
        this.fractional.set(dKey, total - whole);
        if (whole > 0) {
          const nextHp = setPlayerHp(player, player.stats.hp - whole);
          if (nextHp <= 0) player.isAlive = false;
          playerChanged = true;
        }
      }

      if (playerChanged) {
        player.buffs = remaining;
        changed = true;
      }
    }

    for (const values of [this.clocks, this.fractional]) {
      for (const key of values.keys()) if (!active.has(key)) values.delete(key);
    }
    return changed;
  }

  public shiftClock(world: GameWorld, deltaMs: number): void {
    if (!Number.isFinite(deltaMs) || deltaMs <= 0) return;
    for (const player of world.players) {
      for (const buff of player.buffs ?? []) buff.expiresAt += deltaMs;
    }
    for (const [key, clock] of this.clocks) this.clocks.set(key, clock + deltaMs);
  }
}
