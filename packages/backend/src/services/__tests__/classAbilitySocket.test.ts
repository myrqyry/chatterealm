import { createServer } from 'node:http';
import { once } from 'node:events';
import { AddressInfo } from 'node:net';
import { io } from 'socket.io-client';
import { BiomeType, ClassAbilityId, PlayerClass, type GameStateDelta, type Player } from '@chatterealm/shared';
import { WebSocketServer } from '../webSocketServer';
import { gameService } from '../GameService';
import { createMockNpc } from '../../testUtils/mockGameWorld';

test('browser ability commands publish damage and cooldown deltas', async () => {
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
      id: 'ability-socket', displayName: 'Ability Socket', class: PlayerClass.MOCHI, position: { x: 5, y: 5 },
    });
    const joined = await joining;
    const player = room.getPlayers().find(candidate => candidate.id === joined.player.id)!;
    player.stats = { hp: 120, maxHp: 120, attack: 20, defense: 10, speed: 8 };
    const x = player.position.x < world.grid[0].length - 1 ? player.position.x + 1 : player.position.x - 1;
    const npc = createMockNpc('ability-npc', 'Ability NPC', { x, y: player.position.y });
    npc.stats = { hp: 500, maxHp: 500, attack: 1, defense: 4, speed: 1 };
    world.npcs.push(npc);
    clock = jest.spyOn(Date, 'now');
    const base = world.lastResetTime;
    clock.mockReturnValue(base);
    const response = event<{ success: boolean; message: string }>('command_result');
    const deltaPromise = new Promise<GameStateDelta[]>((resolve, reject) => {
      const timer = setTimeout(() => {
        socket.off('game_state_delta', receive);
        reject(Error('Missing ability delta'));
      }, 2000);
      const receive = (deltas: GameStateDelta[]) => {
        const published = deltas.find(delta => delta.type === 'players')?.data
          .find(candidate => candidate.id === player.id);
        if (!published?.abilityCooldowns?.length) return;
        clearTimeout(timer);
        socket.off('game_state_delta', receive);
        resolve(deltas);
      };
      socket.on('game_state_delta', receive);
    });
    socket.emit('player_command', {
      type: 'ability', playerId: player.id,
      data: { abilityId: ClassAbilityId.PlushBash, targetId: npc.id },
    });
    const [result, deltas] = await Promise.all([response, deltaPromise]);
    expect(result).toMatchObject({ success: true, message: expect.stringContaining('Plush Bash') });
    const published = deltas.find(delta => delta.type === 'players')?.data
      .find(candidate => candidate.id === player.id);
    expect(published?.abilityCooldowns).toEqual([
      { id: ClassAbilityId.PlushBash, readyAt: base + 8000 },
    ]);
    const publishedNpc = deltas.find(delta => delta.type === 'npcs')?.data
      .find(candidate => candidate.id === npc.id);
    expect(publishedNpc?.stats.hp).toBe(476);
  } finally {
    clock?.mockRestore();
    socket.disconnect();
    server.shutdown();
    await new Promise<void>(resolve => http.close(() => resolve()));
  }
}, 10000);
