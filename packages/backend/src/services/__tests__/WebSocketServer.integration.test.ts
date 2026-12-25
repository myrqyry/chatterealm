import { createServer } from 'http';
import { AddressInfo } from 'net';
import { io, Socket } from 'socket.io-client';
import { applyGameStateDeltas, GAME_CONFIG, GameStateDelta, GameWorld, PlayerClass } from '@chatterealm/shared';
import { WebSocketServer } from '../webSocketServer';
import { gameService } from '../GameService';

describe('WebSocketServer world synchronization', () => {
  it('keeps two viewers synchronized through contraction, rebirth, and a late join', async () => {
    const httpServer = createServer();
    const server = new WebSocketServer(httpServer);
    // This test advances the room explicitly with a synthetic clock.
    // Do not let the real interval mutate state between those checkpoints.
    server['stopGameLoop']();
    const clients: Socket[] = [];
    let clock: jest.SpyInstance | undefined;
    try {
      await new Promise<void>(resolve => httpServer.listen(0, '127.0.0.1', resolve));
      const port = (httpServer.address() as AddressInfo).port;
      const join = async (id: string) => {
        const socket = io(`http://127.0.0.1:${port}`, { transports: ['websocket'], reconnection: false });
        clients.push(socket);
        return new Promise<{socket: Socket; state: GameWorld; patchPackets: number}>((resolve, reject) => {
          socket.once('connect_error', reject);
          socket.once('error', reject);
          socket.once('game_joined', (data: { gameWorld: GameWorld }) => {
            const viewer = {socket,state:data.gameWorld,patchPackets:0};
            // Attach synchronously before the next packet in this batch.
            socket.on('game_state_delta', (deltas: GameStateDelta[]) => {
              viewer.state = applyGameStateDeltas(viewer.state, deltas);
              if (deltas.some(delta => delta.type === 'grid_patch')) viewer.patchPackets++;
            });
            resolve(viewer);
          });
          socket.once('connect', () => socket.emit('join_game', {
            id, displayName: id, class: PlayerClass.MOCHI
          }));
        });
      };
      const a = await join('viewer-a');
      const b = await join('viewer-b');
      const room = gameService.getRoom('main_room')!;
      const world = room.getGameState();
      const broadcast = async (viewers: typeof a[]) => {
        const expected = JSON.parse(JSON.stringify({...world,rebirth:world.rebirth??null})) as GameWorld;
        server.broadcastGameDeltas();
        // The next packet may be a join delta already in flight. Wait for
        // convergence to the authoritative snapshot, not packet arrival.
        for (let attempt = 0; attempt < 200; attempt++) {
          try {
            for (const viewer of viewers) expect({...viewer.state,rebirth:viewer.state.rebirth??null}).toEqual(expected);
            return;
          } catch (error) {
            if (attempt === 199) throw error;
            await new Promise<void>(resolve => setTimeout(resolve, 10));
          }
        }
      };

      await broadcast([a, b]);
      expect(a.state.players.map(p => p.id)).toEqual(['viewer-a', 'viewer-b']);
      const before = a.state.grid.map(row => row.map(tile => tile.type));
      let now = world.lastResetTime + GAME_CONFIG.cataclysmDuration;
      clock = jest.spyOn(Date, 'now').mockImplementation(() => now);
      room.update();
      await broadcast([a, b]);
      expect(a.state.phase).toBe('cataclysm');
      expect(b.state.cataclysmCircle).toEqual(a.state.cataclysmCircle);
      now += GAME_CONFIG.cataclysmDuration;
      room.update();
      await broadcast([a, b]);
      expect(a.state.phase).toBe('rebirth');
      now += 3000;
      room.update();
      await broadcast([a, b]);
      expect(a.state.rebirth?.revealedCells).toBeGreaterThan(0);
      expect(a.patchPackets).toBe(1);
      expect(b.patchPackets).toBe(1);
      expect(a.state.grid).toEqual(b.state.grid);
      const late = await join('late-viewer');
      expect(late.state.grid).toEqual(a.state.grid);
      expect(late.state.rebirth).toEqual(a.state.rebirth);
      now += 12000;
      room.update();
      await broadcast([a, b, late]);
      for (const viewer of [a, b, late]) {
        expect(viewer.state.phase).toBe('exploration');
        expect(viewer.state.rebirth).toBeNull();
        expect(viewer.state.grid).toEqual(world.grid);
        expect(viewer.state.grid.map(row => row.map(tile => tile.type))).not.toEqual(before);
        expect(viewer.state.players.map(p => p.id)).toEqual(['viewer-a', 'viewer-b', 'late-viewer']);
      }
    } finally {
      clock?.mockRestore();
      clients.forEach(socket => socket.disconnect());
      server.shutdown();
      httpServer.close();
    }
  }, 10000);
});
