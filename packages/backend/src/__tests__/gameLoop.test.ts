import { WebSocketServer } from '../services/webSocketServer';
import { createServer } from 'node:http';

describe('Game loop timing and cleanup', () => {
  let server: WebSocketServer;

  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
    server = new WebSocketServer(createServer());
  });

  afterEach(async () => {
    try {
      server.shutdown();
      expect(jest.getTimerCount()).toBe(0);
      await new Promise<void>(resolve => { void server.getIO().close(() => resolve()); });
    } finally {
      jest.useRealTimers();
    }
  });

  test('an empty room reduces the game-loop cadence to one update per ten seconds', () => {
    expect(server.getPlayerCount()).toBe(0);
    expect(server.getGameLoopStats().totalUpdates).toBe(0);
    jest.advanceTimersByTime(1000);
    expect(server.getGameLoopStats().totalUpdates).toBe(1);
    jest.advanceTimersByTime(9999);
    expect(server.getGameLoopStats().totalUpdates).toBe(1);
    jest.advanceTimersByTime(1);
    expect(server.getGameLoopStats().totalUpdates).toBe(2);
  });

  test('the scheduled cleanup removes a stale client and its session mapping', () => {
    server['connectedClients'].set('expired', {
      playerId: 'stale-player', socketId: 'expired', connectedAt: Date.now() - 70000
    });
    server['playerSockets'].set('stale-player', 'expired');
    expect(server.getPlayerCount()).toBe(1);
    expect(server.isPlayerOnline('stale-player')).toBe(true);
    jest.advanceTimersByTime(29999);
    expect(server.getPlayerCount()).toBe(1);
    jest.advanceTimersByTime(1);
    expect(server.getPlayerCount()).toBe(0);
    expect(server.isPlayerOnline('stale-player')).toBe(false);
  });

  test('rejects missing environment configuration', () => {
    const original = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = 'test';
      expect(() => server.validateEnvironment()).not.toThrow();
      delete process.env.NODE_ENV;
      expect(() => server.validateEnvironment()).toThrow();
    } finally {
      if (original === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = original;
    }
  });
});
