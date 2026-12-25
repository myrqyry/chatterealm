import { BiomeType, Buff, BuildingType, PlayerClass, isStreamEvent } from '@chatterealm/shared';
import { GameRoom } from '../../models/GameRoom';
import { createChatbusGame } from '../chatbusGame';
import { selectNewRegion } from '../regionPlan';

test('live chat commands join and move the authoritative room, with stable platform identities', async () => {
  const room = await GameRoom.create('chat');
  const world = room.getGameState();
  world.npcs = [];
  for (const row of world.grid) for (const tile of row) tile.type = BiomeType.PLAIN;
  let now = 100000;
  const twitch = createChatbusGame(room, { platform: 'twitch', channel: 'room', clock: () => now });
  const kick = createChatbusGame(room, { platform: 'kick', channel: 'room', clock: () => now });
  const event = (id: string, command: string, platform = 'twitch', origin = 'live', channelName = 'room', userId = '123') => ({
    type: 'message', origin, platform, channelName, timestamp: now,
    message: { id, platform, channelName, timestamp: now, text: command,
      user: { id: userId, platform, username: 'same', displayName: 'Same' } }
  });
  expect(twitch.handle(event('replay', '!join', 'twitch', 'replay'))).toBeNull();
  expect(twitch.handle(event('wrong', '!join', 'twitch', 'live', 'other'))).toBeNull();
  expect(twitch.handle(event('unknown', '!start_cataclysm'))).toBeNull();
  expect(twitch.handle(event('missing', '!join', 'twitch', 'live', 'room', ''))).toBeNull();
  expect(room.getPlayers()).toHaveLength(0);
  expect((twitch.handle(event('one', '!join')) as { player?: unknown } | null)?.player).not.toBeNull();
  const a = world.players[0];
  const before = { ...a.position };
  expect(twitch.handle(event('two', '!up'))).toBeNull(); // cooldown
  now += 1000;
  expect((twitch.handle(event('three', '!move up')) as { player?: { position: { x: number; y: number } } } | null)?.player?.position).toEqual({x:before.x,y:before.y-1});
  now += 1000;
  expect(twitch.handle(event('three', '!move up'))).toBeNull(); // same message
  expect((kick.handle(event('one', '!join', 'kick')) as { player?: unknown } | null)?.player).not.toBeNull();
  expect(world.players).toHaveLength(2);
  expect(world.players[0].id).not.toBe(world.players[1].id);
  expect(world.players[0].displayName).toBe('Same');
  now += 1000;
  twitch.handle(event('four', '!join'));
  expect(world.players).toHaveLength(2);
  expect(world.phase).toBe('exploration');
  world.buildings=[{id:'chat-cottage',type:BuildingType.HOUSE,name:'Cottage',emoji:'🏠',description:'Fixture',position:{x:a.position.x+1,y:a.position.y},size:{width:1,height:1},isAccessible:false,spawnChance:1,terrainPreference:[BiomeType.PLAIN]}];
  now+=1000;
  expect((twitch.handle(event('search','!search')) as { player?: { buildingSearch?: { status: string } } } | null)?.player?.buildingSearch?.status).toBe('searching');
  now+=1000;
  expect((twitch.handle(event('stopsearch','!stopsearch')) as { player?: { buildingSearch?: { status: string } } } | null)?.player?.buildingSearch?.status).toBe('interrupted');
  expect(a.inventory).toHaveLength(0);
});

test('legacy class names join as mascot classes without changing avatar fallback behavior', async () => {
  const room = await GameRoom.create('chat-legacy-classes');
  const world = room.getGameState();
  world.npcs = []; world.buildings = []; world.items = [];
  for (const row of world.grid) for (const tile of row) tile.type = BiomeType.PLAIN;
  const now = 100000;
  const chat = createChatbusGame(room, { platform: 'twitch', channel: 'room', clock: () => now });
  const join = (id: string, text: string) => chat.handle({
    type: 'message', origin: 'live', platform: 'twitch', channelName: 'room', timestamp: now,
    message: {
      id, platform: 'twitch', channelName: 'room', timestamp: now, text,
      user: { id, platform: 'twitch', username: id, displayName: id },
    },
  }) as { player?: { class?: string } | null } | null;
  const player = (id: string) => room.getPlayers().find(entry => entry.displayName === id);

  expect(join('knight', '!join knight')?.player?.class).toBe(PlayerClass.MOCHI);
  expect(join('rogue', '!join rogue')?.player?.class).toBe(PlayerClass.BAO);
  expect(join('mage', '!join mage')?.player?.class).toBe(PlayerClass.KIKO);
  expect(player('knight')?.avatar).toBe('🧸');
  expect(player('rogue')?.avatar).toBe('🥁');
  expect(player('mage')?.avatar).toBe('🫖');

  expect(join('unknown', '!join Unknown')?.player?.class).toBe(PlayerClass.MOCHI);
  expect(player('unknown')?.avatar).toBe('🧸');
  expect(join('emoji', '!join 😺')?.player?.class).toBe(PlayerClass.MOCHI);
  expect(player('emoji')?.avatar).toBe('😺');
  expect(join('combined', '!join mage 😺')?.player?.class).toBe(PlayerClass.KIKO);
  expect(player('combined')?.avatar).toBe('😺');
});

