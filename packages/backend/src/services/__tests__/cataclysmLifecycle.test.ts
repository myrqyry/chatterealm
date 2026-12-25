import { applyGameStateDeltas, GAME_CONFIG, getRebirthOrder } from '@chatterealm/shared';
import { GameRoom } from '../../models/GameRoom';
import { createMockPlayer } from '../../testUtils/mockGameWorld';

describe('room cataclysm lifecycle', () => {
  let now: number;
  let clock: jest.SpyInstance;
  beforeEach(() => {
    now = 1_000_000;
    clock = jest.spyOn(Date, 'now').mockImplementation(() => now);
  });
  afterEach(() => clock.mockRestore());

  it('contracts without replacing terrain, then progressively redraws and returns to exploration', async () => {
    const room = await GameRoom.create('cycle');
    const world = room.getGameState();
    room.addPlayer(createMockPlayer('a', 'A', { x: 5, y: 5 }));
    const before = world.grid.map(row => row.map(tile => tile.type));
    const initialRadius = world.cataclysmCircle.radius;
    now += GAME_CONFIG.cataclysmDuration;
    room.update();
    expect(world.phase).toBe('cataclysm');
    const startedRadius = world.cataclysmCircle.radius;
    expect(startedRadius).toBeLessThanOrEqual(initialRadius);
    now += GAME_CONFIG.cataclysmDuration / 2;
    room.update();
    expect(world.cataclysmCircle.radius).toBeLessThan(startedRadius);
    expect(world.grid.map(row => row.map(tile => tile.type))).toEqual(before);
    now += GAME_CONFIG.cataclysmDuration / 2;
    room.update();
    expect(world.phase).toBe('rebirth');
    expect(world.grid.map(row => row.map(tile => tile.type))).toEqual(before);
    now += 7500;
    room.update();
    const changed = world.grid.flat().filter(t => t.type !== before[t.position.y][t.position.x]).length;
    expect(changed).toBeGreaterThan(0);
    expect(changed).toBeLessThan(world.grid.flat().length);
    now += 7500;
    room.update();
    expect(world.phase).toBe('exploration');
    expect(world.grid.flat().filter(t => t.type !== before[t.position.y][t.position.x]).length).toBeGreaterThanOrEqual(world.grid.flat().length * 0.3);
    expect(world.players.map(p => p.id)).toEqual(['a']);
    expect(world.cataclysmRoughnessMultiplier).toBe(1);
    expect(world.lastResetTime).toBe(now);
    room.update();
    expect(world.phase).toBe('exploration');
  });

  it('publishes phase/circle and terrain changes and retains unchanged players in collection snapshots', async () => {
    const room = await GameRoom.create('sync');
    const world = room.getGameState();
    room.addPlayer(createMockPlayer('a', 'A', { x: 5, y: 5 }));
    room.addPlayer(createMockPlayer('b', 'B', { x: 6, y: 6 }));
    room.getGameStateDelta();
    world.players[0].stats.hp -= 1;
    const playerDelta = room.getGameStateDelta().find(d => d.type === 'players');
    expect(playerDelta?.data).toEqual(world.players);
    room.removePlayer('a');
    expect(room.getGameStateDelta().find(d => d.type === 'players')?.data).toEqual(world.players);
    now += GAME_CONFIG.cataclysmDuration;
    room.update();
    expect(room.getGameStateDelta()).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'world', data: expect.objectContaining({ phase: 'cataclysm' }) })
    ]));
    now += GAME_CONFIG.cataclysmDuration;
    room.update();
    room.getGameStateDelta();
    const initial = JSON.parse(JSON.stringify(world)) as typeof world;
    const revealOrder = getRebirthOrder(initial.grid, initial.cataclysmCircle.center);
    now += 3000;
    room.update();
    const deltas = room.getGameStateDelta();
    const patch = deltas.find(delta => delta.type === 'grid_patch');
    expect(patch).toBeDefined();
    const cellKey = ({x, y}: {x: number; y: number}) => y * initial.grid[0].length + x;
    const exposed = new Set(revealOrder.slice(0, world.rebirth!.revealedCells).map(cellKey));
    expect(patch!.data.every(cell => exposed.has(cellKey(cell)))).toBe(true);
    expect(JSON.stringify(patch).length).toBeLessThan(JSON.stringify({type: 'grid', data: world.grid}).length);
    const client = applyGameStateDeltas(initial, deltas);
    expect(client.grid).toEqual(world.grid);
    expect(room.getGameStateDelta()).toEqual([]);

    now += 12000;
    room.update();
    const final = applyGameStateDeltas(client, room.getGameStateDelta());
    expect(final.grid).toEqual(world.grid);
    expect(final.phase).toBe('exploration');
    expect(final.rebirth).toBeNull();
  });

  it('falls back to a full grid when a large patch would cost more', async () => {
    const room = await GameRoom.create('full-grid-fallback');
    const world = room.getGameState();
    world.phase = 'rebirth';
    room.getGameStateDelta();
    for (const row of world.grid) for (const tile of row) tile.movementCost += 1;
    expect(room.getGameStateDelta()).toContainEqual({type: 'grid', data: world.grid});
  });
});
