import { describe, expect, it } from 'vitest';
import type { GameWorld } from '@chatterealm/shared';
import { initialSpectatorState, updateSpectatorState } from '../spectatorState';

describe('spectator snapshots',()=>{
  it('ignores deltas until a fresh snapshot and marks the previous frame stale during reconnect',()=>{
    const a = {id:'a',players:[],items:[],npcs:[],buildings:[],grid:[]} as unknown as GameWorld;
    const b = {...a,id:'b'};
    const delta = {type:'delta',deltas:[{type:'players',data:[]}]} as const;
    expect(updateSpectatorState(initialSpectatorState,{...delta,deltas:[...delta.deltas]})).toBe(initialSpectatorState);
    const live=updateSpectatorState(initialSpectatorState,{type:'snapshot',world:a});
    expect(live.status).toBe('live');
    const stale=updateSpectatorState(live,{type:'disconnected'});
    expect(stale.world).toBe(a);expect(stale.status).toBe('reconnecting');
    expect(updateSpectatorState(stale,{...delta,deltas:[...delta.deltas]})).toBe(stale);
    const renewed=updateSpectatorState(stale,{type:'snapshot',world:b});
    expect(renewed.world).toBe(b);expect(renewed.status).toBe('live');
    expect(updateSpectatorState(renewed,{...delta,deltas:[...delta.deltas]}).world).not.toBe(b);
  });
});

describe('spectator event feed', () => {
  const world = {} as GameWorld;
  const batch = (payload: unknown) => ({type: 'stream-events' as const, payload, receivedAt: 10});
  const storm = (sequence: number) => ({ kind: 'storm', target: 'Scout', sequence });
  it('rejects bad packets and retains only four unique ordered events from live snapshots', () => {
    expect(updateSpectatorState(initialSpectatorState, batch([storm(1)]))).toBe(initialSpectatorState);
    const live = updateSpectatorState(initialSpectatorState, {type:'snapshot',world});
    expect(updateSpectatorState(live, batch([null, { ...storm(4), target: 'a\u202eb' }, storm(-1)]))).toBe(live);
    expect(updateSpectatorState(live, batch(Array.from({length: 13}, (_, i) => storm(i + 1))))).toBe(live);
    const events = updateSpectatorState(live, batch([1,2,2,3,4,5].map(storm)));
    expect(events.feed.map(v => v.event.sequence)).toEqual([2,3,4,5]);
    expect(updateSpectatorState(events, batch([storm(4), storm(5)]))).toBe(events);
    const disconnected = updateSpectatorState(events, {type:'disconnected'});
    expect(disconnected.feed).toEqual([]);
    expect(updateSpectatorState(disconnected, batch([storm(6)]))).toBe(disconnected);
  });
});
