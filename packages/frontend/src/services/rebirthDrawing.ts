import { getRebirthOrder, type GameWorld } from '@chatterealm/shared';
import { inkSeed, type InkCell } from './cataclysmInk';

export const DRAW_MS=1000;
export const BATCH_SPAN_MS=740;
export interface DrawingCell extends InkCell { startedAt:number }
const key=(p:{x:number;y:number})=>p.x+','+p.y;
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
const stage=(p:number,a:number,b:number)=>clamp((p-a)/(b-a));

/** Local animation never advances the authoritative reveal prefix. */
export class RebirthTimeline {
  private previous?:{id:string;reset:number;phase:GameWorld['phase'];cycle?:number;endsAt?:number;count:number};
  private active=new Map<string,DrawingCell>();
  update(world:GameWorld,now:number,reduced=false):DrawingCell[]{
    const old=this.previous;
    const cycle=world.rebirth?.startedAt;
    const count=world.phase==='rebirth'?(world.rebirth?.revealedCells??0):world.grid.reduce((n,row)=>n+row.length,0);
    const same=old?.id===world.id&&old.reset===world.lastResetTime;
    // A reconnect long after the last known rebirth must not replay an old
    // animation on an unrelated region. Allow normal delayed server ticks.
    const finishing=old?.id===world.id&&old.phase==='rebirth'&&world.phase==='exploration'&&
      old.endsAt!==undefined&&world.lastResetTime>=old.endsAt&&world.lastResetTime<=old.endsAt+10000;
    const continuous=same&&old?.phase==='rebirth'&&world.phase==='rebirth'&&old.cycle===cycle;
    if((!same&&!finishing)||world.phase==='cataclysm'||(world.phase==='rebirth'&&!continuous)|| (continuous&&count<old!.count)||reduced)this.active.clear();
    if(!reduced&&(continuous||finishing)&&count>old!.count){
      const order=getRebirthOrder(world.grid,world.cataclysmCircle.center);
      const released=order.slice(old!.count,count);
      // Bounded stagger distributes a server batch across the time between ticks.
      const span=Math.min(BATCH_SPAN_MS,Math.max(0,released.length-1)*38);
      for(let i=0;i<released.length;i++){
        const p=released[i];
        this.active.set(key(p),{...p,chaos:1,opacity:1,seed:inkSeed(world.id+':'+old!.reset+':'+key(p)),
          startedAt:now+span*i/Math.max(1,released.length-1)});
      }
    }
    this.previous={id:world.id,reset:world.lastResetTime,phase:world.phase,cycle,endsAt:world.rebirth?.endsAt,count};
    return this.pending(now);
  }
  pending(now:number):DrawingCell[]{
    for(const [k,c] of this.active)if(now>=c.startedAt+DRAW_MS)this.active.delete(k);
    return [...this.active.values()];
  }
}
export function drawingProgress(start:number,now:number){
  const p=clamp((now-start)/DRAW_MS);
  return {ink:1-stage(p,0,.18),outline:stage(p,.16,.40),hatch:stage(p,.35,.65),
    details:stage(p,.55,.91),paper:1-stage(p,.88,1)};
}
