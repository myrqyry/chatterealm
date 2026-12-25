import { useEffect, useReducer } from 'react';
import { io } from 'socket.io-client';
import { COMPACT_PLAYER_AVATARS, STREAM_EVENT_CHANNEL, type GameStateDelta, type GameWorld } from '@chatterealm/shared';
import { initialSpectatorState, updateSpectatorState } from '../services/spectatorState';
import { isStaticPreviewMode } from '../utils/staticPreview';

export function useLiveSpectator() {
  const [state, dispatch] = useReducer(updateSpectatorState, initialSpectatorState);
  useEffect(() => {
    if (isStaticPreviewMode()) {
      dispatch({ type: 'disconnected' });
      return;
    }
    const base = import.meta.env.VITE_WS_URL || import.meta.env.VITE_BACKEND_URL || '';
    const socket = io(base.replace(/\/+$/, '') + '/spectate', {
      auth: { [COMPACT_PLAYER_AVATARS]: true },
      autoConnect: false, forceNew: true, reconnection: true,
      reconnectionAttempts: Infinity, reconnectionDelay: 1000, reconnectionDelayMax: 5000,
      transports: ['websocket', 'polling'], timeout: 5000
    });
    let retry: ReturnType<typeof setTimeout> | undefined;
    socket.on('connect', () => dispatch({type:'connected'}));
    socket.on('world_snapshot', (world: GameWorld) => dispatch({type:'snapshot', world}));
    socket.on(STREAM_EVENT_CHANNEL, (payload: unknown) => dispatch({type:'stream-events', payload, receivedAt: Date.now()}));
    socket.on('game_state_delta', (deltas: GameStateDelta[]) => dispatch({type:'delta', deltas}));
    socket.on('connect_error', () => dispatch({type:'disconnected'}));
    socket.on('spectator_error', () => dispatch({type:'disconnected'}));
    socket.on('disconnect', reason => {
      dispatch({type:'disconnected'});
      if(reason==='io server disconnect'){
        clearTimeout(retry);
        retry=setTimeout(()=>socket.connect(), 1500);
      }
    });
    socket.connect();
    return () => { clearTimeout(retry); socket.removeAllListeners(); socket.disconnect(); };
  }, []);
  return state;
}
