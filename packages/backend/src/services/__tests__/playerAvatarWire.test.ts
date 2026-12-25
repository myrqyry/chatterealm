import { createServer } from 'node:http';
import { once } from 'node:events';
import { AddressInfo } from 'node:net';
import { io, Socket } from 'socket.io-client';
import { applyGameStateDeltas, COMPACT_PLAYER_AVATARS, type GameStateDelta, type GameWorld } from '@chatterealm/shared';
import { createMockPlayer } from '../../testUtils/mockGameWorld';
import { gameService } from '../GameService';
import { WebSocketServer } from '../webSocketServer';

const svg = (id: number) => '<svg xmlns="http://www.w3.org/2000/svg" id="avatar-' + id +
  '" width="8" height="8"><!--' + 'x'.repeat(510000) + '--><rect width="8" height="8"/></svg>';

test('large avatars stay on initial snapshots but not ordinary opted-in roster deltas', async () => {
  const http = createServer();
  const server = new WebSocketServer(http);
  server['stopGameLoop']();
  const sockets: Socket[] = [];
  try {
    http.listen(0, '127.0.0.1');
    await once(http, 'listening');
    const origin = 'http://127.0.0.1:' + (http.address() as AddressInfo).port;
    const room = await gameService.createRoom('main_room');
    const world = room.getGameState();
    for (let n = 0; n < 8; n++) {
      room.addPlayer({...createMockPlayer('art-' + n, 'Artist ' + n, {x:n+1,y:2}), avatar:svg(n)});
    }
    server.broadcastGameDeltas(); // Establish the already-broadcast authoritative roster.

    async function connect(compact: boolean, id?: string) {
      const socket = io(origin + (id ? '' : '/spectate'), {
        autoConnect:false, forceNew:true, reconnection:false, transports:['websocket'],
        ...(compact ? {auth:{[COMPACT_PLAYER_AVATARS]:true}} : {})
      });
      sockets.push(socket);
      const client = {socket, world: null as GameWorld | null};
      const ready = new Promise<void>((resolve, reject) => {
        socket.once('connect_error', reject);
        if (id) {
          socket.once('connect', () => socket.emit('join_game', {id, displayName:'Player'}));
          socket.once('game_joined', ({gameWorld}: {gameWorld:GameWorld}) => {
            client.world=gameWorld; resolve();
          });
        } else {
          socket.once('world_snapshot', (state:GameWorld) => {client.world=state; resolve();});
        }
        socket.on('game_state_delta', (deltas:GameStateDelta[]) => {
          if (client.world) client.world=applyGameStateDeltas(client.world, deltas);
        });
      });
      socket.connect();
      await ready;
      return client;
    }

    const [modern, legacy] = await Promise.all([connect(true), connect(false)]);
    const playerClient = await connect(true, 'compact-player');
    for (const client of [modern,legacy,playerClient]) {
      expect(client.world?.players.find(p => p.id === 'art-0')?.avatar).toBe(svg(0));
    }
    const artist = world.players.find(p => p.id==='art-0')!;
    const nextHp = artist.stats.hp - 1;
    function nextPacket(socket:Socket, condition:(deltas:GameStateDelta[])=>boolean) {
      return new Promise<GameStateDelta[]>((resolve, reject) => {
        const onPacket = (deltas:GameStateDelta[]) => {
          if (!condition(deltas)) return;
          clearTimeout(timeout); socket.off('game_state_delta', onPacket); resolve(deltas);
        };
        const timeout = setTimeout(() => {
          socket.off('game_state_delta', onPacket);
          reject(new Error('Expected roster packet'));
        }, 5000);
        socket.on('game_state_delta', onPacket);
      });
    }
    const hasNewHp = (deltas:GameStateDelta[]) => deltas.some(d => d.type==='players' &&
      d.data.some(p => p.id==='art-0' && p.stats.hp===nextHp));
    const update = [modern, legacy, playerClient].map(c => nextPacket(c.socket, hasNewHp));
    artist.stats.hp=nextHp;
    server.broadcastGameDeltas();
    const [spectatorWire, legacyWire, playerWire]=await Promise.all(update);
    expect(spectatorWire).toEqual(playerWire);
    const sent = spectatorWire.find(d => d.type==='players');
    expect(sent?.compact).toBe(true);
    expect(sent?.data.find(p => p.id==='art-0')).not.toHaveProperty('avatar');
    expect(legacyWire.find(d => d.type==='players')?.data.find(p => p.id==='art-0')?.avatar).toBe(svg(0));
    const bytes = (packet:GameStateDelta[]) => Buffer.byteLength(JSON.stringify(packet));
    expect(bytes(legacyWire)).toBeGreaterThan(4000000);
    expect(bytes(spectatorWire)).toBeLessThan(10000);
    for (const client of [modern,legacy,playerClient]) {
      expect(client.world?.players.find(p => p.id==='art-0')).toMatchObject({avatar:svg(0),stats:{hp:nextHp}});
    }
    console.info('One-HP roster delta bytes (legacy/compact):',bytes(legacyWire),bytes(spectatorWire));

    const replacement = svg(100);
    const changed = nextPacket(modern.socket, deltas => deltas.some(d => d.type==='players' &&
      d.data.some(p => p.id==='art-0' && p.avatar===replacement)));
    artist.avatar=replacement;
    server.broadcastGameDeltas();
    await changed;
    expect(modern.world?.players.find(p => p.id==='art-0')?.avatar).toBe(replacement);

    modern.socket.disconnect();
    const reconnected = await connect(true);
    expect(reconnected.world?.players.find(p => p.id==='art-0')?.avatar).toBe(replacement);
    const removal = nextPacket(reconnected.socket, deltas => deltas.some(d => d.type==='players' &&
      !d.data.some(p => p.id==='art-0')));
    room.removePlayer('art-0');
    server.broadcastGameDeltas();
    await removal;
    expect(reconnected.world?.players.some(p => p.id==='art-0')).toBe(false);
  } finally {
    sockets.forEach(socket => socket.disconnect());
    server.shutdown();
    await new Promise<void>(resolve => { void server.getIO().close(() => resolve()); });
  }
}, 15000);
