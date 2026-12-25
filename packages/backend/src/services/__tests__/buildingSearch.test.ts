import { GameRoom } from '../../models/GameRoom';
import { roomParticipant } from '../roomParticipant';
import { BuildingType, BiomeType } from '@chatterealm/shared';
import { LootService } from '../LootService';
import { createMockPlayer } from '../../testUtils/mockGameWorld';

test('a landmark has finite shared supplies, awarded progressively; interruption retains earned items',async()=>{
 const room=await GameRoom.create('search-test'), world=room.getGameState();
 world.buildings=[];world.items=[];world.npcs=[];
 for(const row of world.grid)for(const tile of row)tile.type=BiomeType.PLAIN;
 const p=createMockPlayer('one','One',{x:5,y:5}), other=createMockPlayer('two','Two',{x:7,y:5});
 room.addPlayer(p);room.addPlayer(other);
 world.buildings.push({id:'test-cottage',name:'Cottage',type:BuildingType.HOUSE,emoji:'🏠',description:'Fixture',position:{x:6,y:5},size:{width:1,height:1},isAccessible:false,spawnChance:1,terrainPreference:[BiomeType.PLAIN]});
 const clock=jest.spyOn(Date,'now');
 const base=world.lastResetTime;
 clock.mockReturnValue(base);
 try{
  expect(room.searchNearby(p.id)).toMatchObject({success:true});
  expect(room.searchNearby(other.id)).toMatchObject({success:false});
  expect(p.inventory).toHaveLength(0);
  clock.mockReturnValue(base+2000);room.update();
  expect(p.inventory).toHaveLength(1);
  expect(p.buildingSearch).toMatchObject({status:'searching',found:1,total:3});
  expect(room.movePlayer(p.id,{x:4,y:5}).success).toBe(true);
  expect(p.buildingSearch?.status).toBe('interrupted');
  clock.mockReturnValue(base+10000);room.update();
  expect(p.inventory).toHaveLength(1);
  expect(roomParticipant(room,other.id,'Two').action('search').message).toMatch(/Searching/);
  clock.mockReturnValue(base+14000);room.update();
  expect(other.inventory).toHaveLength(2);
  expect(other.buildingSearch).toMatchObject({status:'complete',found:2,total:2});
  expect(room.searchNearby(other.id)).toMatchObject({success:false});
  expect(world.buildings[0].suppliesRemaining).toBe(0);
  expect(new Set([...p.inventory,...other.inventory].map(i=>i.id)).size).toBe(3);
 }finally{clock.mockRestore();}
});
test('search rejects distant or unsafe locations and interrupts on death, damage, full inventory and rebirth',async()=>{
 const room=await GameRoom.create('search-interrupt'), world=room.getGameState();
 world.npcs=[];world.items=[];world.buildings=[];
 const p=createMockPlayer('one','One',{x:5,y:5});
 room.addPlayer(p);
 world.buildings.push({id:'ruin',name:'Ruins',type:BuildingType.RUINS,emoji:'🏚️',description:'Fixture',position:{x:0,y:0},size:{width:1,height:1},isAccessible:false,spawnChance:1,terrainPreference:[BiomeType.PLAIN]});
 // The procedural room can relocate the test player away from their
 // requested spawn. Base the distant fixture on the actual spawn.
 const farX=p.position.x<world.grid[0].length/2 ? world.grid[0].length-1 : 0;
 world.buildings[0].position={x:farX,y:p.position.y};
 const loot=new LootService();
 expect(loot.startLooting(p.id,'ruin',world).success).toBe(false);
 const nearX=p.position.x===world.grid[0].length-1 ? p.position.x-1 : p.position.x+1;
 world.buildings[0].position={x:nearX,y:p.position.y};
 const now=Date.now();
 expect(loot.startLooting(p.id,'ruin',world,now).success).toBe(true);
 p.stats.hp-=5;loot.update(world,now+2000);
 expect(p.buildingSearch?.status).toBe('interrupted');
 expect(p.inventory).toHaveLength(0);
 expect(loot.startLooting(p.id,'ruin',world,now+3000).success).toBe(true);
 world.phase='rebirth';loot.update(world,now+6000);
 expect(p.buildingSearch?.status).toBe('interrupted');
 expect(p.inventory).toHaveLength(0);
 world.phase='exploration';
 expect(loot.startLooting(p.id,'ruin',world,now+7000).success).toBe(true);
 p.isAlive=false;loot.update(world,now+10000);
 expect(p.buildingSearch?.status).toBe('interrupted');
 expect(p.inventory).toHaveLength(0);
 p.isAlive=true;
 p.inventory=Array.from({length:32},(_,i)=>({...loot.generateTerrainBasedLoot(p.position,BiomeType.PLAIN)!,id:'full'+i}));
 expect(loot.startLooting(p.id,'ruin',world,now+11000).success).toBe(false);
 expect(world.buildings[0].suppliesRemaining??3).toBe(3);
});
