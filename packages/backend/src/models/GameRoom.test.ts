import { GameRoom } from './GameRoom';
import { createMockPlayer } from '../testUtils/mockGameWorld';

describe('room delta snapshots', () => {
  it('publishes complete collections, including removals, with detached objects in wire order', async () => {
    const room = await GameRoom.create('delta-snapshots');
    const world = room.getGameState();
    const a = createMockPlayer('a', 'A', { x: 5, y: 5 });
    const b = createMockPlayer('b', 'B', { x: 6, y: 6 });
    room.addPlayer(a);
    room.addPlayer(b);
    room.getGameStateDelta();

    const firstCost = world.grid[0][0].movementCost;
    world.grid[0][0].movementCost = firstCost + 1;
    a.stats.hp = 90;
    world.worldAge += 1;
    const deltas = room.getGameStateDelta();
    expect(deltas.map(d => d.type)).toEqual(['players', 'grid', 'world']);
    const players = deltas.find(d => d.type === 'players')!.data;
    const grid = deltas.find(d => d.type === 'grid')!.data;
    const lifecycle = deltas.find(d => d.type === 'world')!.data;
    expect(players.map(p => p.id)).toEqual(['a', 'b']);
    expect(grid[0][0].movementCost).toBe(firstCost + 1);
    expect(lifecycle.rebirth).toBeNull();

    // Neither an observer mutating its copy nor later room updates can
    // rewrite the remembered baseline or leak into the previously sent frame.
    players[0].stats.hp = 1;
    expect(a.stats.hp).toBe(90);
    expect(room.getGameStateDelta()).toEqual([]);
    a.stats.hp = 80;
    world.cataclysmCircle.radius -= 1;
    expect(players[0].stats.hp).toBe(1);
    expect(lifecycle.cataclysmCircle.radius).toBe(world.cataclysmCircle.radius + 1);
    room.removePlayer('a');
    expect(room.getGameStateDelta().find(d => d.type === 'players')?.data.map(p => p.id)).toEqual(['b']);
    room.removePlayer('b');
    expect(room.getGameStateDelta()).toContainEqual({ type: 'players', data: [] });
    expect(room.getGameStateDelta()).toEqual([]);
  });

  it('treats an explicitly undefined optional value like an omitted wire property', async () => {
    const room = await GameRoom.create('delta-undefined');
    const world = room.getGameState();
    delete world.regionSeed;
    room.getGameStateDelta();

    world.regionSeed = undefined;
    expect(room.getGameStateDelta()).toEqual([]);
    world.worldAge += 1;
    const published = room.getGameStateDelta().find(d => d.type === 'world')!.data;
    expect(published).not.toHaveProperty('regionSeed');
    expect(published).toHaveProperty('rebirth', null);
  });
});