test('!vote selects the next region theme with per-viewer ballot updates and validation', async () => {
  const room = await GameRoom.create('chat-vote');
  const world = room.getGameState();
  let now = 200000;
  const chat = createChatbusGame(room, { platform: 'twitch', channel: 'room', clock: () => now });
  const msg = (id: string, userId: string, text: string) => ({
    type: 'message', origin: 'live', platform: 'twitch', channelName: 'room', timestamp: now,
    message: {
      id, platform: 'twitch', channelName: 'room', timestamp: now, text,
      user: { id: userId, platform: 'twitch', username: userId, displayName: userId },
    },
  });

  expect(chat.handle(msg('bad', 'u1', '!vote volcano'))).toBeNull();
  expect(chat.handle(msg('v1', 'u1', '!vote frostfall'))).toMatchObject({ vote: 'frostfall', leader: 'frostfall', votes: 1 });
  expect(chat.handle(msg('v2', 'u2', '!vote dunes'))).toMatchObject({ vote: 'dunes', leader: 'frostfall', votes: 1 });
  expect(chat.handle(msg('v3', 'u3', '!vote dunes'))).toMatchObject({ vote: 'dunes', leader: 'dunes', votes: 2 });

  now += 1000;
  expect(chat.handle(msg('v4', 'u1', '!vote dunes'))).toMatchObject({ vote: 'dunes', leader: 'dunes', votes: 3 });
  expect(room.getThemeVoteSummary()).toEqual({ votes: { dunes: 3 }, leader: 'dunes', total: 3 });

  const plan = selectNewRegion(world.grid, 42, [], { planVersion: 2, preferredTheme: 'dunes' });
  expect(plan.theme).toBe('dunes');

  world.phase = 'rebirth';
  now += 1000;
  expect(chat.handle(msg('v5', 'u4', '!vote ruins'))).toBeNull();
});

test('normalized Chatbus community events inspire players, drop bounded supply, sanitize labels, and rate-limit', async () => {
  const room = await GameRoom.create('chat-community');
  const world = room.getGameState();
  world.npcs = []; world.buildings = []; world.items = [];
  for (const row of world.grid) for (const tile of row) tile.type = BiomeType.PLAIN;
  let now = 300000;
  const chat = createChatbusGame(room, { platform: 'twitch', channel: 'room', clock: () => now });
  chat.handle({
    type: 'message', origin: 'live', platform: 'twitch', channelName: 'room', timestamp: now,
    message: {
      id: 'join-1', platform: 'twitch', channelName: 'room', timestamp: now, text: '!join',
      user: { id: 'p1', platform: 'twitch', username: 'hero', displayName: 'Hero' },
    },
  });

  // Unsupported or non-live events are ignored
  expect(chat.handle({
    id: 'ht-1', type: 'hype-train', origin: 'live', platform: 'twitch', channelName: 'room', timestamp: now,
  })).toBeNull();
  expect(chat.handle({
    id: 'raid-replay', type: 'raid', origin: 'replay', platform: 'twitch', channelName: 'room', timestamp: now,
    user: { platform: 'twitch', username: 'raider', displayName: 'Raider' }, data: { viewers: 15 },
  })).toBeNull();
  expect(chat.handle({
    id: 'raid-wrong-chan', type: 'raid', origin: 'live', platform: 'twitch', channelName: 'other', timestamp: now,
    user: { platform: 'twitch', username: 'raider', displayName: 'Raider' }, data: { viewers: 15 },
  })).toBeNull();

  // Live raid applies Inspired + drops 1 supply + emits valid community StreamEvent
  const raidRes = chat.handle({
    id: 'raid-1', type: 'raid', origin: 'live', platform: 'twitch', channelName: 'room', timestamp: now,
    user: { platform: 'twitch', username: 'raider', displayName: 'Rai\u0007der' },
    data: { viewers: 25 },
  });
  expect(raidRes).toMatchObject({ celebration: 'raid', success: true, inspiredCount: 1, droppedSupply: true });
  expect(world.players[0].buffs?.some(b => b.type === Buff.Inspired)).toBe(true);
  expect(world.items).toHaveLength(1);
  const [ev] = room.drainStreamEvents();
  expect(isStreamEvent(ev)).toBe(true);
  expect(ev).toMatchObject({ kind: 'community', actor: 'Raider', summary: 'sent a raid of 25' });

  // Cooldown blocks spam within 15s; duplicate ID blocked too
  expect(chat.handle({
    id: 'raid-1', type: 'raid', origin: 'live', platform: 'twitch', channelName: 'room', timestamp: now,
    user: { platform: 'twitch', username: 'raider', displayName: 'Raider' }, data: { viewers: 25 },
  })).toBeNull();
  expect(chat.handle({
    id: 'sub-1', type: 'subscription', origin: 'live', platform: 'twitch', channelName: 'room', timestamp: now,
    user: { platform: 'twitch', username: 'subber', displayName: 'Subber' },
  })).toBeNull();

  // After cooldown, a Kick cheer/donation works on a Kick adapter
  now += 16_000;
  const kick = createChatbusGame(room, { platform: 'kick', channel: 'room', clock: () => now });
  const kickGift = kick.handle({
    id: 'kick-gift-1', type: 'donation', origin: 'live', platform: 'kick', channelName: 'room', timestamp: now,
    user: { platform: 'kick', username: 'kicker', displayName: 'Kicker' },
    data: { source: 'kick-native', kickGift: { amount: 500 } },
  });
  expect(kickGift).toMatchObject({ celebration: 'donation', success: true, inspiredCount: 1, droppedSupply: true });
  expect(world.items).toHaveLength(2);
  const [ev2] = room.drainStreamEvents();
  expect(isStreamEvent(ev2)).toBe(true);
  expect(ev2).toMatchObject({ kind: 'community', actor: 'Kicker', summary: 'sent a gift (500)' });
});
