import { isAbsolute } from 'node:path';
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
interface ChatbusModule {
  createBrowserChatSource(): { connect(options: SourceOptions): Connection };
}

/** Own the installed read-only Chatbus source in the existing local game process. */
export async function startChatbusLocal(
  env: NodeJS.ProcessEnv = process.env,
  load: (path: string) => ChatbusModule = path => require(path),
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
  const source = load(path).createBrowserChatSource();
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
