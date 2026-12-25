import { BiomeType, ItemType, ItemRarity, type Item, type NPC } from '@chatterealm/shared';
import { GameRoom } from '../../models/GameRoom';
import { createMockPlayer } from '../../testUtils/mockGameWorld';
import { roomParticipant } from '../roomParticipant';
const item=(id:string,type:ItemType,x:number,y:number,stats:Item['stats']):Item=>({
 id,name:id,type,rarity:ItemRarity.COMMON,description:'Fixture',position:{x,y},stats,
 isHidden:false,revealDuration:0,revealProgress:1,canBeLooted:true
});
async function setup(){
 const room=await GameRoom.create('casual');const world=room.getGameState();
 world.npcs=[];world.buildings=[];world.items=[];
 for(const row of world.grid)for(const t of row)t.type=BiomeType.PLAIN;
 const p=createMockPlayer('a','A',{x:5,y:5});room.addPlayer(p);
 return {room,world,p,a:roomParticipant(room,'a','A')};
}
test('loot only revealed nearby items, equip upgrades without stacking, and heal without waste',async()=>{
 const {world,p,a}=await setup();
 world.items=[item('far',ItemType.WEAPON,9,9,{attack:50}),{...item('hidden',ItemType.WEAPON,5,5,{attack:50}),isHidden:true},
 item('sword',ItemType.WEAPON,6,5,{attack:4}),item('armor',ItemType.ARMOR,5,6,{defense:3}),item('potion',ItemType.CONSUMABLE,4,5,{hp:30})];
 a.action('loot');a.action('loot');a.action('loot');
 expect(p.inventory.map(i=>i.id).sort()).toEqual(['armor','potion','sword']);
 expect(world.items.map(i=>i.id)).toEqual(['far','hidden']);
 a.action('equip');expect(p.stats.attack).toBe(14);expect(p.stats.defense).toBe(8);
 a.action('equip');expect(p.stats.attack).toBe(14);expect(p.stats.defense).toBe(8);
 expect(a.action('heal').message).toMatch(/full/i);
 p.stats.hp=70;p.health=70;a.action('heal');expect(p.stats.hp).toBe(100);expect(p.health).toBe(100);
 expect(p.inventory.some(i=>i.id==='potion')).toBe(false);
});
test('wandering is opt-in, bounded to one step, and manual movement stops it',async()=>{
 const {room,world,p,a}=await setup();
 let now=Date.now();const clock=jest.spyOn(Date,'now').mockImplementation(()=>now);
 try {
  world.items=[item('supplies',ItemType.WEAPON,8,5,{attack:3})];
  const before={...p.position};room.update();expect(p.position).toEqual(before);
  expect(a.action('wander').player?.wandering).toBe(true);
  now+=3000;room.update();
  expect(p.position).toEqual({x:6,y:5});
  room.update();expect(p.position).toEqual({x:6,y:5});
  a.action('down');expect(a.state().player?.wandering).toBe(false);
  const stopped={...p.position};now+=3000;room.update();expect(p.position).toEqual(stopped);
  a.action('wander');p.isAlive=false;p.stats.hp=0;now+=3000;room.update();expect(p.position).toEqual(stopped);
 }finally{clock.mockRestore();}
});

test('wander collects supplies in exploration and does not run outside the safe circle on purpose',async()=>{
 const {room,world,p,a}=await setup();
 let now=Date.now();const clock=jest.spyOn(Date,'now').mockImplementation(()=>now);
 try{
  world.items=[item('near',ItemType.CONSUMABLE,6,5,{hp:10})];
  a.action('wander');now+=3000;room.update();
  expect(p.inventory.map(i=>i.id)).toEqual(['near']);expect(p.position).toEqual({x:5,y:5});
  // Enter an actual round, then place the wanderer just outside its current radius.
  now=world.lastResetTime+300000;room.update();
  expect(world.phase).toBe('cataclysm');
  const center=world.cataclysmCircle.center;
  p.position={x:center.x+4,y:center.y};
  const before={...p.position};
  now+=3000;room.update();
  expect(Math.hypot(p.position.x-center.x,p.position.y-center.y)).toBeLessThan(Math.hypot(before.x-center.x,before.y-center.y));
 }finally{clock.mockRestore();}
});


