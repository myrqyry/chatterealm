import { createServer } from 'node:http';
import { once } from 'node:events';
import { AddressInfo } from 'node:net';
import { io, Socket } from 'socket.io-client';
import { CLASS_INFO, GAME_CONFIG, PlayerClass, BiomeType, BuildingType, type GameWorld, type Player, type Position } from '@chatterealm/shared';
import { WebSocketServer } from '../webSocketServer';
import { gameService } from '../GameService';
import { roomParticipant } from '../roomParticipant';

test('joined browser can move using direction and target, receive results, and leave',async()=>{
 const http=createServer(), server=new WebSocketServer(http);
 let client:Socket|undefined;
 try{
  http.listen(0,'127.0.0.1');await once(http,'listening');
  client=io('http://127.0.0.1:'+(http.address() as AddressInfo).port,{transports:['websocket'],reconnection:false,autoConnect:false});
  const socket=client;
  const event=<T>(name:string)=>new Promise<T>((resolve,reject)=>{
   const timer=setTimeout(()=>{socket.off(name,listener);reject(Error('Missing '+name));},1500);
   const listener=(value:T)=>{clearTimeout(timer);resolve(value);};socket.once(name,listener);
  });
  const connected=event('connect');socket.connect();await connected;
  const joined=event<{player:Player;gameWorld:GameWorld}>('game_joined');
  socket.emit('join_game',{id:'browser-fixture',displayName:'Browser Fixture',class:'mochi',avatar:'😺'});
  const {player,gameWorld}=await joined;
  const room=gameService.getRoom('main_room')!;
  const blocked=new Set([...gameWorld.players,...gameWorld.npcs].filter(p=>p.isAlive).map(p=>p.position.x+','+p.position.y));
  for(const b of gameWorld.buildings)for(let y=b.position.y;y<b.position.y+b.size.height;y++)for(let x=b.position.x;x<b.position.x+b.size.width;x++)blocked.add(x+','+y);
  const options=[['up',0,-1],['down',0,1],['left',-1,0],['right',1,0]] as const;
  const choice=options.find(([,dx,dy])=>{
   const x=player.position.x+dx,y=player.position.y+dy,t=gameWorld.grid[y]?.[x];
   return t&&t.type!==BiomeType.MOUNTAIN&&!blocked.has(x+','+y);
  });
  expect(choice).toBeDefined();
  const [direction,dx,dy]=choice!;
  const command=async(type:string,data:unknown)=>{
   const result=event<{success:boolean;message:string}>('command_result');
   socket.emit('player_command',{type,playerId:player.id,data});return result;
  };
  expect((await command('move',{direction})).success).toBe(true);
  expect(room.getPlayers().find(p=>p.id===player.id)?.position).toEqual({x:player.position.x+dx,y:player.position.y+dy});
  expect((await command('move_to',{target:player.position})).success).toBe(true);
  expect(room.getPlayers().find(p=>p.id===player.id)?.position).toEqual(player.position);
  expect((await command('move',{})).success).toBe(false);
  const world=room.getGameState();
  const oldBuildings=world.buildings, oldNpcs=world.npcs;
  try{
   const atDistance=(distance:number)=>world.grid.flat().filter(tile=>
    Math.max(Math.abs(tile.position.x-player.position.x),Math.abs(tile.position.y-player.position.y))===distance
   ).map(tile=>tile.position);
   const adjacent=atDistance(1), far=atDistance(3);
   expect(adjacent.length).toBeGreaterThanOrEqual(2);
   const building=(id:string,position:Position)=>({id,name:id,type:BuildingType.HOUSE,emoji:'🏠',
    description:'Fixture landmark',position,size:{width:1,height:1},isAccessible:false,spawnChance:1,
    terrainPreference:[BiomeType.PLAIN]});
   world.buildings=[building('a-default',adjacent[0]),building('b-clicked',adjacent[1]),building('c-far',far[0])];
   world.npcs=[];
   expect(await command('search_nearby',{buildingId:'b-clicked'})).toMatchObject({success:true,message:'Searching b-clicked'});
   expect(room.getPlayers().find(p=>p.id===player.id)?.buildingSearch?.buildingId).toBe('b-clicked');
   expect(await command('stop_search',{})).toMatchObject({success:true});
   for(const id of ['c-far','unknown',42,'','x'.repeat(129)]){
    expect(await command('search_nearby',{buildingId:id})).toMatchObject({success:false});
   }
   expect(await command('search_nearby',{})).toMatchObject({success:true,message:'Searching a-default'});
   expect(await command('stop_search',{})).toMatchObject({success:true});
  }finally{world.buildings=oldBuildings;world.npcs=oldNpcs;}

  socket.emit('leave_game',{playerId:player.id});
  await new Promise<void>(resolve=>setTimeout(resolve,100));
  expect(room.getPlayers()).toHaveLength(0);
 }finally{client?.disconnect();server.shutdown();await new Promise<void>(resolve=>http.close(()=>resolve()));}
},10000);

