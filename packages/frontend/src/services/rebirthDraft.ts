import { BIOME_RENDER_CONFIGS, type GameWorld, type Position } from '@chatterealm/shared';
import { drawingProgress } from './rebirthDrawing';
import { buildScenery, landmarkArtwork, equipmentArtwork, type AtlasKey } from './realmAtlas';
import { drawAtlasStroke } from './realmAtlasRenderer';

type Segment=[number,number,number,number];
type Detail={key:AtlasKey;cx:number;cy:number;size:number};
export interface CellDraft {
  outline:Segment[]; hatch:Segment[]; color:string; border:string; solid:boolean; details:Detail[];
}
const key=(p:Position)=>p.x+','+p.y;
const edges:ReadonlyArray<{dx:number;dy:number;line:Segment}>=[
  {dx:0,dy:-1,line:[0,0,1,0]}, {dx:1,dy:0,line:[1,0,1,1]},
  {dx:0,dy:1,line:[1,1,0,1]}, {dx:-1,dy:0,line:[0,1,0,0]}
];

/** Build only from committed, visible terrain. Covered neighbors cannot
 * influence an outline until their own authoritative reveal. */
export function buildCellDrafts(world:GameWorld,positions:Position[],covered:Set<string>):Map<string,CellDraft>{
  const drafts=new Map<string,CellDraft>();
  for(const p of positions){
    if(covered.has(key(p)))continue;
    const tile=world.grid[p.y]?.[p.x];if(!tile)continue;
    const config=BIOME_RENDER_CONFIGS[tile.type];
    const outline=edges.filter(({dx,dy})=>{
      const neighbor={x:p.x+dx,y:p.y+dy};
      return !covered.has(key(neighbor))&&world.grid[neighbor.y]?.[neighbor.x]?.type!==tile.type;
    }).map(e=>e.line);
    const hatch:Segment[]=[];
    const solid=config.fillPattern==='solid';
    if(solid){
      for(let i=0;i<4;i++)hatch.push([.1+i*.12,.2+i*.17,.53+i*.12,.2+i*.17]);
    }else{
      const reverse=config.hachureAngle<0;
      for(let i=-3;i<=5;i++){
        const y=i*.22;
        hatch.push(reverse?[0,y+1,1,y]:[0,y,1,y+1]);
      }
      if(config.fillPattern==='cross-hatch'){
        for(let i=-2;i<=4;i++){const y=i*.28;hatch.push([0,y+1,1,y]);}
      }
    }
    drafts.set(key(p),{outline,hatch,color:config.colors.primary,border:config.colors.border,solid,details:[]});
  }
  if(!drafts.size)return drafts;
  for(const scene of buildScenery(world.grid,world.buildings)){
    drafts.get(key(scene))?.details.push({key:scene.key,cx:.5+scene.offsetX,cy:.5+scene.offsetY,size:scene.size});
  }
  for(const b of world.buildings){
    const icon=landmarkArtwork(b.type);
    if(icon&&!b.roughSvg&&b.size.width===1&&b.size.height===1)drafts.get(key(b.position))?.details.push({key:icon,cx:.5,cy:.5,size:.96});
  }
  for(const item of world.items){
    if(item.position&&!item.isHidden&&item.revealProgress>=1)drafts.get(key(item.position))?.details.push({key:equipmentArtwork(item.type),cx:.5,cy:.5,size:.58});
  }
  return drafts;
}

function strokeSegments(ctx:CanvasRenderingContext2D,segments:Segment[],progress:number){
  const amount=progress*segments.length;
  ctx.beginPath();
  for(let i=0;i<Math.ceil(amount)&&i<segments.length;i++){
    const [x1,y1,x2,y2]=segments[i],part=Math.min(1,amount-i);
    ctx.moveTo(x1,y1);ctx.lineTo(x1+(x2-x1)*part,y1+(y2-y1)*part);
  }
  ctx.stroke();
}
/** A temporary paper layer: border strokes, wash/hatching and the actual
 * atlas vector frames. The base map remains authoritative beneath it. */
export function paintCellDraft(ctx:CanvasRenderingContext2D,draft:CellDraft,p:Position,tile:number,progress:ReturnType<typeof drawingProgress>){
  if(progress.paper<=0)return;
  ctx.save();
  ctx.translate(p.x*tile,p.y*tile);ctx.scale(tile,tile);
  ctx.beginPath();ctx.rect(0,0,1,1);ctx.clip();
  ctx.globalAlpha=progress.paper;ctx.fillStyle='#f0e7d3';ctx.fillRect(0,0,1,1);
  ctx.globalAlpha=progress.paper*progress.hatch*(draft.solid ? .90 : .19);
  ctx.fillStyle=draft.color;ctx.fillRect(0,0,1,1);
  ctx.globalAlpha=progress.paper;ctx.strokeStyle=draft.border;
  ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=Math.max(.016,1/tile);
  if(progress.outline>0)strokeSegments(ctx,draft.outline,progress.outline);
  ctx.strokeStyle=draft.color;ctx.lineWidth=Math.max(.012,.7/tile);
  if(progress.hatch>0)strokeSegments(ctx,draft.hatch,progress.hatch);
  for(const detail of draft.details){
    drawAtlasStroke(ctx,detail.key,detail.cx,detail.cy,detail.size,progress.details);
  }
  ctx.restore();
}
