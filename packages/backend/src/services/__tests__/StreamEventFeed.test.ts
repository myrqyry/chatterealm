import { BiomeType, BuildingType, GAME_CONFIG, STREAM_EVENT_BATCH_LIMIT, isStreamEvent } from '@chatterealm/shared';
import { StreamEventFeed } from '../StreamEventFeed';
import { GameRoom } from '../../models/GameRoom';
import { createMockPlayer } from '../../testUtils/mockGameWorld';

describe('read-only stream event feed', () => {
  it('bounds pending events, strips control text and does not replay drained events', () => {
    const feed = new StreamEventFeed();
    for (let n = 0; n < STREAM_EVENT_BATCH_LIMIT + 3; n++) {
      feed.record({ kind: 'search', actor: '\u202e' + '🙂'.repeat(70), landmark: ' Old\tMill ' });
    }
    const events = feed.drain();
    expect(events).toHaveLength(STREAM_EVENT_BATCH_LIMIT);
    expect(events[0]).toEqual({ kind: 'search', actor: '🙂'.repeat(48), landmark: 'Old Mill', sequence: 4 });
    expect(events.every(isStreamEvent)).toBe(true);
    expect(feed.drain()).toEqual([]);
    feed.record({ kind: 'storm', target: 'Scout' });
    expect(feed.drain()[0]?.sequence).toBe(STREAM_EVENT_BATCH_LIMIT + 4);
  });

  it('does not publish a malformed attack', () => {
    const feed = new StreamEventFeed();
    feed.record({ kind: 'hit', actor: 'One', target: 'Two', damage: Infinity });
    expect(feed.drain()).toEqual([]);
  });
});

test('real room awards one search-completion event and records only successful PvP', async () => {
  const room = await GameRoom.create('feed-fixture');
  const world = room.getGameState();
  world.npcs = []; world.items = [];
  for (const row of world.grid) for (const tile of row) tile.type = BiomeType.PLAIN;
  world.buildings = [{
    id: 'mill', name: 'Old Mill', emoji: '', type: BuildingType.HOUSE,
    description: 'Fixture', position: { x: 4, y: 5 }, size: { width: 1, height: 1 },
    isAccessible: false, spawnChance: 1, terrainPreference: [BiomeType.PLAIN], suppliesRemaining: 1,
  }];
  const scout = createMockPlayer('scout', 'Scout', { x: 5, y: 5 });
  const rival = createMockPlayer('rival', 'Rival', { x: 6, y: 5 });
  room.addPlayer(scout); room.addPlayer(rival);
  const start = world.lastResetTime;
  const clock = jest.spyOn(Date, 'now').mockReturnValue(start);
  try {
    expect(room.searchNearby('scout').success).toBe(true);
    expect(room.drainStreamEvents()).toEqual([]);
    clock.mockReturnValue(start + 2000);
    room.update();
    expect(room.drainStreamEvents()).toEqual([{ sequence: 1, kind: 'search', actor: 'Scout', landmark: 'Old Mill' }]);
    room.update();
    expect(room.drainStreamEvents()).toEqual([]);
    expect(room.attackEnemy('scout', rival.position).success).toBe(false);
    expect(room.drainStreamEvents()).toEqual([]);
    clock.mockReturnValue(start + GAME_CONFIG.cataclysmDuration);
    room.update();
    expect(room.attackEnemy('scout', rival.position).success).toBe(true);
    expect(room.drainStreamEvents()).toEqual([
      expect.objectContaining({ sequence: 2, kind: 'hit', actor: 'Scout', target: 'Rival' }),
    ]);
    expect(room.attackEnemy('scout', rival.position).success).toBe(false);
    expect(room.drainStreamEvents()).toEqual([]);
    clock.mockReturnValue(start + GAME_CONFIG.cataclysmDuration + 10000);
    rival.stats.hp = 1;
    expect(room.attackEnemy('scout', rival.position).success).toBe(true);
    expect(room.drainStreamEvents()).toEqual([{ sequence: 3, kind: 'eliminated', actor: 'Scout', target: 'Rival' }]);
  } finally { clock.mockRestore(); }
});
