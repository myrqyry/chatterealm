import { Buff, GAME_CONFIG, ItemRarity, ItemType, PlayerClass, type Item, type Player } from '@chatterealm/shared';
import { createMockGameWorld, createMockPlayer } from '../../testUtils/mockGameWorld';
import { BattleRoundService } from '../BattleRoundService';
import { computeEffectiveStats, setPlayerHp, syncEffectiveStats } from '../playerStats';

const makeClassPlayer = (id: string, playerClass: PlayerClass, position: { x: number; y: number }): Player => {
  const base = GAME_CONFIG.baseStats[playerClass];
  return {
    ...createMockPlayer(id, id, position),
    class: playerClass,
    health: base.hp,
    stats: { ...base },
    baseStats: { ...base },
  };
};

const makeWeapon = (id: string, attack: number): Item => ({
  id,
  name: id,
  type: ItemType.WEAPON,
  rarity: ItemRarity.COMMON,
  description: 'Weapon fixture',
  stats: { attack },
  isHidden: false,
  canBeLooted: true,
  revealDuration: 0,
  revealProgress: 1,
});

describe('derived player stats pipeline (E-01)', () => {
  test('a +9 weapon raises MOCHI-vs-MOCHI damage above base', () => {
    const world = createMockGameWorld(5, 5);
    const attacker = makeClassPlayer('m1', PlayerClass.MOCHI, { x: 1, y: 1 });
    const defender = makeClassPlayer('m2', PlayerClass.MOCHI, { x: 2, y: 1 });
    world.players.push(attacker, defender);

    const battle = new BattleRoundService();
    battle.open(world);
    battle.start(world, 1000);

    const baseHit = battle.attack(world, attacker, defender, 2000);
    expect(baseHit.success).toBe(true);
    expect(baseHit.damage).toBe(13);

    attacker.equipment.weapon = makeWeapon('sword+9', 9);
    syncEffectiveStats(attacker, 4000);
    const upgradedHit = battle.attack(world, attacker, defender, 4000);
    expect(upgradedHit.success).toBe(true);
    expect(upgradedHit.damage).toBe(19);
    expect(upgradedHit.damage!).toBeGreaterThan(baseHit.damage!);
  });

  test('swapping and unequipping restores exact base stats with zero drift', () => {
    const player = makeClassPlayer('swap', PlayerClass.BAO, { x: 0, y: 0 });
    const original = { ...player.baseStats! };

    player.equipment.weapon = makeWeapon('w6', 6);
    expect(syncEffectiveStats(player, 1000).attack).toBe(original.attack + 6);

    player.equipment.weapon = makeWeapon('w9', 9);
    expect(syncEffectiveStats(player, 1000).attack).toBe(original.attack + 9);

    player.equipment.weapon = undefined;
    expect(syncEffectiveStats(player, 1000)).toEqual(original);
    expect(player.baseStats).toEqual(original);
  });

  test('KIKO weapon upgrades increase damage strictly monotonically', () => {
    const world = createMockGameWorld(5, 5);
    const attacker = makeClassPlayer('kiko', PlayerClass.KIKO, { x: 1, y: 1 });
    const defender = makeClassPlayer('target', PlayerClass.MOCHI, { x: 2, y: 1 });
    world.players.push(attacker, defender);

    const battle = new BattleRoundService();
    battle.open(world);
    battle.start(world, 1000);

    const damages: number[] = [];
    const bonuses = [0, 6, 9, 15];
    bonuses.forEach((bonus, i) => {
      setPlayerHp(defender, defender.stats.maxHp);
      defender.isAlive = true;
      world.round!.status = 'active';
      attacker.equipment.weapon = bonus > 0 ? makeWeapon(`w${bonus}`, bonus) : undefined;
      syncEffectiveStats(attacker, 2000 + i * 2000);
      const result = battle.attack(world, attacker, defender, 2000 + i * 2000);
      expect(result.success).toBe(true);
      damages.push(result.damage!);
    });

    for (let i = 1; i < damages.length; i++) {
      expect(damages[i]).toBeGreaterThan(damages[i - 1]);
    }
  });

  test('computeEffectiveStats defaults baseStats lazily for legacy mocks and caps equipment bonuses', () => {
    const legacy = createMockPlayer('legacy', 'Legacy');
    legacy.equipment.weapon = makeWeapon('huge', 99);
    legacy.buffs = [{ type: Buff.DamageBoost, strength: 4, durationMs: 30000, expiresAt: 5000 }];

    const effective = computeEffectiveStats(legacy, 1000);
    expect(effective.attack).toBe(legacy.stats.attack + 30 + 4);
    expect(legacy.baseStats).toBeUndefined();
  });

  test('setPlayerHp clamps and synchronizes stats.hp and health', () => {
    const player = createMockPlayer('hp', 'HP');
    setPlayerHp(player, 42);
    expect(player.stats.hp).toBe(42);
    expect(player.health).toBe(42);

    setPlayerHp(player, 999);
    expect(player.stats.hp).toBe(100);
    expect(player.health).toBe(100);

    setPlayerHp(player, -5);
    expect(player.stats.hp).toBe(0);
    expect(player.health).toBe(0);
  });

  test('syncEffectiveStats does not bake temporary DamageBoost into player.stats', () => {
    const player = makeClassPlayer('boost', PlayerClass.MOCHI, { x: 0, y: 0 });
    const baseAttack = player.baseStats!.attack;
    player.buffs = [{ type: Buff.DamageBoost, strength: 6, durationMs: 5000, expiresAt: 6000 }];

    player.equipment.weapon = makeWeapon('sword+4', 4);
    syncEffectiveStats(player, 2000);

    // Persistent stats reflect base + equipment only (no double-counting with combat buff reads).
    expect(player.stats.attack).toBe(baseAttack + 4);
    // Effective stats apply DamageBoost exactly once while active.
    expect(computeEffectiveStats(player, 2000).attack).toBe(baseAttack + 4 + 6);
    // Once expired, effective stats equal base + equipment with zero stale bonus.
    expect(computeEffectiveStats(player, 7000).attack).toBe(baseAttack + 4);
  });
});
