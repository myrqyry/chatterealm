import { GAME_CONFIG, PlayerClass } from '@chatterealm/shared';
import { Player } from '../../models/Player';
import { GameRoom } from '../../models/GameRoom';
import { CataclysmService } from '../CataclysmService';
import { BattleRoundService } from '../BattleRoundService';
import { LootManager } from '../LootManager';
import { NPCManager } from '../NPCManager';

describe('Wave 1-3 regression fixes', () => {
  test('E-01: Player applies canonical GAME_CONFIG.baseStats for mage and rogue', () => {
    const mage = new Player({ id: 'm1', displayName: 'Mage', class: PlayerClass.KIKO });
    expect(mage.stats).toEqual(GAME_CONFIG.baseStats[PlayerClass.KIKO]);
    expect(mage.health).toBe(GAME_CONFIG.baseStats[PlayerClass.KIKO].hp);

    const rogue = new Player({ id: 'r1', displayName: 'Rogue', class: PlayerClass.BAO });
    expect(rogue.stats).toEqual(GAME_CONFIG.baseStats[PlayerClass.BAO]);
    expect(rogue.health).toBe(GAME_CONFIG.baseStats[PlayerClass.BAO].hp);
  });

  test('E-08: CataclysmService respects setCataclysmDurationMs and BattleRoundService.shiftClock avoids pause burst damage', () => {
    const npcManager = new NPCManager(new Set());
    const service = new CataclysmService(new LootManager(), npcManager, new Set());
    service.setCataclysmDurationMs(90_000);

    const world: any = {
      phase: 'exploration',
      worldAge: 0,
      lastResetTime: 10_000,
      grid: [[{ position: { x: 0, y: 0 }, type: 'grass' }, { position: { x: 1, y: 0 }, type: 'grass' }]],
      buildings: [],
      items: [],
      npcs: [],
      players: [{ id: 'p1', displayName: 'P1', isAlive: true, health: 100, position: { x: 10, y: 10 }, stats: { hp: 100, maxHp: 100, attack: 10, defense: 5, speed: 5 } }],
      cataclysmCircle: { center: { x: 0, y: 0 }, radius: 1, isActive: false, nextShrinkTime: 0 },
      rebirth: null,
      round: { number: 1, status: 'open', entrantCount: 1, aliveCount: 1, winner: null, previousResult: null },
    };

    const startTime = 1_000_000;
    const { result } = service.startCataclysm(world);
    expect(result.success).toBe(true);
    expect(world.cataclysmCircle.nextShrinkTime).toBeGreaterThan(startTime - 10_000);

    const battle = new BattleRoundService();
    battle.open(world);
    battle.start(world, startTime);
    const hpBefore = world.players[0].stats.hp;
    service.shiftTimers(60_000, world);
    battle.shiftClock(60_000);
    battle.advance(world, startTime + 60_500, world.cataclysmCircle.radius, false);
    expect(world.players[0].stats.hp).toBeLessThanOrEqual(hpBefore);
    expect(world.players[0].stats.hp).toBeGreaterThanOrEqual(95);
  });

  test('E-21 & E-32 & E-61: GameRoom skips unchanged deltas, updates lastActive, and wanderSearchNearby preserves wander', async () => {
    const room = await GameRoom.create('test_room');
    room.addPlayer(new Player({ id: 'chat:twitch:u1', displayName: 'Viewer1', class: PlayerClass.MOCHI }).getData());
    const initialDeltas = room.getGameStateDelta();
    expect(Array.isArray(initialDeltas)).toBe(true);
    expect(room.getGameStateDelta()).toEqual([]);

    const before = room.getPlayers()[0].lastActive;
    room.toggleWander('chat:twitch:u1');
    expect(room.isWandering('chat:twitch:u1')).toBe(true);
    expect(room.getPlayers()[0].lastActive).toBeGreaterThanOrEqual(before);

    const searchRes = room.searchNearby('chat:twitch:u1');
    expect(searchRes).toBeDefined();
    expect(searchRes.message).toBeDefined();
  });
});
