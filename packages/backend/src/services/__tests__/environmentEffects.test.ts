import { BiomeType, Buff, type GameWorld, type Player, type Terrain } from '@chatterealm/shared';
import { AutoWanderService } from '../AutoWanderService';
import { BuffService } from '../BuffService';
import { EnvironmentEffectService } from '../EnvironmentEffectService';

function makeGrid(width: number, height: number, type: BiomeType): Terrain[][] {
  return Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => ({
      type,
      position: { x, y },
      movementCost: 1,
      defenseBonus: 0,
      visibilityModifier: 1,
    })),
  );
}

function makePlayer(x: number, y: number, id = 'p1'): Player {
  return {
    id,
    displayName: 'Explorer',
    avatar: '',
    position: { x, y },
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
  } as unknown as Player;
}

function makeWorld(grid: Terrain[][], players: Player[], phase: GameWorld['phase'] = 'exploration'): GameWorld {
  return {
    id: 'w1',
    grid,
    players,
    npcs: [],
    items: [],
    buildings: [],
    cataclysmCircle: { center: { x: 2, y: 2 }, radius: 10, isActive: phase === 'cataclysm', shrinkRate: 1, nextShrinkTime: 0 },
    cataclysmRoughnessMultiplier: 1,
    worldAge: 0,
    lastResetTime: 0,
    phase,
  } as GameWorld;
}

describe('EnvironmentEffectService & AutoWander hazard avoidance (E-63)', () => {
  it('TOXIC_ZONE applies Poison and ticks HP via BuffService', () => {
    const env = new EnvironmentEffectService();
    const buffs = new BuffService();
    const player = makePlayer(1, 1);
    const world = makeWorld(makeGrid(5, 5, BiomeType.TOXIC_ZONE), [player]);

    env.update(world, 1000, buffs);
    expect((player.buffs ?? []).some((b) => b.type === Buff.Poison)).toBe(true);

    buffs.update(world, 2000);
    expect(player.stats.hp).toBeLessThan(100);
    expect(player.health).toBe(player.stats.hp);
  });

  it('RIVER extinguishes Burn', () => {
    const env = new EnvironmentEffectService();
    const buffs = new BuffService();
    const player = makePlayer(1, 1);
    buffs.apply(player, Buff.Burn, 1000, { strength: 3, durationMs: 8000 });
    expect((player.buffs ?? []).some((b) => b.type === Buff.Burn)).toBe(true);

    const world = makeWorld(makeGrid(5, 5, BiomeType.RIVER), [player]);
    env.update(world, 1500, buffs);
    expect((player.buffs ?? []).some((b) => b.type === Buff.Burn)).toBe(false);
  });

  it('OASIS applies HealthRegen when stationary in exploration', () => {
    const env = new EnvironmentEffectService();
    const buffs = new BuffService();
    const player = makePlayer(1, 1);
    const world = makeWorld(makeGrid(5, 5, BiomeType.OASIS), [player], 'exploration');

    env.update(world, 1000, buffs);
    expect((player.buffs ?? []).some((b) => b.type === Buff.HealthRegen)).toBe(true);
  });

  it('suppresses exposure during rebirth phase', () => {
    const env = new EnvironmentEffectService();
    const buffs = new BuffService();
    const player = makePlayer(1, 1);
    const world = makeWorld(makeGrid(5, 5, BiomeType.TOXIC_ZONE), [player], 'rebirth');

    expect(env.update(world, 1000, buffs)).toBe(false);
    expect(player.buffs ?? []).toHaveLength(0);
  });

  it('AutoWanderService routes around hazard tiles during exploration', () => {
    const grid = makeGrid(5, 5, BiomeType.PLAIN);
    grid[2][3].type = BiomeType.TOXIC_ZONE;
    grid[1][2].type = BiomeType.RADIATION_FIELD;
    grid[3][2].type = BiomeType.INFECTED_NORMAL;

    const player = makePlayer(2, 2);
    const world = makeWorld(grid, [player], 'exploration');
    const wander = new AutoWanderService();
    wander.start(player.id, 1000);

    const moves: Array<{ x: number; y: number }> = [];
    wander.update(
      world,
      () => true,
      (_id, pos) => {
        moves.push(pos);
        return true;
      },
      () => false,
      5000,
    );

    expect(moves).toHaveLength(1);
    expect(moves[0]).toEqual({ x: 1, y: 2 });
  });

  it('multi-tick TOXIC_ZONE exposure decreases HP without resetting tick clock', () => {
    const env = new EnvironmentEffectService();
    const buffs = new BuffService();
    const player = makePlayer(1, 1);
    const world = makeWorld(makeGrid(5, 5, BiomeType.TOXIC_ZONE), [player]);

    for (const now of [0, 1000, 2000, 3000]) {
      env.update(world, now, buffs);
      buffs.update(world, now);
    }

    expect(player.stats.hp).toBeLessThan(100);
    expect(player.health).toBe(player.stats.hp);
  });

  it('multi-tick OASIS exposure heals HP and mana without resetting tick clock', () => {
    const env = new EnvironmentEffectService();
    const buffs = new BuffService();
    const player = makePlayer(1, 1);
    player.stats.hp = 60;
    player.health = 60;
    player.mana = 40;
    const world = makeWorld(makeGrid(5, 5, BiomeType.OASIS), [player], 'exploration');

    for (const now of [0, 1000, 2000, 3000]) {
      env.update(world, now, buffs);
      buffs.update(world, now);
    }

    expect(player.stats.hp).toBeGreaterThan(60);
    expect(player.health).toBe(player.stats.hp);
    expect(player.mana).toBeGreaterThan(40);
  });
});
