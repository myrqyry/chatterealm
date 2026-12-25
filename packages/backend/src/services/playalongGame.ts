import { createHash } from 'node:crypto';
import { PlayerClass, sanitizeAvatarPayload } from '@chatterealm/shared';
import { GameRoom } from '../models/GameRoom';
import { roomParticipant, ROOM_ACTIONS } from './roomParticipant';

export interface PlayalongViewer {
  channel_id: string;
  opaque_user_id: string;
  role: string;
}

export interface PlayalongActionExtra {
  avatar?: string;
  class?: string;
}

export const PLAYALONG_ACTIONS = ROOM_ACTIONS;

const VALID_CLASSES = new Set<string>(Object.values(PlayerClass));

function normalizeExtra(extra?: PlayalongActionExtra): Record<string, unknown> | undefined {
  if (!extra) return undefined;
  const out: Record<string, unknown> = {};
  if (typeof extra.class === 'string') {
    const lowered = extra.class.trim().toLowerCase();
    if (VALID_CLASSES.has(lowered)) out.class = lowered;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeAvatar(avatar?: string): string | undefined {
  if (typeof avatar !== 'string' || !avatar.trim()) return undefined;
  return sanitizeAvatarPayload(avatar);
}

/** Authoritative room adapter for Playalong EBS; identity comes only from verified JWT claims. */
export function createPlayalongGame(room: GameRoom, channelId: string) {
  if (!/^\d{1,24}$/.test(channelId)) throw Error('Invalid game channel');
  let roomStopped = false;
  const activeViewers = new Set<string>();

  const allowed = (viewer: PlayalongViewer) =>
    !roomStopped &&
    viewer.channel_id === channelId &&
    typeof viewer.opaque_user_id === 'string' &&
    viewer.opaque_user_id.startsWith('U');

  const viewerPlayerId = (viewer: PlayalongViewer) =>
    'playalong:' + createHash('sha256')
      .update(viewer.channel_id + ':' + viewer.opaque_user_id).digest('hex').slice(0, 32);

  const participant = (viewer: PlayalongViewer) => {
    const id = viewerPlayerId(viewer);
    activeViewers.add(id);
    return roomParticipant(room, id, 'Viewer ' + id.slice(-5));
  };

  const unavailable = (message = 'Log in to participate') => ({
    accepting: false,
    phase: room.getGameState().phase,
    viewers: room.getPlayers().length,
    player: null,
    canAct: false,
    round: room.getGameState().round,
    message,
  });

  return {
    roomStatus: () => ({
      accepting: !roomStopped,
      reason: roomStopped ? 'room_stopped' : 'active',
      activeViewers: activeViewers.size,
    }),
    onRoomStopped: () => {
      roomStopped = true;
      for (const id of activeViewers) {
        room.toggleWander(id, true);
      }
      activeViewers.clear();
    },
    releaseViewer: (viewer: PlayalongViewer) => {
      const id = viewerPlayerId(viewer);
      activeViewers.delete(id);
      const existing = room.getPlayers().find(p => p.id === id);
      if (existing) {
        existing.connected = false;
        existing.lastActive = Date.now();
      }
      room.toggleWander(id, true);
    },
    state: (viewer: PlayalongViewer) => {
      if (roomStopped) return unavailable('Room stopped');
      return allowed(viewer) ? participant(viewer).state() : unavailable();
    },
    action: (viewer: PlayalongViewer, command: string, extra?: PlayalongActionExtra) => {
      if (roomStopped) return unavailable('Room stopped');
      if (!allowed(viewer)) return unavailable();
      const avatar = sanitizeAvatar(extra?.avatar);
      const extraData = normalizeExtra(extra);
      return participant(viewer).action(command, avatar, extraData);
    },
  };
}
