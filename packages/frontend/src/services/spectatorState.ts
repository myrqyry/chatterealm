import { applyGameStateDeltas, isStreamEvent, STREAM_EVENT_BATCH_LIMIT,
  type GameStateDelta, type GameWorld, type StreamEvent } from '@chatterealm/shared';

export interface ObservedStreamEvent { event: StreamEvent; receivedAt: number }

export interface SpectatorState {
  feed: ObservedStreamEvent[];
  lastEvent: number;
  world: GameWorld | null;
  status: 'connecting' | 'live' | 'reconnecting';
}
export type SpectatorEvent =
  | { type: 'connected' }
  | { type: 'disconnected' }
  | { type: 'snapshot'; world: GameWorld }
  | { type: 'delta'; deltas: GameStateDelta[] }
  | { type: 'stream-events'; payload: unknown; receivedAt: number };

export const initialSpectatorState: SpectatorState = { world: null, status: 'connecting', feed: [], lastEvent: 0 };

export function updateSpectatorState(state: SpectatorState, event: SpectatorEvent): SpectatorState {
  switch (event.type) {
    case 'connected': return { ...state, status: state.world ? 'reconnecting' : 'connecting' };
    case 'disconnected': return { ...state, status: 'reconnecting', feed: [] };
    case 'snapshot': return { ...initialSpectatorState, world: event.world, status: 'live' };
    case 'delta': return state.status === 'live' && state.world
      ? { ...state, world: applyGameStateDeltas(state.world, event.deltas) } : state;
    case 'stream-events': {
      if (state.status !== 'live' || !Array.isArray(event.payload) ||
          event.payload.length > STREAM_EVENT_BATCH_LIMIT) return state;
      let lastEvent = state.lastEvent;
      const incoming: ObservedStreamEvent[] = [];
      for (const row of event.payload) {
        if (!isStreamEvent(row) || row.sequence <= lastEvent) continue;
        incoming.push({ event: row, receivedAt: event.receivedAt });
        lastEvent = row.sequence;
      }
      return incoming.length ? { ...state, lastEvent, feed: [...state.feed, ...incoming].slice(-4) } : state;
    }
  }
}
