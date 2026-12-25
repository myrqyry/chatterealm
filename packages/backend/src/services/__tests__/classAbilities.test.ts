import { BiomeType, BuildingType, CLASS_ABILITIES, CLASS_INFO, ClassAbilityId, GAME_CONFIG, PlayerClass, type GameWorld, type Player, type Position } from '@chatterealm/shared';
import { GameRoom } from '../../models/GameRoom';
import { createMockGameWorld, createMockNpc, createMockPlayer } from '../../testUtils/mockGameWorld';
import { BattleRoundService } from '../BattleRoundService';
import { ClassAbilityService } from '../ClassAbilityService';

const adjacentPosition = (world: GameWorld, player: Player): Position => ({
  x: player.position.x < world.grid[0].length - 1 ? player.position.x + 1 : player.position.x - 1,
  y: player.position.y,
});

const npcAt = (id: string, position: Position, defense = 0) => {
  const npc = createMockNpc(id, id, position);
  npc.stats = { hp: 500, maxHp: 500, attack: 1, defense, speed: 1 };
  return npc;
};

const capturingService = () => {
  const hits: { id: string; damage: number }[] = [];
  const service = new ClassAbilityService(
    (actor, target, damage) => {
      hits.push({ id: target.id, damage });
      target.stats.hp = Math.max(0, target.stats.hp - damage);
      target.isAlive = target.stats.hp > 0;
      return { success: true, message: 'hit', damage };
    },
    (world, actor, target, damage) => {
      hits.push({ id: target.id, damage });
      target.stats.hp = Math.max(0, target.stats.hp - damage);
      target.isAlive = target.stats.hp > 0;
      return { success: true, message: 'hit', damage };
    },
  );
  return { service, hits };
};

test('mascot classes expose distinct identities, stats and signature abilities', () => {
  expect(GAME_CONFIG.baseStats).toEqual({
    [PlayerClass.MOCHI]: { hp: 140, maxHp: 140, attack: 12, defense: 24, speed: 6 },
    [PlayerClass.BAO]: { hp: 85, maxHp: 85, attack: 28, defense: 8, speed: 18 },
    [PlayerClass.KIKO]: { hp: 75, maxHp: 75, attack: 32, defense: 6, speed: 12 },
  });
  expect(CLASS_INFO).toMatchObject({
    [PlayerClass.MOCHI]: { name: 'Mochi Mech', emoji: '🧸' },
    [PlayerClass.BAO]: { name: 'Bao Beat', emoji: '🥁' },
    [PlayerClass.KIKO]: { name: 'Kiko Kettle', emoji: '🫖' },
  });
  expect(CLASS_ABILITIES).toMatchObject({
    [PlayerClass.MOCHI]: { id: ClassAbilityId.PlushBash, name: 'Plush Bash', cooldownMs: 8000, target: 'single' },
    [PlayerClass.BAO]: { id: ClassAbilityId.DrumRoll, name: 'Drum Roll', cooldownMs: 6000, target: 'single' },
    [PlayerClass.KIKO]: { id: ClassAbilityId.SteamBurst, name: 'Steam Burst', cooldownMs: 10000, target: 'area' },
  });
});

