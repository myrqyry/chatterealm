import { createServer } from 'node:http';
import { once } from 'node:events';
import { AddressInfo } from 'node:net';
import { io, Socket } from 'socket.io-client';
import { WebSocketServer } from '../webSocketServer';
import { gameService } from '../GameService';

type JoinReceipt = { kind: 'joined'; playerId: string } | { kind: 'rejected'; message: string };

function requestJoin(socket: Socket, id: string): Promise<JoinReceipt> {
  return new Promise((resolve, reject) => {
    function cleanup() {
      clearTimeout(timer);
      socket.off('game_joined', joined);
      socket.off('error', rejected);
      socket.off('disconnect', disconnected);
    }
    const joined = ({ player }: { player: { id: string } }) => {
      cleanup();
      resolve({ kind: 'joined', playerId: player.id });
    };
    const rejected = ({ message }: { message: string }) => {
      cleanup();
      resolve({ kind: 'rejected', message });
    };
    const disconnected = () => {
      cleanup();
      reject(new Error('Socket disconnected before join receipt'));
    };
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error('Timed out waiting for join receipt: ' + id));
    }, 3000);
    socket.once('game_joined', joined);
    socket.once('error', rejected);
    socket.once('disconnect', disconnected);
    socket.emit('join_game', { id, displayName: 'Race Player' });
  });
}

test('concurrent joins for the same player reserve one slot and reject the other sockets', async () => {
  const http = createServer();
  const server = new WebSocketServer(http);
  const clients: Socket[] = [];
  let releaseRoom!: () => void;
  const roomGate = new Promise<void>(resolve => { releaseRoom = resolve; });
  let markPending!: () => void;
  const pending = new Promise<void>(resolve => { markPending = resolve; });
  const create = gameService.createRoom.bind(gameService);
  const pauseFirstJoin = jest.spyOn(gameService, 'createRoom').mockImplementationOnce(async id => {
    markPending();
    await roomGate;
    return create(id);
  });
  try {
    http.listen(0, '127.0.0.1');
    await once(http, 'listening');
    const url = 'http://127.0.0.1:' + (http.address() as AddressInfo).port;
    await Promise.all(Array.from({ length: 5 }, async () => {
      const socket = io(url, {
        autoConnect: false, timeout: 2000, transports: ['websocket'], reconnection: false, forceNew: true
      });
      clients.push(socket);
      await new Promise<void>((resolve, reject) => {
        socket.once('connect', () => { socket.off('connect_error', reject); resolve(); });
        socket.once('connect_error', reject);
        socket.connect();
      });
    }));
    const [owner, ...challengers] = clients;
    const winner = requestJoin(owner, 'race-player');
    // Attach both promise handlers before releasing the transaction so a timed-out
    // owner reports a test failure, not an unhandled rejection.
    try {
      await Promise.race([pending, winner.then(() => { throw new Error('Join did not pause'); })]);
      const losers = await Promise.all(challengers.map(socket => requestJoin(socket, 'race-player')));
      expect(losers).toEqual(Array(4).fill({ kind: 'rejected', message: 'Join already in progress' }));
    } finally { releaseRoom(); }
    expect(await winner).toEqual({ kind: 'joined', playerId: 'race-player' });
    expect(await requestJoin(owner, 'another-character'))
      .toEqual({ kind: 'rejected', message: 'Socket has already joined a player' });
    expect(await requestJoin(challengers[0], 'race-player'))
      .toEqual({ kind: 'rejected', message: 'Player already connected from another session' });
    expect(gameService.getRoom('main_room')?.getPlayers().map(player => player.id)).toEqual(['race-player']);
  } finally {
    releaseRoom();
    pauseFirstJoin.mockRestore();
    clients.forEach(socket => socket.disconnect());
    server.shutdown();
    await new Promise<void>(resolve => { void server.getIO().close(() => resolve()); });
  }
}, 10000);