test('browser join uses canonical defaults and rejects a second join on the same socket',async()=>{
 const http=createServer(), server=new WebSocketServer(http);
 let client:Socket|undefined;
 try{
  http.listen(0,'127.0.0.1');await once(http,'listening');
  client=io('http://127.0.0.1:'+(http.address() as AddressInfo).port,{transports:['websocket'],reconnection:false,autoConnect:false});
  const socket=client;
  const wait=<T>(name:string)=>new Promise<T>((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Missing '+name)),1500);
   socket.once(name,(value:T)=>{clearTimeout(timer);resolve(value);});
  });
  const connected=wait<void>('connect');socket.connect();await connected;
  const joined=wait<{player:Player}>('game_joined');
  socket.emit('join_game',{
   id:'canonical-fixture',displayName:'Canonical',
   stats:{hp:9999,maxHp:9999,attack:999,defense:999,speed:999},
   level:99,experience:9999,
   inventory:[{id:'forged',name:'Forged',type:'weapon',rarity:'legendary',description:'',stats:{attack:999},isHidden:false,revealDuration:0,revealProgress:1,canBeLooted:true}],
   equipment:{weapon:{id:'equipped',name:'Equipped',type:'weapon',rarity:'legendary',description:'',stats:{attack:999},isHidden:false,revealDuration:0,revealProgress:1,canBeLooted:true}}
  });
  const {player}=await joined;
  expect(player.class).toBe(PlayerClass.MOCHI);
  expect(player.avatar).toBe(CLASS_INFO[PlayerClass.MOCHI].emoji);
  expect(player.stats).toEqual(GAME_CONFIG.baseStats[PlayerClass.MOCHI]);
  expect(player.inventory).toEqual([]);
  expect(player.equipment).toEqual({});
  expect(player.level).toBe(1);
  const room=gameService.getRoom('main_room')!;
  expect(room.getPlayers().find(p=>p.id==='canonical-fixture')?.stats.attack).toBe(12);
  const rejected=wait<{message:string}>('error');
  socket.emit('join_game',{id:'second-fixture',displayName:'Second',class:'mochi'});
  await expect(rejected).resolves.toMatchObject({message:'Socket has already joined a player'});
  expect(room.getPlayers().some(p=>p.id==='second-fixture')).toBe(false);
 }finally{
  client?.disconnect();await new Promise<void>(resolve=>setTimeout(resolve,50));
  gameService.getRoom('main_room')?.removePlayer('canonical-fixture');
  server.shutdown();await new Promise<void>(resolve=>http.close(()=>resolve()));
 }
},10000);

test('browser join cannot take over a player owned by another adapter',async()=>{
 const http=createServer(), server=new WebSocketServer(http);
 let client:Socket|undefined;
 try{
  http.listen(0,'127.0.0.1');await once(http,'listening');
  const room=await gameService.createRoom('main_room');
  roomParticipant(room,'chat:existing','Existing Viewer').action('join');
  client=io('http://127.0.0.1:'+(http.address() as AddressInfo).port,{transports:['websocket'],reconnection:false,autoConnect:false});
  const socket=client;
  const outcome=await new Promise<string>((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Join outcome timeout')),1500);
   socket.once('game_joined',()=>{clearTimeout(timer);resolve('joined');});
   socket.once('error',(error:{message:string})=>{clearTimeout(timer);resolve('error:'+error.message);});
   socket.once('connect',()=>socket.emit('join_game',{id:'chat:existing',displayName:'Hijack',class:'mochi'}));
   socket.connect();
  });
  expect(outcome).toBe('error:Player is already in the realm');
  expect(room.getPlayers().find(p=>p.id==='chat:existing')?.displayName).toBe('Existing Viewer');
 }finally{
  client?.disconnect();await new Promise<void>(resolve=>setTimeout(resolve,50));
  gameService.getRoom('main_room')?.removePlayer('chat:existing');
  server.shutdown();await new Promise<void>(resolve=>http.close(()=>resolve()));
 }
},10000);

test('concurrent browser joins for one player id admit only one session',async()=>{
 const http=createServer(), server=new WebSocketServer(http);
 const clients:Socket[]=[];
 try{
  http.listen(0,'127.0.0.1');await once(http,'listening');
  const url='http://127.0.0.1:'+(http.address() as AddressInfo).port;
  const join=()=>new Promise<string>((resolve,reject)=>{
   const socket=io(url,{transports:['websocket'],reconnection:false,autoConnect:false});
   clients.push(socket);
   const timer=setTimeout(()=>reject(Error('Join outcome timeout')),2000);
   socket.once('game_joined',()=>{clearTimeout(timer);resolve('joined');});
   socket.once('error',(error:{message:string})=>{clearTimeout(timer);resolve('error:'+error.message);});
   socket.once('connect',()=>socket.emit('join_game',{id:'race-fixture',displayName:'Race',class:'mochi'}));
   socket.connect();
  });
  const outcomes=await Promise.all([join(),join(),join()]);
  expect(outcomes.filter(outcome=>outcome==='joined')).toHaveLength(1);
  expect(outcomes.filter(outcome=>outcome.startsWith('error:'))).toHaveLength(2);
  expect(gameService.getRoom('main_room')!.getPlayers().filter(p=>p.id==='race-fixture')).toHaveLength(1);
 }finally{
  clients.forEach(client=>client.disconnect());await new Promise<void>(resolve=>setTimeout(resolve,50));
  gameService.getRoom('main_room')?.removePlayer('race-fixture');
  server.shutdown();await new Promise<void>(resolve=>http.close(()=>resolve()));
 }
},10000);
