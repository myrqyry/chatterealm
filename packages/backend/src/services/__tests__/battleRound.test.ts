import { BiomeType, GAME_CONFIG } from '@chatterealm/shared';
import { GameRoom } from '../../models/GameRoom';
import { createMockPlayer } from '../../testUtils/mockGameWorld';
import { roomParticipant } from '../roomParticipant';

describe('authoritative survival round', () => {
  let now = 1000000;
  let clock: jest.SpyInstance;
  beforeEach(() => { now = 1000000; clock = jest.spyOn(Date, 'now').mockImplementation(() => now); });
  afterEach(() => clock.mockRestore());
  async function setup() {
    const room = await GameRoom.create('round');
    const world = room.getGameState();
    world.npcs = []; world.buildings = [];
    for (const row of world.grid) for (const tile of row) tile.type = BiomeType.PLAIN;
    return {room, world};
  }
  test('storm exposure eliminates players, resolves one winner, locks late arrivals until rebirth', async () => {
    const {room, world} = await setup();
    const center = world.cataclysmCircle.center;
    room.addPlayer(createMockPlayer('safe','Safe',center));
    room.addPlayer(createMockPlayer('edge','Edge',{x:0,y:0}));
    room.getGameStateDelta();
    now += GAME_CONFIG.cataclysmDuration; room.update();
    expect(world.round?.status).toBe('active');
    now += GAME_CONFIG.cataclysmDuration / 2; room.update();
    expect(world.players.find(p=>p.id==='edge')?.isAlive).toBe(false);
    expect(world.players.find(p=>p.id==='safe')?.stats.hp).toBe(100);
    expect(world.round?.winner?.id).toBe('safe');
    expect(world.round?.status).toBe('resolved');
    expect(room.movePlayer('edge', {x:1,y:0}).success).toBe(false);
    expect(room.attackEnemy('edge',center).success).toBe(false);
    expect(room.getGameStateDelta()).toEqual(expect.arrayContaining([
      expect.objectContaining({type:'world',data:expect.objectContaining({round:expect.objectContaining({status:'resolved'})})})
    ]));
    roomParticipant(room,'late','Late').action('join');
    expect(world.players.find(p=>p.id==='late')?.isAlive).toBe(false);
    now += GAME_CONFIG.cataclysmDuration / 2; room.update();
    expect(world.phase).toBe('rebirth');
    world.players.find(p=>p.id==='edge')!.position = {...center};
    now += 15000; room.update();
    expect(world.phase).toBe('exploration');
    expect(world.round?.status).toBe('open');
    expect(world.round?.number).toBe(2);
    expect(world.round?.previousResult?.winner?.id).toBe('safe');
    expect(world.players.every(p=>p.isAlive&&p.stats.hp===p.stats.maxHp)).toBe(true);
    expect(new Set(world.players.map(p=>p.position.x+','+p.position.y)).size).toBe(world.players.length);
  });
  test('nearby attack is safe during exploration, rate limited in battle, and resolves elimination', async () => {
    const {room,world}=await setup();
    const center=world.cataclysmCircle.center;
    room.addPlayer(createMockPlayer('a','A',center));
    room.addPlayer(createMockPlayer('b','B',{x:center.x+1,y:center.y}));
    const a=roomParticipant(room,'a','A');
    expect(a.action('attack').message).toMatch(/nearby/i);
    expect(world.players[1].stats.hp).toBe(100);
    now += GAME_CONFIG.cataclysmDuration; room.update();
    world.players[1].stats.hp=25;
    expect(a.action('attack').message).toMatch(/hit/i);
    expect(world.players[1].stats.hp).toBe(6);
    expect(a.action('attack').message).toMatch(/cooldown/i);
    expect(world.players[1].stats.hp).toBe(6);
    now += 1500;
    a.action('attack');
    expect(world.players[1].isAlive).toBe(false);
    expect(world.round?.winner?.id).toBe('a');
  });
  test('simultaneous storm eliminations are a draw, not an arbitrary winner', async () => {
    const {room,world}=await setup();
    room.addPlayer(createMockPlayer('a','A',{x:0,y:0}));
    room.addPlayer(createMockPlayer('b','B',{x:19,y:14}));
    now += GAME_CONFIG.cataclysmDuration; room.update();
    now += GAME_CONFIG.cataclysmDuration; room.update();
    expect(world.round?.status).toBe('resolved');
    expect(world.round?.winner).toBeNull();
    expect(world.round?.aliveCount).toBe(0);
  });
});
