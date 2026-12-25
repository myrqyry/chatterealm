import type { Server } from 'node:http';
import { resolve } from 'node:path';
import { createPlayalongGame, PLAYALONG_ACTIONS, type PlayalongViewer } from './playalongGame';
import { gameService } from './GameService';

export interface PlayalongEbsOptions {
  starterRoot: string;
  channelId: string;
  clientId: string;
  secret: string;
  port: number;
  host: string;
  hosted?: boolean;
  publicOrigin?: string;
  maxActionsPerMinute?: number;
  onMutation?: () => void;
}

export interface PlayalongEbsHandle {
  server: Server;
  close: () => void;
  onRoomStopped: () => void;
  releaseViewer: (viewer: PlayalongViewer) => void;
}

function createRateLimiter(maxPerMinute: number) {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  return (key: string, now = Date.now()): boolean => {
    const entry = buckets.get(key);
    if (!entry || now >= entry.resetAt) {
      buckets.set(key, { count: 1, resetAt: now + 60_000 });
      return true;
    }
    if (entry.count >= maxPerMinute) return false;
    entry.count += 1;
    return true;
  };
}

/** Shared EBS server factory for both loopback playtest and explicitly opted-in hosted deployments. */
export async function createPlayalongEbsServer(options: PlayalongEbsOptions): Promise<PlayalongEbsHandle> {
  const { starterRoot, channelId, clientId, secret, port, host, hosted = false, publicOrigin, maxActionsPerMinute = 60, onMutation = () => {} } = options;
  if (!/^\d{1,24}$/.test(channelId) || !clientId || !secret || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw Error('Invalid Playalong EBS configuration');
  }
  if (hosted) {
    if (!publicOrigin || !publicOrigin.startsWith('https://')) {
      throw Error('Hosted Playalong EBS requires an https:// publicOrigin');
    }
  } else if (host !== '127.0.0.1' && host !== 'localhost') {
    throw Error('Loopback Playalong EBS must bind to 127.0.0.1 or localhost');
  }

  // Node 24 supports require() of these synchronous ESM modules. Reuse the
  // starter's verifier and HTTP boundary rather than implementing them twice.
  const root = resolve(starterRoot);
  const { decodeExtensionKey } = require(resolve(root, 'src/server/auth.mjs'));
  const { createBackend } = require(resolve(root, 'src/server/backend.mjs'));
  const key = decodeExtensionKey(secret);
  const room = await gameService.createRoom('main_room');
  const game = createPlayalongGame(room, channelId);
  const allowAction = createRateLimiter(maxActionsPerMinute);

  const server: Server = createBackend({
    key,
    clientId,
    channelId,
    actionIds: [...PLAYALONG_ACTIONS],
    ...(hosted && publicOrigin ? { allowedOrigins: [publicOrigin] } : {}),
    game: {
      state: (viewer: PlayalongViewer) => game.state(viewer),
      action: (viewer: PlayalongViewer, command: string) => {
        const bucketKey = `${viewer.channel_id}:${viewer.opaque_user_id}`;
        if (!allowAction(bucketKey)) {
          return {
            accepting: true,
            phase: room.getGameState().phase,
            viewers: room.getPlayers().length,
            player: null,
            canAct: false,
            round: room.getGameState().round,
            message: 'Rate limit exceeded',
          };
        }
        const result = game.action(viewer, command);
        if (result && result.accepting !== false && result.message !== 'Rate limit exceeded') {
          onMutation();
        }
        return result;
      },
    },
  });

  await new Promise<void>((resolveListen, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      server.removeListener('error', reject);
      resolveListen();
    });
  });

  return {
    server,
    onRoomStopped: () => {
      game.onRoomStopped();
      onMutation();
    },
    releaseViewer: (viewer: PlayalongViewer) => {
      game.releaseViewer(viewer);
    },
    close: () => {
      game.onRoomStopped();
      server.close();
    },
  };
}

/** Explicitly opt-in loopback reference integration. */
export async function startPlayalongLocal(env: NodeJS.ProcessEnv = process.env, onMutation: () => void = () => {}): Promise<Server | undefined> {
  if (!env.PLAYALONG_STARTER_ROOT) return;
  const hosted = env.PLAYALONG_HOSTED_EBS === '1';
  if (!hosted && env.NODE_ENV === 'production') {
    throw Error('Playalong local adapter is development-only without PLAYALONG_HOSTED_EBS=1');
  }
  const channelId = env.PLAYALONG_CHANNEL_ID ?? '';
  const clientId = env.PLAYALONG_EXTENSION_CLIENT_ID ?? '';
  const secret = env.PLAYALONG_EXTENSION_SECRET ?? '';
  const port = Number(env.PLAYALONG_PORT ?? 4181);
  const host = hosted ? (env.PLAYALONG_BIND_HOST ?? '127.0.0.1') : '127.0.0.1';
  const handle = await createPlayalongEbsServer({
    starterRoot: env.PLAYALONG_STARTER_ROOT,
    channelId,
    clientId,
    secret,
    port,
    host,
    hosted,
    publicOrigin: env.PLAYALONG_PUBLIC_ORIGIN,
    onMutation,
  });
  return handle.server;
}