test('plush bash damages an NPC and enforces its cooldown', async () => {
  const room = await GameRoom.create('ability-knight');
  const world = room.getGameState();
  world.npcs = []; world.buildings = []; world.items = [];
  for (const row of world.grid) for (const tile of row) tile.type = BiomeType.PLAIN;
  const knight = createMockPlayer('mochi', 'Knight', { x: 5, y: 5 });
  knight.stats = { hp: 120, maxHp: 120, attack: 20, defense: 10, speed: 8 };
  room.addPlayer(knight);
  const npc = npcAt('npc', adjacentPosition(world, knight), 4);
  world.npcs.push(npc);
  const clock = jest.spyOn(Date, 'now');
  const now = 1000000;
  clock.mockReturnValue(now);
  try {
    const result = room.useClassAbility(knight.id, ClassAbilityId.PlushBash, { targetId: npc.id });
    expect(result).toMatchObject({
      success: true, abilityId: ClassAbilityId.PlushBash, damage: 24, readyAt: now + 8000,
    });
    expect(npc.stats.hp).toBe(476);
    expect(knight.abilityCooldowns).toEqual([
      { id: ClassAbilityId.PlushBash, readyAt: now + 8000 },
    ]);
    expect(room.useClassAbility(knight.id, ClassAbilityId.PlushBash, { targetId: npc.id }))
      .toMatchObject({ success: false, message: 'Plush Bash cooldown' });
    expect(npc.stats.hp).toBe(476);
    clock.mockReturnValue(now + 8000);
    room.update();
    expect(knight.abilityCooldowns).toEqual([]);
    expect(room.useClassAbility(knight.id, ClassAbilityId.PlushBash, { targetId: npc.id }))
      .toMatchObject({ success: true, damage: 24 });
    expect(npc.stats.hp).toBe(452);
  } finally {
    clock.mockRestore();
  }
});

test('abilities reject another class and distant targets', async () => {
  const room = await GameRoom.create('ability-validation');
  const world = room.getGameState();
  world.npcs = []; world.buildings = []; world.items = [];
  for (const row of world.grid) for (const tile of row) tile.type = BiomeType.PLAIN;
  const rogue = createMockPlayer('bao', 'Rogue', { x: 5, y: 5 });
  rogue.class = PlayerClass.BAO;
  room.addPlayer(rogue);
  const near = npcAt('near', adjacentPosition(world, rogue));
  const far = npcAt('far', { x: 0, y: 0 });
  world.npcs.push(near, far);
  expect(room.useClassAbility(rogue.id, ClassAbilityId.PlushBash, { targetId: near.id }))
    .toMatchObject({ success: false, message: 'Ability does not match class' });
  expect(room.useClassAbility(rogue.id, ClassAbilityId.DrumRoll, { targetId: far.id }))
    .toMatchObject({ success: false, message: 'Target is not adjacent' });
  expect(rogue.abilityCooldowns ?? []).toEqual([]);
});

test('drum roll ignores target defense and pause shifts its cooldown', () => {
  const world = createMockGameWorld(10, 10);
  const rogue = createMockPlayer('bao', 'Rogue', { x: 5, y: 5 });
  rogue.class = PlayerClass.BAO;
  rogue.stats = { hp: 90, maxHp: 90, attack: 20, defense: 5, speed: 15 };
  const npc = npcAt('npc', { x: 6, y: 5 }, 100);
  world.players.push(rogue);
  world.npcs.push(npc);
  const { service } = capturingService();
  const now = 1000000;
  const result = service.use(world, rogue, ClassAbilityId.DrumRoll, { targetId: npc.id }, now);
  expect(result).toMatchObject({ success: true, damage: 31, readyAt: now + 6000 });
  expect(npc.stats.hp).toBe(469);
  service.shiftClock(world, 5000);
  expect(rogue.abilityCooldowns?.[0].readyAt).toBe(now + 11000);
  service.update(world, now + 6000);
  expect(rogue.abilityCooldowns).toHaveLength(1);
  service.update(world, now + 11000);
  expect(rogue.abilityCooldowns).toEqual([]);
});

test('steam burst hits every adjacent enemy and leaves distant enemies untouched', () => {
  const world = createMockGameWorld(10, 10);
  const mage = createMockPlayer('kiko', 'Mage', { x: 5, y: 5 });
  mage.class = PlayerClass.KIKO;
  mage.stats = { hp: 80, maxHp: 80, attack: 20, defense: 5, speed: 10 };
  const nearA = npcAt('a', { x: 6, y: 5 });
  const nearB = npcAt('b', { x: 5, y: 6 }, 4);
  const far = npcAt('far', { x: 0, y: 0 });
  for (const npc of [nearA, nearB, far]) {
    npc.stats.hp = 100;
    npc.stats.maxHp = 100;
  }
  world.players.push(mage);
  world.npcs.push(nearA, nearB, far);
  const { service, hits } = capturingService();
  const result = service.use(world, mage, ClassAbilityId.SteamBurst, undefined, 1000000);
  expect(result).toMatchObject({ success: true, damage: 46, readyAt: 1010000 });
  expect(hits.map(hit => hit.id).sort()).toEqual(['a', 'b']);
  expect(nearA.stats.hp).toBe(76);
  expect(nearB.stats.hp).toBe(78);
  expect(far.stats.hp).toBe(100);
});

