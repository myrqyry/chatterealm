import { createHash } from 'node:crypto';
import { BiomeType, GAME_CONFIG, getRebirthOrder } from '@chatterealm/shared';
import { generateRegion, selectNewRegion } from '../regionPlan';
import { GameRoom } from '../../models/GameRoom';
import { createMockPlayer } from '../../testUtils/mockGameWorld';

const key=(x:number,y:number)=>x+','+y;
const neighbors=[[1,0],[-1,0],[0,1],[0,-1]];
function connected(cells: Set<string>) {
  const first=cells.values().next().value;
  if (!first) return false;
  const seen=new Set([first]), queue=[first];
  for (let i=0;i<queue.length;i++) {
    const [x,y]=queue[i].split(',').map(Number);
    for (const [dx,dy] of neighbors) {
      const k=key(x+dx,y+dy);
      if(cells.has(k)&&!seen.has(k)){seen.add(k);queue.push(k);}
    }
  }
  return seen.size===cells.size;
}
test('preserves seeded terrain, landmarks and loot in current and replacement regions',()=>{
  const plans=[];
  for(const [width,height] of [[1,1],[2,6],[8,5],[20,15],[25,19]]){
    for(const seed of [0,1,5,10,100,0xffff_ffff]){
      const reserved=[{x:0,y:0},{x:width>>1,y:height>>1},{x:width-1,y:height-1}];
      const current=generateRegion(width,height,seed,reserved);
      plans.push(current,selectNewRegion(current.grid,seed,reserved));
    }
  }
  // Golden digest from the previous implementation; includes the full plan,
  // entity order and IDs, not just a reduced set of biome counts.
  expect(createHash('sha256').update(JSON.stringify(plans)).digest('hex'))
    .toBe('3b1216dca5b4e9708f0f09ba9664703e848d10fa8722b6506da98e572c83b4d3');
});
test('seeded landscapes have continuous rivers, traversable terrain and reachable landmarks',()=>{
  for(let seed=1;seed<=25;seed++){
    const plan=generateRegion(20,15,seed,[{x:10,y:7}]);
    expect(plan).toEqual(generateRegion(20,15,seed,[{x:10,y:7}]));
    const cells=plan.grid.flat();
    expect(new Set(cells.map(t=>t.type)).size).toBeGreaterThanOrEqual(4);
    const river=new Set(cells.filter(t=>t.type===BiomeType.RIVER).map(t=>key(t.position.x,t.position.y)));
    expect(connected(river)).toBe(true);
    expect(cells.some(t=>t.type===BiomeType.RIVER&&t.position.y===0)).toBe(true);
    expect(cells.some(t=>t.type===BiomeType.RIVER&&t.position.y===14)).toBe(true);
    const blocked=new Set(plan.buildings.map(b=>key(b.position.x,b.position.y)));
    expect(plan.buildings.length).toBeGreaterThanOrEqual(3);
    expect(blocked.size).toBe(plan.buildings.length);
    expect(blocked.has('10,7')).toBe(false);
    const walkable=new Set(cells.filter(t=>t.type!==BiomeType.MOUNTAIN&&!blocked.has(key(t.position.x,t.position.y))).map(t=>key(t.position.x,t.position.y)));
    expect(walkable.has('10,7')).toBe(true);
    expect(connected(walkable)).toBe(true);
    expect(plan.lootSpots.length).toBeGreaterThanOrEqual(plan.buildings.length);
    expect(plan.lootSpots.every(p=>walkable.has(key(p.x,p.y)))).toBe(true);
    for (const b of plan.buildings) expect(plan.lootSpots.some(p=>Math.abs(p.x-b.position.x)+Math.abs(p.y-b.position.y)===1)).toBe(true);
    const forest=cells.filter(t=>t.type===BiomeType.FOREST);
    expect(forest.length).toBeGreaterThan(8);
    expect(forest.filter(t=>neighbors.some(([dx,dy])=>plan.grid[t.position.y+dy]?.[t.position.x+dx]?.type===BiomeType.FOREST)).length/forest.length).toBeGreaterThan(0.85);
  }
  const old=generateRegion(20,15,5);
  const next=selectNewRegion(old.grid,5);
  expect(next.seed).not.toBe(old.seed);
  expect(next.grid.flat().filter(t=>t.type!==old.grid[t.position.y][t.position.x].type).length).toBeGreaterThanOrEqual(90);
});
test('rebirth reveals one precomputed region in perimeter order, including reachable landmarks', async()=>{
  let now=1000000; const clock=jest.spyOn(Date,'now').mockImplementation(()=>now);
  try{
    const room=await GameRoom.create('region');const world=room.getGameState();
    expect(world.buildings.length).toBeGreaterThan(0);
    room.addPlayer(createMockPlayer('a','A',world.cataclysmCircle.center));
    const before=world.grid.map(row=>row.map(t=>t.type));
    now+=GAME_CONFIG.cataclysmDuration;room.update();
    now+=GAME_CONFIG.cataclysmDuration;room.update();
    expect(world.phase).toBe('rebirth');expect(world.buildings).toHaveLength(0);
    now+=7500;room.update();
    const revealed=new Set(getRebirthOrder(world.grid,world.cataclysmCircle.center).slice(0,world.rebirth!.revealedCells).map(p=>key(p.x,p.y)));
    expect(world.buildings.every(b=>revealed.has(key(b.position.x,b.position.y)))).toBe(true);
    expect(world.items.every(i=>i.position&&revealed.has(key(i.position.x,i.position.y)))).toBe(true);
    const half=world.grid.map(row=>row.map(t=>t.type));
    now+=7500;room.update();
    expect(world.phase).toBe('exploration');
    expect(world.buildings.length).toBeGreaterThan(0);
    expect(world.grid.flat().filter(t=>t.type!==before[t.position.y][t.position.x]).length).toBeGreaterThanOrEqual(90);
    expect(world.grid.flat().filter(t=>revealed.has(key(t.position.x,t.position.y))).every(t=>t.type===half[t.position.y][t.position.x])).toBe(true);
  }finally{clock.mockRestore();}
});