test('room ticks synchronize player and NPC occupancy before both can move',async()=>{
 let now=1000000;
 const clock=jest.spyOn(Date,'now').mockImplementation(()=>now);
 const random=jest.spyOn(Math,'random');
 try{
  const room=await GameRoom.create('occupancy');const world=room.getGameState();
  world.npcs=[];world.buildings=[];world.items=[];
  for(const row of world.grid)for(const t of row)t.type=BiomeType.PLAIN;
  const p=createMockPlayer('a','A',{x:5,y:5});
  const npc:NPC={id:'npc-blocker',name:'Goblin',type:'monster',position:{x:5,y:6},
   stats:{hp:10,maxHp:10,attack:1,defense:0,speed:1},behavior:'wandering',lootTable:[],isAlive:true,lastMoveTime:0};
  world.npcs.push(npc);
  room.addPlayer(p);
  now+=10000;
  random.mockReturnValueOnce(0.1).mockReturnValueOnce(0.1); // chance, direction up into the player
  room.update();
  expect(npc.position).toEqual({x:5,y:6});
  npc.lastMoveTime=0;now+=10000;
  random.mockReturnValueOnce(0.1).mockReturnValueOnce(0.9); // chance, direction right
  room.update();
  expect(npc.position).toEqual({x:6,y:6});
  expect(room.movePlayer('a',{x:6,y:6})).toMatchObject({success:false,message:'Position occupied'});
 }finally{random.mockRestore();clock.mockRestore();}
});

test('wander follows a detour that starts away from supplies rather than bouncing at a wall',async()=>{
 const {room,world,p,a}=await setup();
 let now=Date.now();const clock=jest.spyOn(Date,'now').mockImplementation(()=>now);
 try{
  for(const row of world.grid)for(const tile of row)tile.type=BiomeType.MOUNTAIN;
  const corridor=[[5,5],[4,5],[4,6],[4,7],[5,7],[6,7],[7,7],[7,6],[7,5]];
  for(const [x,y] of corridor)world.grid[y][x].type=BiomeType.PLAIN;
  world.items=[item('supplies',ItemType.CONSUMABLE,7,5,{hp:10})];
  a.action('wander');
  for(const [x,y] of corridor.slice(1,-1)){
   now+=3000;room.update();expect(p.position).toEqual({x,y});
  }
  now+=3000;room.update();
  expect(p.inventory.map(i=>i.id)).toContain('supplies');
  expect(p.position).toEqual({x:7,y:6});
 }finally{clock.mockRestore();}
});

test('wander can detour around a blocked inward move without leaving storm safety',async()=>{
 const {room,world,p,a}=await setup();
 let now=Date.now();const clock=jest.spyOn(Date,'now').mockImplementation(()=>now);
 try{
  a.action('wander');
  now=world.lastResetTime+300000;room.update();
  const center=world.cataclysmCircle.center;
  expect(world.phase).toBe('cataclysm');
  p.position={x:center.x+2,y:center.y};
  world.grid[center.y][center.x+1].type=BiomeType.MOUNTAIN;
  const positions=[];
  for(let tick=0;tick<4;tick++){
   now+=3000;room.update();positions.push({...p.position});
   expect(Math.hypot(p.position.x-center.x,p.position.y-center.y))
     .toBeLessThanOrEqual(world.cataclysmCircle.radius);
  }
  expect(positions[0].x).toBe(center.x+2);
  expect(Math.abs(positions[0].y-center.y)).toBe(1);
  expect(p.position).toEqual(center);
 }finally{clock.mockRestore();}
});
