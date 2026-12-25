import type { BiomeType, Building } from '@chatterealm/shared';
import { assetConverter, paintRealmArtwork, artworkImageUrl } from './assetConverter';
import { createArtworkCache } from './artworkCache';
import { atlasSource, buildScenery, type AtlasKey, type Scenery } from './realmAtlas';
import { buildStrokeFrames } from './svgStrokeFrames';
import { inkSeed } from './cataclysmInk';

const strokeFrames=new Map<AtlasKey,HTMLImageElement[]>();
function decodeArtwork(uri:string):Promise<HTMLImageElement>{
  return new Promise((resolve,reject)=>{
    const img=new Image();
    const timer=setTimeout(()=>{img.onload=null;img.onerror=null;reject(Error('Atlas decode timeout'));},5000);
    img.onload=()=>{clearTimeout(timer);resolve(img);};
    img.onerror=()=>{clearTimeout(timer);reject(Error('Atlas decode failed'));};
    img.src=uri;
  });
}

// Separate bounded cache: scenery cannot evict player avatars. Yield before
// doing any roughification so a cold asset never interrupts the canvas pass.
const cache=createArtworkCache(async key=>{
  await new Promise<void>(resolve=>setTimeout(resolve,0));
  const source=atlasSource(key as AtlasKey);
  const options={roughness:.85,bowing:1.1,seed:inkSeed('realm-atlas:'+key)};
  const markup=source.startsWith('<svg')?
    (await assetConverter.convertSvgToRough(source,options)).svg:
    await assetConverter.fetchEmojiSvg(source,'svgmoji',{rough:true,options});
  const image=await decodeArtwork(artworkImageUrl(markup)+'#realm-'+key);
  // Only the eight native terrain/landmark illustrations need staged copies.
  // Generate their small sequence once, outside map painting, using the actual
  // vector output. A failure leaves the normal atlas artwork available.
  if(source.startsWith('<svg')){
    try{
      await new Promise<void>(resolve=>setTimeout(resolve,0));
      const frames:HTMLImageElement[]=[];
      for(const [i,frame] of buildStrokeFrames(markup).entries()){
        frames.push(await decodeArtwork(artworkImageUrl(frame)+'#realm-stroke-'+key+'-'+i));
      }
      strokeFrames.set(key as AtlasKey,frames);
    }catch{/* Normal sprite remains usable. */}
  }
  return image;
},32,2);
export function getAtlasArtwork(key:AtlasKey){return cache.get(key);}
export function drawAtlasArtwork(ctx:CanvasRenderingContext2D|undefined,key:AtlasKey,cx:number,cy:number,size:number):boolean{
  const image=getAtlasArtwork(key);
  if(!ctx||!image)return false;
  paintRealmArtwork(ctx,image,cx,cy,size);return true;
}
/** Draw the current actual vector-stroke stage, never trace or decode in paint. */
export function drawAtlasStroke(ctx:CanvasRenderingContext2D,key:AtlasKey,cx:number,cy:number,size:number,progress:number){
  const final=getAtlasArtwork(key);
  if(progress<=0||!final)return;
  if(progress>=1){paintRealmArtwork(ctx,final,cx,cy,size);return;}
  const frames=strokeFrames.get(key);
  if(!frames?.length)return;
  const frame=Math.floor(progress*(frames.length+1))-1;
  if(frame>=0)paintRealmArtwork(ctx,frames[Math.min(frame,frames.length-1)],cx,cy,size);
}
// Immutable world snapshots replace grid/buildings only when content changes.
let lastGrid:ReadonlyArray<ReadonlyArray<{type:BiomeType}>>|undefined;
let lastBuildings:ReadonlyArray<Building>|undefined;
let scenery:Scenery[]=[];
export function drawWorldScenery(ctx:CanvasRenderingContext2D,grid:ReadonlyArray<ReadonlyArray<{type:BiomeType}>>,buildings:ReadonlyArray<Building>,tile:number){
  if(grid!==lastGrid||buildings!==lastBuildings){
    scenery=buildScenery(grid,buildings);lastGrid=grid;lastBuildings=buildings;
  }
  for(const p of scenery)drawAtlasArtwork(ctx,p.key,(p.x+.5+p.offsetX)*tile,(p.y+.5+p.offsetY)*tile,p.size*tile);
}
