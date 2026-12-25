import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BiomeType, BuildingType, ClassAbilityId } from '@chatterealm/shared';
import { createMockNpc } from '../../testUtils/mockGameWorld';
import { GameRoom } from '../../models/GameRoom';
import { createPlayalongGame, PLAYALONG_ACTIONS } from '../playalongGame';
import { createPlayalongEbsServer, startPlayalongLocal } from '../playalongLocal';

test('extension joins and moves a character in the existing room, with separate viewer state', async () => {
  const room = await GameRoom.create('main_room');
  const world = room.getGameState();
  world.npcs = [];
  for (const row of world.grid) for (const tile of row) tile.type = BiomeType.PLAIN;
  const adapter = createPlayalongGame(room, '123');
  const a = { channel_id: '123', opaque_user_id: 'UviewerA', role: 'viewer' };
  const b = { ...a, opaque_user_id: 'UviewerB' };
  expect(adapter.state(a).player).toBeNull();
  expect(room.getPlayers()).toHaveLength(0);
  expect(adapter.action(a, 'up').player).toBeNull();
  const joined = adapter.action(a, 'join');
  expect(joined.player).not.toBeNull();
  const first = room.getPlayers()[0];
  expect(joined.player?.position).toEqual(first.position);
  expect(adapter.state(b).player).toBeNull();
  adapter.action(a, 'join');
  expect(room.getPlayers()).toHaveLength(1);
  adapter.action(b, 'join');
  expect(room.getPlayers()).toHaveLength(2);
  expect(room.getPlayers()[0].position).not.toEqual(room.getPlayers()[1].position);
  const otherPosition = { ...room.getPlayers()[1].position };
  const before = { ...first.position };
  const moved = adapter.action(a, 'down');
  expect(moved.player?.position).toEqual({ x: before.x, y: before.y + 1 });
  expect(room.getPlayers()[1].position).toEqual(otherPosition);
  expect(adapter.state(a).player?.position).toEqual(first.position);
  expect(adapter.state({ ...a, channel_id: '456' }).accepting).toBe(false);
  expect(adapter.action({ ...a, opaque_user_id: 'Aanon' }, 'join').accepting).toBe(false);
  expect(adapter.action(a, 'start_cataclysm').message).toMatch(/unsupported/i);
  expect(world.phase).toBe('exploration');
});

test('signed-viewer adapter starts, reports and cancels its own authoritative landmark search', async () => {
  const room = await GameRoom.create('playalong-search');
  const world = room.getGameState();
  world.npcs = [];
  world.buildings = [];
  for (const row of world.grid) for (const tile of row) tile.type = BiomeType.PLAIN;
  const playalong = createPlayalongGame(room, '123');
  const viewer = { channel_id: '123', opaque_user_id: 'Usearcher', role: 'viewer' };
  const other = { ...viewer, opaque_user_id: 'Uother' };
  expect(PLAYALONG_ACTIONS).toEqual(expect.arrayContaining(['search', 'stopsearch']));
  playalong.action(viewer, 'join');
  playalong.action(other, 'join');
  const player = room.getPlayers()[0];
  world.buildings.push({
    id: 'panel-cottage', type: BuildingType.HOUSE, name: 'Cottage', emoji: '🏠',
    description: 'Fixture', position: { x: player.position.x + 1, y: player.position.y },
    size: { width: 1, height: 1 }, isAccessible: false, spawnChance: 1,
    terrainPreference: [BiomeType.PLAIN]
  });
  const now = jest.spyOn(Date, 'now').mockReturnValue(world.lastResetTime);
  try {
    expect(playalong.action(viewer, 'search').player?.buildingSearch)
      .toMatchObject({ buildingName: 'Cottage', status: 'searching', found: 0, total: 3 });
    expect(playalong.action(other, 'stopsearch').message).toBe('Not searching');
    expect(playalong.state(viewer).player?.buildingSearch?.status).toBe('searching');
    now.mockReturnValue(world.lastResetTime + 2000);
    room.update();
    expect(playalong.state(viewer).player?.buildingSearch)
      .toMatchObject({ status: 'searching', found: 1, total: 3 });
    expect(player.inventory).toHaveLength(1);
    player.isAlive = false; // Pending cancellations stay available until the next room tick.
    expect(playalong.action(viewer, 'stopsearch').player?.buildingSearch)
      .toMatchObject({ status: 'interrupted', found: 1, total: 3, message: 'Search stopped' });
    expect(playalong.action(viewer, 'search').message).toBe('Join an active character first');
    now.mockReturnValue(world.lastResetTime + 8000);
    room.update();
    expect(player.inventory).toHaveLength(1);
    expect(world.buildings[0].suppliesRemaining).toBe(2);
  } finally { now.mockRestore(); }
});

