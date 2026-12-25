import { BiomeType, Buff, BuildingType } from '@chatterealm/shared';
import { GameRoom } from '../../models/GameRoom';
import { createMockGameWorld, createMockNpc, createMockPlayer } from '../../testUtils/mockGameWorld';
import { BattleRoundService } from '../BattleRoundService';
import { BuffService, getBuffStrength } from '../BuffService';
import { CombatService } from '../CombatService';

test('buff application refreshes instead of stacking and expires by server time', () => {
  const service = new BuffService();
  const player = createMockPlayer('player', 'Player');
  const now = 1000000;
  service.apply(player, Buff.DamageBoost, now);
  const refreshed = service.apply(player, Buff.DamageBoost, now + 1000);
  expect(player.buffs).toHaveLength(1);
  expect(refreshed).toEqual({
    type: Buff.DamageBoost,
    strength: 4,
    durationMs: 30000,
    expiresAt: now + 31000,
  });
  expect(getBuffStrength(player, Buff.DamageBoost, now + 30000)).toBe(4);
  expect(getBuffStrength(player, Buff.DamageBoost, now + 31000)).toBe(0);
});

test('health regeneration uses elapsed time and grants the final partial interval before expiry', () => {
  const service = new BuffService();
  const world = createMockGameWorld(5, 5);
  const player = createMockPlayer('player', 'Player');
  player.stats.hp = 50;
  player.health = 50;
  world.players.push(player);
  const now = 1000000;
  service.apply(player, Buff.HealthRegen, now);
  service.update(world, now + 250);
  expect(player.stats.hp).toBe(50);
  service.update(world, now + 500);
  expect(player.stats.hp).toBe(51);
  service.update(world, now + 1000);
  expect(player.stats.hp).toBe(52);
  service.update(world, now + 30000);
  expect(player.stats.hp).toBe(100);
  expect(player.health).toBe(100);
  expect(player.buffs).toEqual([]);
});

test('mana regeneration caps at the default maximum', () => {
  const service = new BuffService();
  const world = createMockGameWorld(5, 5);
  const player = createMockPlayer('player', 'Player');
  player.mana = 98;
  world.players.push(player);
  const now = 1000000;
  service.apply(player, Buff.ManaRegen, now);
  service.update(world, now + 1000);
  expect(player.mana).toBe(100);
  service.update(world, now + 2000);
  expect(player.mana).toBe(100);
});

test('pausing shifts buff expiry and regeneration clocks', () => {
  const service = new BuffService();
  const world = createMockGameWorld(5, 5);
  const player = createMockPlayer('player', 'Player');
  player.stats.hp = 50;
  player.health = 50;
  world.players.push(player);
  const now = 1000000;
  const buff = service.apply(player, Buff.HealthRegen, now);
  service.shiftClock(world, 10000);
  expect(buff.expiresAt).toBe(now + 40000);
  service.update(world, now + 10000);
  expect(player.stats.hp).toBe(50);
  service.update(world, now + 11000);
  expect(player.stats.hp).toBe(52);
});

test('damage boosts apply to player-versus-player combat', () => {
  const world = createMockGameWorld(5, 5);
  const attacker = createMockPlayer('attacker', 'Attacker', { x: 1, y: 1 });
  const defender = createMockPlayer('defender', 'Defender', { x: 2, y: 1 });
  world.players.push(attacker, defender);
  const battle = new BattleRoundService();
  battle.open(world);
  battle.start(world, 1000000);
  new BuffService().apply(attacker, Buff.DamageBoost, 1000000);
  const result = battle.attack(world, attacker, defender, 1002000);
  expect(result).toMatchObject({ success: true, damage: 21 });
  expect(defender.stats.hp).toBe(79);
});

test('damage boosts apply to NPC combat', () => {
  const attacker = createMockPlayer('attacker', 'Attacker', { x: 1, y: 1 });
  attacker.buffs = [{ type: Buff.DamageBoost, strength: 4, durationMs: 30000, expiresAt: Date.now() + 30000 }];
  const defender = createMockNpc('npc', 'NPC', { x: 2, y: 1 });
  const random = jest.spyOn(Math, 'random').mockReturnValue(0.5);
  try {
    const result = new CombatService().processAttack(attacker, defender, attacker.position, defender.position);
    expect(result).toMatchObject({ success: true, damage: 14 });
  } finally {
    random.mockRestore();
  }
});

test('completed landmark searches publish authoritative buffs and expire them on the room clock', async () => {
  const room = await GameRoom.create('buff-search');
  const world = room.getGameState();
  world.buildings = [];
  world.items = [];
  world.npcs = [];
  for (const row of world.grid) for (const tile of row) tile.type = BiomeType.PLAIN;
  const player = createMockPlayer('player', 'Player', { x: 5, y: 5 });
  player.stats.hp = 50;
  player.health = 50;
  room.addPlayer(player);
  const x = player.position.x < world.grid[0].length - 1 ? player.position.x + 1 : player.position.x - 1;
  world.buildings.push({
    id: 'buff-landmark', name: 'Buff Landmark', type: BuildingType.HOUSE, emoji: '🏠',
    description: 'Fixture', position: { x, y: player.position.y }, size: { width: 1, height: 1 },
    isAccessible: false, spawnChance: 1, terrainPreference: [BiomeType.PLAIN], providesBuff: Buff.HealthRegen,
  });
  const clock = jest.spyOn(Date, 'now');
  const base = world.lastResetTime;
  clock.mockReturnValue(base);
  try {
    expect(room.searchNearby(player.id)).toMatchObject({ success: true });
    clock.mockReturnValue(base + 6000);
    room.update();
    expect(player.buildingSearch?.status).toBe('complete');
    expect(player.buffs).toEqual([{
      type: Buff.HealthRegen,
      strength: 2,
      durationMs: 30000,
      expiresAt: base + 36000,
    }]);
    const published = room.getGameStateDelta().find(delta => delta.type === 'players')?.data
      .find(candidate => candidate.id === player.id);
    expect(published?.buffs).toEqual(player.buffs);
    clock.mockReturnValue(base + 36000);
    room.update();
    expect(player.stats.hp).toBe(100);
    expect(player.buffs).toEqual([]);
  } finally {
    clock.mockRestore();
  }
});
