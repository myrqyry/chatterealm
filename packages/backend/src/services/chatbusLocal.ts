import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createChatbusGame, type ChatPlatform } from './chatbusGame';
import { gameService } from './GameService';

interface Connection { close(): void }
export interface ChatbusObserver {
  onStateChange?: (target: {platform:ChatPlatform;channel:string},state:string)=>void;
  onCommand?: ()=>void;
  accepting?: ()=>boolean;
  onError?: ()=>void;
}
interface SourceOptions {
  platform: ChatPlatform;
  channel: string;
  onEvent: (event: Parameters<ReturnType<typeof createChatbusGame>['handle']>[0]) => void;
  onStateChange: (state: string) => void;
  onError: (error: Error) => void;
}
export interface ChatbusModule {
  createBrowserChatSource(): { connect(options: SourceOptions): Connection };
}
export type ChatbusLoader = (path: string) => Promise<ChatbusModule> | ChatbusModule;

// Preserve native ESM import() under TypeScript's CommonJS emit (avoids Node-24-only require(esm)).
const nativeDynamicImport = new Function(
  'specifier',
  'return import(specifier);'
) as (specifier: string) => Promise<unknown>;

const defaultLoadChatbus: ChatbusLoader = async (modulePath: string) => {
  const mod = await nativeDynamicImport(pathToFileURL(modulePath).href);
  return mod as ChatbusModule;
};

/**
 * Own the installed read-only Chatbus source in the existing local game process.
 *
 * Environment variables (development-only; rejected when `NODE_ENV=production`):
 * - `CHATBUS_MODULE`: absolute path to a built Chatbus `.mjs` bundle (e.g. `.../chatbus/dist-browser/chatbus.mjs`).
 * - `CHATBUS_CHANNELS`: comma-separated list of `twitch:<name>` or `kick:<name>` targets (1–4 unique channels).
 *
 * Strictly receive-only (zero outgoing chat). Live messages drive viewer actions and `!vote <theme>`
 * (`valley|frostfall|dunes|marsh|ruins|blight`); live community events (`raid`, `subscription`,
 * `gift-subscription`, `cheer`, `donation`) trigger bounded, rate-limited celebrations.
 */
export async function startChatbusLocal(
  env: NodeJS.ProcessEnv = process.env,
  load: ChatbusLoader = defaultLoadChatbus,
  observer: ChatbusObserver = {}
): Promise<Connection | undefined> {
  if (!env.CHATBUS_MODULE && !env.CHATBUS_CHANNELS) return;
  if (env.NODE_ENV === 'production') throw Error('Chatbus local adapter is development-only');
  const path = env.CHATBUS_MODULE;
  if (!path || !isAbsolute(path) || !path.endsWith('.mjs') || !env.CHATBUS_CHANNELS) {
    throw Error('Configure an absolute Chatbus module path and explicit channels');
  }
  const targets = env.CHATBUS_CHANNELS.split(',').map(value => {
    const match = /^(twitch|kick):([a-z0-9_-]{1,50})$/i.exec(value.trim());
    if (!match) throw Error('Invalid Chatbus channel; use twitch:name or kick:name');
    return { platform: match[1].toLowerCase() as ChatPlatform, channel: match[2].toLowerCase() };
  });
  if (targets.length > 4 || new Set(targets.map(t => t.platform + ':' + t.channel)).size !== targets.length) {
    throw Error('Invalid Chatbus channel count or duplicate channel');
  }
  const loaded = await load(path);
  const source = loaded.createBrowserChatSource();
  const room = await gameService.createRoom('main_room');
  const connections: Connection[] = [];
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    for (const connection of connections.splice(0)) connection.close();
  };
  try {
    for (const target of targets) {
      const adapter = createChatbusGame(room, target);
      connections.push(source.connect({
        ...target,
        onEvent: event => { if (!closed && (observer.accepting?.() ?? true) && adapter.handle(event)) observer.onCommand?.(); },
        onStateChange: state => { if (!closed) { console.log('Chatbus ' + target.platform + ':' + target.channel + ' ' + state); observer.onStateChange?.(target,state); } },
        onError: () => { if (!closed) { console.warn('Chatbus ' + target.platform + ' transport reported an error'); observer.onError?.(); } }
      }));
    }
    return { close };
  } catch (error) {
    close();
    throw error;
  }
}
