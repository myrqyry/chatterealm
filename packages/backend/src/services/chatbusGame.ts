/// <reference lib="es2022.intl" />
import { createHash } from 'node:crypto';
import { twitchAvatarRef, type RegionThemeId } from '@chatterealm/shared';
import { GameRoom, type CommunityEventKind } from '../models/GameRoom';
import { roomParticipant } from './roomParticipant';
import { resolveViewerAlias, type RoomAction } from './actionRegistry';
import { REGION_THEME_IDS } from './regionPlan';

export type ChatPlatform = 'twitch' | 'kick';
export interface ChatRoomOptions {
  platform: ChatPlatform;
  channel: string;
  clock?: () => number;
}
// Narrow structural subset of Chatbus's normalized ChatEvent. Never ingest
// arbitrary browser-supplied events: only the configured server-owned source.
interface ChatEventUser {
  id?: string;
  platform: string;
  username: string;
  displayName?: string;
}
interface ChatEvent {
  id?: string;
  type: string;
  origin?: string;
  platform: string;
  channelName?: string;
  timestamp: number;
  user?: ChatEventUser;
  data?: Record<string, unknown>;
  message?: {
    id: string; platform: string; channelName?: string; text: string; timestamp: number;
    fragments?: unknown[];
    user: ChatEventUser;
  };
}

const COMMUNITY_EVENT_TYPES = new Set<CommunityEventKind>([
  'raid',
  'subscription',
  'gift-subscription',
  'cheer',
  'donation',
]);
const THEME_SET = new Set<string>(REGION_THEME_IDS);

function sanitizeDisplayName(user: ChatEventUser | undefined): string {
  const raw = String(user?.displayName || user?.username || 'Viewer');
  return raw.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 64) || 'Viewer';
}

function positiveSafeInt(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
    ? value
    : undefined;
}

function extractCommunityAmount(kind: CommunityEventKind, data: Record<string, unknown> | undefined): number | undefined {
  if (!data || typeof data !== 'object') return undefined;
  if (kind === 'raid') return positiveSafeInt(data.viewers) ?? positiveSafeInt(data.count);
  if (kind === 'gift-subscription') return positiveSafeInt(data.count);
  if (kind === 'cheer') return positiveSafeInt(data.bits);
  if (kind === 'donation') {
    const gift = data.kickGift;
    if (gift && typeof gift === 'object') {
      return positiveSafeInt((gift as { amount?: unknown }).amount);
    }
  }
  return undefined;
}

function joinAvatar(token:string,fragments:unknown[]|undefined):string|undefined {
  if (!token) return;
  // Accept exactly one native emote fragment matching the entire argument.
  const matches=(Array.isArray(fragments)?fragments.slice(0,80):[]).filter((f):f is {type:string;text:string;emote:{provider:string;id:string;code:string}}=>{
    if(!f||typeof f!=='object')return false;
    const fragment=f as {type?:string;text?:string;emote?:{provider?:string;id?:string;code?:string}};
    return fragment.type==='emote'&&fragment.text===token&&fragment.emote?.provider==='twitch'&&fragment.emote.code===token;
  });
  if(matches.length===1)return twitchAvatarRef(matches[0].emote.id);
  // Unicode grapheme clusters preserve skin tones, flags and ZWJ emoji.
  if(token.length<=64&&/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(token)&&
      Array.from(new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(token)).length===1)return token;
}
const parseJoinArgs = (raw: string, fragments?:unknown[]): {playerClass?:string;avatar?:string} => {
  const parts = raw.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return {};
  const valid = new Set(["mochi", "bao", "kiko"]);
  const legacy = new Map([["knight", "mochi"], ["rogue", "bao"], ["mage", "kiko"]]);
  const parseClass = (token: string): string | undefined => {
    const low = token.toLowerCase();
    return valid.has(low) ? low : legacy.get(low);
  };
  let playerClass: string | undefined;
  let avatarToken = "";
  if (parts.length === 1) {
    const parsedClass = parseClass(parts[0]);
    if (parsedClass) playerClass = parsedClass;
    else avatarToken = parts[0];
  } else {
    const first = parseClass(parts[0]);
    const last = parseClass(parts[parts.length - 1]);
    if (first) { playerClass = first; avatarToken = parts.slice(1).join(" "); }
    else if (last) { playerClass = last; avatarToken = parts.slice(0, -1).join(" "); }
    else avatarToken = parts.join(" ");
  }
  return { playerClass, avatar: avatarToken ? joinAvatar(avatarToken, fragments) : undefined };
};
type ParsedCommand =
  | { command: RoomAction; playerClass?: string; avatar?: string }
  | { command: 'vote'; theme: RegionThemeId };
