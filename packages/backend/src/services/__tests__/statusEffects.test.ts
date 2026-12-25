import {
  Buff,
  MAX_ACTIVE_STATUS_EFFECTS,
  MAX_COMBINED_DOT_DPS,
  type GameWorld,
  type Player,
} from '@chatterealm/shared';
import { BuffService, absorbDamage } from '../BuffService';

function makePlayer(overrides: Partial<Player> = {}): Player {
  return {
    id: 'p1',
    displayName: 'Tester',
    avatar: '',
    position: { x: 0, y: 0 },
    level: 1,
    experience: 0,
    health: 100,
    mana: 50,
    stamina: 50,
    hunger: 100,
    thirst: 100,
    class: 'mochi',
    baseStats: { hp: 100, maxHp: 100, attack: 12, defense: 10, speed: 6 },
    stats: { hp: 100, maxHp: 100, attack: 12, defense: 10, speed: 6 },
    inventory: [],
    equipment: {},
    buffs: [],
    achievements: [],
    titles: [],
    isAlive: true,
    lastMoveTime: 0,
    ...overrides,
  } as unknown as Player;
}

function makeWorld(players: Player[]): GameWorld {
  return {
    players,
    npcs: [],
    items: [],
    buildings: [],
    grid: [],
    worldAge: 0,
    phase: 'exploration',
  } as unknown as GameWorld;
}

describe('STATUS_EFFECT_REGISTRY & BuffService (E-44)', () => {
  it('supports refresh/max vs stack policies', () => {
    const service = new BuffService();
    const player = makePlayer();
    const t0 = 1000;

    service.apply(player, Buff.Poison, t0, { durationMs: 8000, strength: 2 });
    service.apply(player, Buff.Poison, t0 + 1000, { durationMs: 8000, strength: 2 });
    const poison = (player.buffs ?? []).find((b) => b.type === Buff.Poison)!;
    expect(poison.stacks).toBe(2);
    expect(poison.polarity).toBe('negative');

    service.apply(player, Buff.DamageBoost, t0, { durationMs: 10000, strength: 5 });
    service.apply(player, Buff.DamageBoost, t0 + 2000, { durationMs: 10000, strength: 8 });
    const dmgBoost = (player.buffs ?? []).filter((b) => b.type === Buff.DamageBoost);
    expect(dmgBoost).toHaveLength(1);
    expect(dmgBoost[0].strength).toBe(8);
    expect(dmgBoost[0].expiresAt).toBe(t0 + 12000);
  });

  it('caps combined non-storm DoT DPS at MAX_COMBINED_DOT_DPS', () => {
    const service = new BuffService();
    const player = makePlayer();
    const world = makeWorld([player]);
    const t0 = 1000;

    service.apply(player, Buff.Poison, t0, { durationMs: 10000, strength: 5 });
    service.apply(player, Buff.Burn, t0, { durationMs: 10000, strength: 5 });
    service.apply(player, Buff.Irradiated, t0, { durationMs: 10000, strength: 5 });

    service.update(world, t0 + 1000);
    expect(player.stats.hp).toBe(100 - MAX_COMBINED_DOT_DPS);
    expect(player.health).toBe(player.stats.hp);
  });

  it('absorbs incoming damage using Shielded and removes depleted shield', () => {
    const service = new BuffService();
    const player = makePlayer();
    const t0 = 1000;

    service.apply(player, Buff.Shielded, t0, { durationMs: 10000, strength: 15 });
    expect(absorbDamage(player, 10, t0 + 100)).toBe(0);
    expect((player.buffs ?? []).find((b) => b.type === Buff.Shielded)?.strength).toBe(5);
    expect(absorbDamage(player, 12, t0 + 200)).toBe(7);
    expect((player.buffs ?? []).find((b) => b.type === Buff.Shielded)).toBeUndefined();
  });

  it('shifts clocks during pause without losing remaining duration', () => {
    const service = new BuffService();
    const player = makePlayer();
    const world = makeWorld([player]);
    const t0 = 1000;

    service.apply(player, Buff.HealthRegen, t0, { durationMs: 5000, strength: 2 });
    service.shiftClock(world, 3000);
    const buff = (player.buffs ?? []).find((b) => b.type === Buff.HealthRegen)!;
    expect(buff.expiresAt).toBe(t0 + 8000);
  });

  it('caps active status effects at MAX_ACTIVE_STATUS_EFFECTS', () => {
    const service = new BuffService();
    const player = makePlayer();
    player.buffs = Array.from({ length: MAX_ACTIVE_STATUS_EFFECTS + 5 }, (_, i) => ({
      type: Buff.Inspired,
      strength: 1,
      durationMs: 10000,
      expiresAt: 10000 + i,
    }));
    service.apply(player, Buff.Shielded, 1000, { durationMs: 10000, strength: 10 });
    expect((player.buffs ?? []).length).toBeLessThanOrEqual(MAX_ACTIVE_STATUS_EFFECTS);
  });
});
