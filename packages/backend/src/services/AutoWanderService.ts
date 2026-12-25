import { BUILDING_BLUEPRINTS, BiomeType, GAME_CONFIG, type GameWorld, type Position } from '@chatterealm/shared';
import { HAZARD_BIOMES } from './EnvironmentEffectService';

const distance=(a:Position,b:Position)=>Math.hypot(a.x-b.x,a.y-b.y);
const key=(p:Position)=>p.x+','+p.y;
const steps=[{x:1,y:0},{x:0,y:1},{x:-1,y:0},{x:0,y:-1}];
const INTERVAL=3000;
const MAX_SEARCH_CELLS=1024;

function neighbors(from:Position){
  return steps.map(step=>({x:from.x+step.x,y:from.y+step.y}));
}

function findFirstStep(start:Position,walkable:(p:Position)=>boolean,isGoal:(p:Position)=>boolean,
  score?:(p:Position)=>number):Position|undefined{
  // All wander moves cost one tick. A bounded breadth-first search finds the
  // nearest reachable pickup cell without guessing which obstacle to walk around.
  const queue=[{position:start,firstStep:start}];
  const visited=new Set([key(start)]);
  let best:Position|undefined;
  let bestScore=score?.(start)??Infinity;
  for(let i=0;i<queue.length&&i<MAX_SEARCH_CELLS;i++){
    const {position,firstStep}=queue[i];
    if(i>0){
      if(isGoal(position))return firstStep;
      const value=score?.(position);
      if(value!==undefined&&value<bestScore){
        bestScore=value;best=firstStep;
      }
    }
    for(const next of neighbors(position)){
      const k=key(next);
      if(queue.length>=MAX_SEARCH_CELLS||visited.has(k)||!walkable(next))continue;
      visited.add(k);
      queue.push({position:next,firstStep:i===0?next:firstStep});
    }
  }
  return best;
}

/** Runs on the room clock, with no independent timer or simulation. */
export class AutoWanderService {
  private nextStep = new Map<string,number>();
  public active(id:string){return this.nextStep.has(id);}
  public start(id:string,now=Date.now()){this.nextStep.set(id,now+INTERVAL);}
  public stop(id:string){this.nextStep.delete(id);}
  public update(world:GameWorld,canAct:(id:string)=>boolean,move:(id:string,p:Position)=>boolean,lootNearby:(id:string)=>boolean,now=Date.now(),hooks?:{heal?:(id:string)=>boolean;equip?:(id:string)=>boolean;search?:(id:string)=>boolean}){
    for(const [id,next] of this.nextStep){
      const player=world.players.find(p=>p.id===id);
      if(!player){this.stop(id);continue;}
      if(!canAct(id)){this.nextStep.set(id,now+INTERVAL);continue;}
      if(now<next)continue;
      this.nextStep.set(id,now+INTERVAL);

      const storm=world.phase==='cataclysm';
      if(player.stats.hp<player.stats.maxHp*0.55&&player.inventory.some(i=>String(i.type)==='consumable')&&hooks?.heal?.(id))continue;
      if(hooks?.equip?.(id)){}
      if(!storm&&lootNearby(id))continue;
      if(world.phase==='exploration'&&hooks?.search&&!player.buildingSearch){
        const nearBuilding=world.buildings.some(b=>(b.suppliesRemaining??3)>0&&player.position.x>=b.position.x-1&&player.position.x<=b.position.x+b.size.width&&player.position.y>=b.position.y-1&&player.position.y<=b.position.y+b.size.height);
        const nearHostile=world.npcs.some(n=>n.isAlive&&Math.max(Math.abs(n.position.x-player.position.x),Math.abs(n.position.y-player.position.y))<=1);
        if(nearBuilding&&!nearHostile&&hooks.search(id))continue;
      }
      const blocked=new Set([...world.players.filter(p=>p.id!==id&&p.isAlive),...world.npcs.filter(n=>n.isAlive)].map(e=>key(e.position)));
      for(const b of world.buildings){
        if(b.isPassable??BUILDING_BLUEPRINTS[b.type]?.isPassable)continue;
        for(let y=0;y<b.size.height;y++)for(let x=0;x<b.size.width;x++)blocked.add(key({x:b.position.x+x,y:b.position.y+y}));
      }

      const {center,radius}=world.cataclysmCircle;
      const limit=storm?Math.max(radius,distance(player.position,center)):Infinity;
      const isHazard=(p:Position)=>{
        const tile=world.grid[p.y]?.[p.x];
        return Boolean(tile&&HAZARD_BIOMES.has(tile.type));
      };
      const baseWalkable=(p:Position)=>{
        const tile=world.grid[p.y]?.[p.x];
        return Boolean(tile&&tile.type!==BiomeType.MOUNTAIN&&!blocked.has(key(p))&&(!storm||distance(p,center)<=limit));
      };
      const safeWalkable=(p:Position)=>baseWalkable(p)&&!isHazard(p);
      const walkable=storm?baseWalkable:safeWalkable;
      if(storm){
        // An inward destination may require a detour, but all route cells
        // remain within the safe radius (or no deeper in the storm).
        const step=findFirstStep(player.position,walkable,
          p=>p.x===center.x&&p.y===center.y,p=>distance(p,center));
        if(step)move(id,step);
        continue;
      }

      const pickupCells=new Set<string>();
      const reach=GAME_CONFIG.lootInteractionRadius;
      for(const item of world.items){
        if(!item.position||item.isHidden||!item.canBeLooted||item.revealProgress<1)continue;
        for(let y=-reach;y<=reach;y++)for(let x=-reach;x<=reach;x++){
          pickupCells.add(key({x:item.position.x+x,y:item.position.y+y}));
        }
      }
      if(pickupCells.size){
        const step=findFirstStep(player.position,safeWalkable,p=>pickupCells.has(key(p)));
        if(step&&move(id,step))continue;
      }
      const safeOptions=neighbors(player.position).filter(safeWalkable);
      const options=safeOptions.length?safeOptions:neighbors(player.position).filter(baseWalkable);
      if(!options.length)continue;
      const start=Math.floor(Math.random()*options.length);
      for(let i=0;i<options.length;i++)if(move(id,options[(start+i)%options.length]))break;
    }
  }
}
