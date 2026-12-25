import { createServer } from 'node:http';
import { once } from 'node:events';
import { AddressInfo } from 'node:net';
import { io } from 'socket.io-client';
import { BiomeType, Buff, BuildingType, PlayerClass, type GameStateDelta, type Player } from '@chatterealm/shared';
import { WebSocketServer } from '../webSocketServer';
import { gameService } from '../GameService';

test('socket clients receive authoritative buff strength and expiry after a landmark search', async () => {
  const http = createServer(), server = new WebSocketServer(http);
  const room = await gameService.createRoom('main_room'), world = room.getGameState();
  world.npcs = []; world.buildings = []; world.items = [];
  for (const row of world.grid) for (const tile of row) tile.type = BiomeType.PLAIN;
  http.listen(0, '127.0.0.1');
  await once(http, 'listening');
  const socket = io('http://127.0.0.1:' + (http.address() as AddressInfo).port, {
    transports: ['websocket'], reconnection: false, autoConnect: false,
  });
  const event = <T>(name: string) => new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => { socket.off(name, receive); reject(Error('Missing ' + name)); }, 2000);
    const receive = (value: T) => { clearTimeout(timer); resolve(value); };
    socket.once(name, receive);
  });
  let clock: jest.SpyInstance | undefined;
  try {
    const connecting = event('connect');
    socket.connect();
    await connecting;
    const joining = event<{ player: Player }>('game_joined');
    socket.emit('join_game', {
      id: 'buff-socket', displayName: 'Buff Socket', class: PlayerClass.MOCHI, position: { x: 5, y: 5 },
    });
    const joined = await joining;
    const player = room.getPlayers().find(candidate => candidate.id === joined.player.id)!;
    const x = player.position.x < world.grid[0].length - 1 ? player.position.x + 1 : player.position.x - 1;
    world.buildings.push({
      id: 'socket-buff-landmark', name: 'Socket Landmark', type: BuildingType.SHOP, emoji: '🏪',
      description: 'Fixture', position: { x, y: player.position.y }, size: { width: 1, height: 1 },
      isAccessible: false, spawnChance: 1, terrainPreference: [BiomeType.PLAIN], providesBuff: Buff.DamageBoost,
    });
    clock = jest.spyOn(Date, 'now');
    const base = world.lastResetTime;
    clock.mockReturnValue(base);
    const response = event<{ success: boolean }>('command_result');
    socket.emit('player_command', { type: 'search_nearby', playerId: player.id, data: {} });
    expect(await response).toMatchObject({ success: true });
    const buffDelta = new Promise<GameStateDelta[]>((resolve, reject) => {
      const timer = setTimeout(() => {
        socket.off('game_state_delta', receive);
        reject(Error('Missing buff delta'));
      }, 2000);
      const receive = (deltas: GameStateDelta[]) => {
        const published = deltas.find(delta => delta.type === 'players')?.data
          .find(candidate => candidate.id === player.id);
        if (!published?.buffs?.length) return;
        clearTimeout(timer);
        socket.off('game_state_delta', receive);
        resolve(deltas);
      };
      socket.on('game_state_delta', receive);
    });
    clock.mockReturnValue(base + 6000);
    room.update();
    server.broadcastGameDeltas();
    const deltas = await buffDelta;
    const published = deltas.find(delta => delta.type === 'players')?.data
      .find(candidate => candidate.id === player.id);
    expect(published?.buffs).toEqual([{
      type: Buff.DamageBoost,
      strength: 4,
      durationMs: 30000,
      expiresAt: base + 36000,
    }]);
  } finally {
    clock?.mockRestore();
    socket.disconnect();
    server.shutdown();
    await new Promise<void>(resolve => http.close(() => resolve()));
  }
}, 10000);