const parseCommand = (text: string, fragments?:unknown[]): ParsedCommand | undefined => {
  if (text.length > 80) return;
  const trimmed = text.trim();
  const join=/^!(?:join|spawn)(?:\s+(.+))?$/i.exec(trimmed);
  if(join){const p=parseJoinArgs(join[1]??'',fragments);return {command:'join',playerClass:p.playerClass,avatar:p.avatar};}
  const vote = /^!vote\s+([a-z]+)$/i.exec(trimmed);
  if (vote) {
    const theme = vote[1].toLowerCase();
    if (THEME_SET.has(theme)) return { command: 'vote', theme: theme as RegionThemeId };
    return;
  }
  if (!trimmed.startsWith('!') || /^!\s/.test(trimmed)) return;
  const action = resolveViewerAlias(trimmed.slice(1));
  if (action && action !== 'join') return {command:action};
};

export function createChatbusGame(room: GameRoom, options: ChatRoomOptions) {
  const clock = options.clock ?? Date.now;
  const channel = options.channel.trim().toLowerCase();
  const seen = new Map<string, number>();
  const cooldowns = new Map<string, number>();
  const maxAge = 30000;
  let windowStart = -Infinity, count = 0;
  const prune = (cache: Map<string, number>, now: number, age: number) => {
    for (const [key, at] of cache) { if (now - at < age) break; cache.delete(key); }
  };
  return {
    handle(event: ChatEvent) {
      if (!event || event.origin !== 'live' || event.platform !== options.platform) return null;
      const now = clock();

      if (COMMUNITY_EVENT_TYPES.has(event.type as CommunityEventKind)) {
        const eventChannel = (event.message?.channelName ?? event.channelName)?.toLowerCase();
        const ts = Number.isFinite(event.timestamp) ? event.timestamp : event.message?.timestamp;
        const eventId = typeof event.id === 'string' && event.id && event.id.length <= 256
          ? event.id
          : typeof event.message?.id === 'string' && event.message.id && event.message.id.length <= 256
            ? event.message.id
            : undefined;
        if (eventChannel !== channel || !eventId || ts === undefined || !Number.isFinite(ts) ||
            ts < now - maxAge || ts > now + 5000) return null;
        prune(seen, now, maxAge);
        if (seen.has(eventId) || seen.size >= 4096) return null;
        seen.set(eventId, now);
        const kind = event.type as CommunityEventKind;
        const actor = sanitizeDisplayName(event.user ?? event.message?.user);
        const amount = extractCommunityAmount(kind, event.data);
        const result = room.applyCommunityCelebration(kind, actor, { amount, now });
        return result.success
          ? { ...roomParticipant(room, 'chat:' + options.platform + ':community', actor).state(result.message), celebration: kind, ...result }
          : null;
      }

      if (event.type !== 'message') return null;
      const m = event.message;
      if (!m || m.platform !== options.platform || m.user?.platform !== options.platform ||
          (m.channelName ?? event.channelName)?.toLowerCase() !== channel ||
          !Number.isFinite(m.timestamp) || m.timestamp < now - maxAge || m.timestamp > now + 5000 ||
          typeof m.user.id !== 'string' || !m.user.id || m.user.id.length > 128 ||
          typeof m.id !== 'string' || !m.id || m.id.length > 256 || typeof m.text !== 'string') return null;
      const command = parseCommand(m.text,m.fragments);
      if (!command) return null;
      const id = 'chat:' + options.platform + ':' + createHash('sha256')
        .update(channel + ':' + m.user.id).digest('hex').slice(0, 32);
      prune(seen, now, maxAge);
      prune(cooldowns, now, 750);
      if (seen.has(m.id) || seen.size >= 4096) return null;
      seen.set(m.id, now);
      if (cooldowns.has(id) || cooldowns.size >= 2048) return null;
      if (now - windowStart >= 1000) { windowStart = now; count = 0; }
      if (count >= 20) return null;
      count++;
      cooldowns.set(id, now);
      if (command.command === 'vote') {
        const voteResult = room.voteRegionTheme(id, command.theme);
        return voteResult.success
          ? { ...roomParticipant(room, id, sanitizeDisplayName(m.user)).state(voteResult.message), vote: command.theme, ...voteResult }
          : null;
      }
      const name = sanitizeDisplayName(m.user);
      return roomParticipant(room, id, name).action(command.command,command.avatar,command.playerClass ? { class: command.playerClass } : undefined);
    }
  };
}
