import { describe, expect, it } from 'vitest';
import { BiomeType, type GameWorld } from '@chatterealm/shared';
import { buildInkCells } from '../cataclysmInk';
import { RebirthTimeline, drawingProgress, DRAW_MS, BATCH_SPAN_MS } from '../rebirthDrawing';
import { buildStrokeFrames } from '../svgStrokeFrames';
import { buildCellDrafts } from '../rebirthDraft';

const grid=Array.from({length:5},(_,y)=>Array.from({length:5},(_,x)=>({position:{x,y},type:BiomeType.FOREST,movementCost:1,defenseBonus:0,visibilityModifier:1})));
const base:GameWorld={id:'world',grid,players:[],items:[],npcs:[],buildings:[],phase:'rebirth',worldAge:100,lastResetTime:1,cataclysmCircle:{center:{x:2,y:2},radius:0,isActive:false,shrinkRate:1,nextShrinkTime:0},cataclysmRoughnessMultiplier:4};
const snapshot=(count:number):GameWorld=>({...base,rebirth:{startedAt:100,endsAt:15100,revealedCells:count,totalCells:25}});
describe('rebirth drawing timeline',()=>{
  it('stages only newly authoritative cells and retains their timestamps across snapshots',()=>{
    const t=new RebirthTimeline();
    t.update(snapshot(0),100);
    const first=t.update(snapshot(4),200);
    expect(first).toHaveLength(4);
    expect(first.every(c=>!buildInkCells(snapshot(4)).some(b=>b.x===c.x&&b.y===c.y))).toBe(true);
    expect(first[0].startedAt).toBe(200);
    expect(first[3].startedAt).toBeGreaterThan(first[0].startedAt);
    const next=t.update(snapshot(8),300);
    expect(next).toHaveLength(8);
    expect(next.slice(0,4)).toEqual(first);
    expect(t.update(snapshot(8),300+DRAW_MS+BATCH_SPAN_MS)).toHaveLength(0);
  });
  it('does not replay history on late join, rolls back pending masks on older snapshots and honors reduced motion',()=>{
    const t=new RebirthTimeline();
    expect(t.update(snapshot(4),0)).toHaveLength(0);
    expect(t.update(snapshot(8),10)).toHaveLength(4);
    expect(t.update(snapshot(4),20)).toHaveLength(0);
    expect(t.update(snapshot(12),30,true)).toHaveLength(0);
    expect(t.update(snapshot(16),40,false)).toHaveLength(4);
    expect(t.update({...snapshot(16),id:'other'},50)).toHaveLength(0);
  });
  it('draws the last batch at completion but never animates an unrelated world reset',()=>{
    const t=new RebirthTimeline();
    t.update(snapshot(20),0);
    const end={...base,phase:'exploration' as const,lastResetTime:15100,rebirth:null};
    const stale=new RebirthTimeline();
    stale.update(snapshot(20),0);
    expect(stale.update({...end,lastResetTime:90000},100)).toHaveLength(0);
    expect(t.update(end,100)).toHaveLength(5);
    expect(t.update(end,120)).toHaveLength(5);
    expect(t.update({...end,lastResetTime:30000},130)).toHaveLength(0);
    expect(drawingProgress(100,100).ink).toBe(1);
    const outline=drawingProgress(100,100+DRAW_MS*.33);
    expect(outline.outline).toBeGreaterThan(0);
    expect(outline.details).toBe(0);
    const details=drawingProgress(100,100+DRAW_MS*.75);
    expect(details.details).toBeGreaterThan(0);
    expect(drawingProgress(100,100+DRAW_MS).paper).toBe(0);
  });
});
describe('vector path drawing frames',()=>{
  it('reveals actual paths in paint order, with normalized partial stroke lengths',()=>{
    const source='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><g transform="translate(1 2)"><path d="M0 0L32 32" fill="none" stroke="#333"/><path d="M8 8L20 20L8 20Z" fill="#abc"/></g></svg>';
    const frames=buildStrokeFrames(source,4);
    expect(frames).toHaveLength(3);
    const read=(s:string)=>new DOMParser().parseFromString(s,'image/svg+xml');
    const first=read(frames[0]),last=read(frames[2]);
    expect(first.querySelectorAll('path')).toHaveLength(2);
    expect(first.querySelector('path')?.getAttribute('pathLength')).toBe('1');
    expect(first.querySelector('path')?.getAttribute('stroke-dashoffset')).toBe('0.5');
    expect(first.querySelectorAll('path')[1].getAttribute('visibility')).toBe('hidden');
    expect(last.querySelectorAll('path')[1].getAttribute('fill')).toBe('none');
    expect(last.querySelectorAll('path')[1].getAttribute('stroke')).toBe('#abc');
    expect(last.querySelector('g')?.getAttribute('transform')).toBe('translate(1 2)');
  });
});
it('drafts only released cells, keeps scenery within its tile and never outlines a covered neighbor',()=>{
  const world=snapshot(4);
  const covered=new Set(buildInkCells(world).map(c=>c.x+','+c.y));
  const drafts=buildCellDrafts(world,[{x:0,y:0},{x:2,y:2}],covered);
  expect(drafts.size).toBe(1);
  expect(drafts.get('0,0')?.outline).toHaveLength(2);
  expect(drafts.get('0,0')?.details.every(d=>d.cx-d.size/2>=0&&d.cx+d.size/2<=1)).toBe(true);
});
