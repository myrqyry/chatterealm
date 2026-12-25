import { createServer } from 'node:http';
import { once } from 'node:events';
import { AddressInfo } from 'node:net';
import { io } from 'socket.io-client';
import { BiomeType, ItemType, ItemRarity, PlayerClass, type Player, type GameWorld, type Item, type Stats } from '@chatterealm/shared';
import { WebSocketServer } from '../webSocketServer';
import { gameService } from '../GameService';
import { roomParticipant } from '../roomParticipant';

test('browser and chat share actual loot, upgrades, healing and NPC combat outcomes',async()=>{
 const http=createServer(),server=new WebSocketServer(http);
 const room=await gameService.createRoom('main_room'), world=room.getGameState();
 world.npcs=[];world.buildings=[];world.items=[];
 for(const row of world.grid)for(const tile of row)tile.type=BiomeType.PLAIN;
 http.listen(0,'127.0.0.1');await once(http,'listening');
 const socket=io('http://127.0.0.1:'+(http.address() as AddressInfo).port,{transports:['websocket'],reconnection:false,autoConnect:false});
 const event=<T>(name:string)=>new Promise<T>((resolve,reject)=>{
  const timer=setTimeout(()=>{socket.off(name,receive);reject(Error('Missing '+name));},2000);
  const receive=(v:T)=>{clearTimeout(timer);resolve(v);};socket.once(name,receive);
 });
 try{
  const connecting=event('connect');socket.connect();await connecting;
  const joining=event<{player:Player;gameWorld:GameWorld}>('game_joined');
  socket.emit('join_game',{id:'gear-fixture',displayName:'Gear Fixture',class:PlayerClass.MOCHI,position:{x:5,y:5}});
  const joined=await joining;
  const p=room.getPlayers().find(v=>v.id===joined.player.id)!;
  const command=async(type:string,data:object={})=>{
   const response=event<{success:boolean;message:string}>('command_result');
   socket.emit('player_command',{type,playerId:p.id,data});return response;
  };
  const item=(id:string,type:ItemType,stats:Partial<Stats>,overrides:Partial<Item>={}):Item=>({
   id,name:id,type,stats,rarity:ItemRarity.COMMON,description:'Test supply',position:{...p.position},
   isHidden:false,canBeLooted:true,revealDuration:0,revealProgress:1,...overrides
  });
  world.items.push(item('hidden',ItemType.WEAPON,{attack:30},{isHidden:true,canBeLooted:false,revealProgress:0}),
   item('distant',ItemType.WEAPON,{attack:30},{position:{x:19,y:14}}));
  expect(await command('loot_nearby')).toMatchObject({success:false,message:'No revealed loot nearby'});
  expect(await command('equip_best')).toMatchObject({success:false,message:'No equipment upgrades'});
  expect(await command('heal')).toMatchObject({success:false,message:'Health is full'});
  expect(await command('pickup',{itemId:'hidden'})).toMatchObject({success:false});
  const baseAttack=p.stats.attack,baseDefense=p.stats.defense;
  world.items.push(item('sword',ItemType.WEAPON,{attack:6}),item('armor',ItemType.ARMOR,{defense:4}),item('potion',ItemType.CONSUMABLE,{hp:20}));
  for(let i=0;i<3;i++)expect((await command('loot_nearby')).success).toBe(true);
  expect(p.inventory.map(i=>i.id).sort()).toEqual(['armor','potion','sword']);
  expect(world.items.map(i=>i.id)).toEqual(['hidden','distant']);
  expect(await command('equip_best')).toMatchObject({success:true,message:expect.stringContaining('Equipped')});
  expect(p.stats.attack).toBe(baseAttack+6);expect(p.stats.defense).toBe(baseDefense+4);
  expect(p.equipment.weapon?.id).toBe('sword');
  world.items.push(item('better',ItemType.WEAPON,{attack:9}));
  const chat=roomParticipant(room,p.id,p.displayName);
  expect(chat.action('loot').message).toMatch(/Picked up better/);
  expect(chat.action('equip').message).toMatch(/Equipped better/);
  expect(p.stats.attack).toBe(baseAttack+9);
  expect(p.inventory.map(i=>i.id).sort()).toEqual(['potion','sword']);
  p.stats.hp=65;p.health=65;
  expect(await command('heal')).toMatchObject({success:true,message:'Used potion'});
  expect(p.stats.hp).toBe(85);expect(p.health).toBe(85);
  expect(p.inventory.map(i=>i.id)).toEqual(['sword']);
  expect(await command('heal')).toMatchObject({success:false,message:'No healing item in inventory'});
  expect(await command('attack')).toMatchObject({success:false,message:'No nearby target'});
  const npc={id:'gear-goblin',name:'Goblin',type:'monster',position:{x:p.position.x+1,y:p.position.y},
   stats:{hp:1,maxHp:1,attack:1,defense:0,speed:1},behavior:'passive' as const,lootTable:[],isAlive:true,lastMoveTime:Date.now()};
  world.npcs.push(npc);
  const random=jest.spyOn(Math,'random').mockReturnValue(0.1);
  try{expect(await command('attack',{targetId:npc.id})).toMatchObject({success:true,message:expect.stringContaining('Defeated Goblin')});}
  finally{random.mockRestore();}
  expect(npc.isAlive).toBe(false);
  const drop=world.items.find(i=>i.id.startsWith('loot_gear-goblin_'))!;
  expect(drop).toMatchObject({isHidden:false,revealProgress:1,canBeLooted:true});
  expect(await command('loot_nearby')).toMatchObject({success:true});
  expect(p.inventory.some(i=>i.id===drop.id)).toBe(true);
 }finally{socket.disconnect();server.shutdown();await new Promise<void>(resolve=>http.close(()=>resolve()));}
},10000);