test('plush bash uses the active-round player combat path', () => {
  const world = createMockGameWorld(10, 10);
  const attacker = createMockPlayer('attacker', 'Attacker', { x: 5, y: 5 });
  attacker.class = PlayerClass.MOCHI;
  attacker.stats = { hp: 120, maxHp: 120, attack: 20, defense: 10, speed: 8 };
  const defender = createMockPlayer('defender', 'Defender', { x: 6, y: 5 });
  defender.class = PlayerClass.BAO;
  defender.stats = { hp: 100, maxHp: 100, attack: 25, defense: 0, speed: 15 };
  world.players.push(attacker, defender);
  const battle = new BattleRoundService();
  battle.open(world);
  battle.start(world, 1000000);
  const service = new ClassAbilityService(
    () => { throw Error('NPC attack should not be used'); },
    (world, actor, target, damage) => battle.abilityAttack(world, actor, target, damage),
  );
  const result = service.use(world, attacker, ClassAbilityId.PlushBash, { targetId: defender.id }, 1000000);
  expect(result).toMatchObject({ success: true, damage: 25 });
  expect(defender.stats.hp).toBe(75);
});

test('paused abilities do not damage, interrupt searches, or advance cooldowns', async () => {
  const room = await GameRoom.create('ability-paused');
  const world = room.getGameState();
  world.npcs = []; world.buildings = []; world.items = [];
  for (const row of world.grid) for (const tile of row) tile.type = BiomeType.PLAIN;
  const player = createMockPlayer('mochi', 'Knight', { x: 5, y: 5 });
  player.stats = { hp: 120, maxHp: 120, attack: 20, defense: 10, speed: 8 };
  room.addPlayer(player);
  world.buildings = [{
    id: 'landmark', type: BuildingType.HOUSE, emoji: '🏠', name: 'Cottage', description: 'Fixture',
    position: { x: 5, y: 6 }, size: { width: 1, height: 1 }, isAccessible: false, spawnChance: 1,
    terrainPreference: [BiomeType.PLAIN],
  }];
  const npc = npcAt('npc', adjacentPosition(world, player), 4);
  world.npcs.push(npc);
  const clock = jest.spyOn(Date, 'now');
  const now = 1000000;
  clock.mockReturnValue(now);
  try {
    expect(room.useClassAbility(player.id, ClassAbilityId.PlushBash, { targetId: npc.id }))
      .toMatchObject({ success: true, damage: 24 });
    expect(npc.stats.hp).toBe(476);
    world.npcs = [];
    expect(room.searchNearby(player.id, 'landmark')).toMatchObject({ success: true });
    world.npcs.push(npc);
    expect(room.togglePause()).toMatchObject({ success: true, paused: true });
    clock.mockReturnValue(now + 20000);
    const search = player.buildingSearch;
    expect(room.useClassAbility(player.id, ClassAbilityId.PlushBash, { targetId: npc.id }))
      .toMatchObject({ success: false, message: 'Match is paused' });
    expect(npc.stats.hp).toBe(476);
    expect(player.buildingSearch).toEqual(search);
    expect(player.abilityCooldowns).toEqual([
      { id: ClassAbilityId.PlushBash, readyAt: now + 8000 },
    ]);
    expect(room.togglePause()).toMatchObject({ success: true, paused: false });
    expect(player.abilityCooldowns).toEqual([
      { id: ClassAbilityId.PlushBash, readyAt: now + 28000 },
    ]);
    clock.mockReturnValue(now + 27999);
    room.update();
    expect(player.abilityCooldowns).toHaveLength(1);
    clock.mockReturnValue(now + 28000);
    room.update();
    expect(player.abilityCooldowns).toEqual([]);
  } finally {
    clock.mockRestore();
  }
});
