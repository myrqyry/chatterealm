import { once } from 'node:events';
import { AddressInfo } from 'node:net';
import request from 'supertest';
import { io, Socket } from 'socket.io-client';
import { httpServer, startServer, stopServer } from '../index';

test('HTTP and WebSocket start without Twitch, then close together', async () => {
  let socket: Socket | undefined;
  let stopped = false;
  try {
    // Importing the HTTP app must not implicitly launch timers or a provider.
    expect(httpServer.listenerCount('upgrade')).toBe(0);
    await startServer();
    httpServer.listen(0, '127.0.0.1');
    await once(httpServer, 'listening');
    const port = (httpServer.address() as AddressInfo).port;
    socket = io('http://127.0.0.1:' + port, {
      autoConnect: false, timeout: 2000, reconnection: false, transports: ['websocket']
    });
    const client = socket;
    await new Promise<void>((resolve, reject) => {
      client.once('connect', resolve);
      client.once('connect_error', reject);
      client.connect();
    });
    await request(httpServer).get('/').expect(200).expect(({ body }) => expect(body.status).toBe('ok'));
    const playerId = '00000000-0000-4000-8000-000000000001';
    await request(httpServer).post('/api/game/command')
      .send({ playerId, command: 'not-a-command' }).expect(200)
      .expect({ success: false, message: 'Unknown command' });
    await request(httpServer).post('/api/game/command')
      .send({ playerId, command: 'move', args: ['', '0'] }).expect(200)
      .expect({ success: false, message: 'move requires two integer coordinates' });
    await request(httpServer).post('/api/game/command')
      .send({ playerId, command: 'move', args: ['0', '0'] }).expect(200)
      .expect(({ body }) => expect(body.success).toBe(false));
    const disconnect = new Promise<void>(resolve => client.once('disconnect', () => resolve()));
    await stopServer();
    stopped = true;
    await disconnect;
    expect(httpServer.listening).toBe(false);
    expect(client.connected).toBe(false);
  } finally {
    socket?.disconnect();
    if (!stopped) await stopServer();
  }
});