test('createPlayalongGame supports class/avatar metadata, releaseViewer, and onRoomStopped', async () => {
  const room = await GameRoom.create('playalong-lifecycle');
  const world = room.getGameState();
  world.npcs = [];
  for (const row of world.grid) for (const tile of row) tile.type = BiomeType.PLAIN;
  const adapter = createPlayalongGame(room, '12345');
  const viewer = { channel_id: '12345', opaque_user_id: 'Uviewer1', role: 'viewer' };

  expect(adapter.roomStatus()).toEqual({ accepting: true, reason: 'active', activeViewers: 0 });
  const joined = adapter.action(viewer, 'join', { class: 'kiko', avatar: '⚔️' });
  expect(joined.player).not.toBeNull();
  expect(room.getPlayers()[0].class).toBe('kiko');
  expect(adapter.roomStatus().activeViewers).toBe(1);

  adapter.releaseViewer(viewer);
  expect(room.getPlayers()[0].connected).toBe(false);
  expect(adapter.roomStatus().activeViewers).toBe(0);

  adapter.onRoomStopped();
  expect(adapter.roomStatus()).toEqual({ accepting: false, reason: 'room_stopped', activeViewers: 0 });
  expect(adapter.state(viewer).accepting).toBe(false);
  expect(adapter.state(viewer).message).toBe('Room stopped');
  expect(adapter.action(viewer, 'down').accepting).toBe(false);
});

test('createPlayalongEbsServer validates config, enforces role guard & rate limits, and closes cleanly', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'playalong-starter-'));
  try {
    mkdirSync(join(dir, 'src/server'), { recursive: true });
    writeFileSync(join(dir, 'src/server/auth.mjs'), 'module.exports = { decodeExtensionKey: (s) => Buffer.from(s, "utf8") };');
    writeFileSync(
      join(dir, 'src/server/backend.mjs'),
      `const http = require('node:http');
module.exports = {
  createBackend: (cfg) => {
    globalThis.__playalongCaptured = cfg;
    return http.createServer((req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    });
  },
};`
    );



    await expect(createPlayalongEbsServer({
      starterRoot: dir, channelId: '12345', clientId: 'cid', secret: 'sec',
      port: 4182, host: '0.0.0.0', hosted: false,
    })).rejects.toThrow(/Loopback Playalong EBS must bind to 127\.0\.0\.1 or localhost/i);

    await expect(createPlayalongEbsServer({
      starterRoot: dir, channelId: '12345', clientId: 'cid', secret: 'sec',
      port: 4182, host: '127.0.0.1', hosted: true, publicOrigin: 'http://insecure.example.com',
    })).rejects.toThrow(/https:\/\//i);

    let mutations = 0;
    const handle = await createPlayalongEbsServer({
      starterRoot: dir, channelId: '12345', clientId: 'cid', secret: 'sec',
      port: 14909, host: '127.0.0.1', maxActionsPerMinute: 2,
      onMutation: () => { mutations += 1; },
    });
    const cfg = (globalThis as any).__playalongCaptured;
    const viewer = { channel_id: '12345', opaque_user_id: 'Urate1', role: 'viewer' };

    expect(cfg.game.action(viewer, 'join').player).not.toBeNull();
    expect(cfg.game.action(viewer, 'down').player).not.toBeNull();
    expect(cfg.game.action(viewer, 'up').message).toBe('Rate limit exceeded');
    expect(mutations).toBe(2);

    const anonRes = cfg.game.action({ channel_id: '12345', opaque_user_id: 'Abroadcaster', role: 'broadcaster' }, 'join');
    expect(anonRes.accepting).toBe(false);
    expect(mutations).toBe(2);

    handle.onRoomStopped();
    expect(mutations).toBe(3);
    expect(cfg.game.state(viewer).message).toBe('Room stopped');

    handle.close();

    await expect(startPlayalongLocal({
      NODE_ENV: 'production',
      PLAYALONG_STARTER_ROOT: dir,
      PLAYALONG_CHANNEL_ID: '12345',
      PLAYALONG_EXTENSION_CLIENT_ID: 'cid',
      PLAYALONG_EXTENSION_SECRET: 'sec',
    })).rejects.toThrow(/PLAYALONG_HOSTED_EBS=1/i);
  } finally {
    delete (globalThis as any).__playalongCaptured;
    rmSync(dir, { recursive: true, force: true });
  }
});

test('signed viewers can use class abilities through shared actions', async()=>{
 const room=await GameRoom.create('playalong-ability');
 const world=room.getGameState();
 world.npcs=[];world.buildings=[];world.items=[];
 for(const row of world.grid)for(const tile of row)tile.type=BiomeType.PLAIN;
 const playalong=createPlayalongGame(room,'123');
 const viewer={channel_id:'123',opaque_user_id:'Uability',role:'viewer'};
 playalong.action(viewer,'join',{class:'mochi'});
 const player=room.getPlayers()[0];
 const x=player.position.x<world.grid[0].length-1?player.position.x+1:player.position.x-1;
 const npc=createMockNpc('panel-npc','Panel NPC',{x,y:player.position.y});
 npc.stats={hp:500,maxHp:500,attack:1,defense:0,speed:1};
 world.npcs.push(npc);
 expect(PLAYALONG_ACTIONS).toEqual(expect.arrayContaining(['plushbash','drumroll','steamburst']));
 const result=playalong.action(viewer,'plushbash');
 expect(result.message).toMatch(/Plush Bash/);
 expect(player.abilityCooldowns?.[0]).toMatchObject({id:ClassAbilityId.PlushBash});
});
