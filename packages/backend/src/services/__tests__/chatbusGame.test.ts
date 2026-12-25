import { BiomeType, BuildingType, PlayerClass } from '@chatterealm/shared';
import { GameRoom } from '../../models/GameRoom';
import { createChatbusGame } from '../chatbusGame';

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
  expect(twitch.handle(event('one', '!join'))?.player).not.toBeNull();
  const a = world.players[0];
  const before = { ...a.position };
  expect(twitch.handle(event('two', '!up'))).toBeNull(); // cooldown
  now += 1000;
  expect(twitch.handle(event('three', '!move up'))?.player?.position).toEqual({x:before.x,y:before.y-1});
  now += 1000;
  expect(twitch.handle(event('three', '!move up'))).toBeNull(); // same message
  expect(kick.handle(event('one', '!join', 'kick'))?.player).not.toBeNull();
  expect(world.players).toHaveLength(2);
  expect(world.players[0].id).not.toBe(world.players[1].id);
  expect(world.players[0].displayName).toBe('Same');
  now += 1000;
  twitch.handle(event('four', '!join'));
  expect(world.players).toHaveLength(2);
  expect(world.phase).toBe('exploration');
  world.buildings=[{id:'chat-cottage',type:BuildingType.HOUSE,name:'Cottage',emoji:'🏠',description:'Fixture',position:{x:a.position.x+1,y:a.position.y},size:{width:1,height:1},isAccessible:false,spawnChance:1,terrainPreference:[BiomeType.PLAIN]}];
  now+=1000;
  expect(twitch.handle(event('search','!search'))?.player?.buildingSearch?.status).toBe('searching');
  now+=1000;
  expect(twitch.handle(event('stopsearch','!stopsearch'))?.player?.buildingSearch?.status).toBe('interrupted');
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
  });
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
