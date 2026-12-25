import { twitchAvatarAssetUrl } from '@chatterealm/shared';
import { sanitizeSvgMarkup, svgMarkupToDataUrl } from '../vendor/sketchy-artwork/utils/roughSvg';
import { renderImageInk } from '../vendor/sketchy-artwork/utils/imageInkRenderer';
import { convertToSketchySvg, prepareRasterForTrace } from '../vendor/sketchy-artwork/utils/sketchyConverter';
import { traceRasterGeometry } from '../vendor/sketchy-artwork/utils/rasterGeometry';
import { createArtworkCache } from './artworkCache';
import { fnv1a, inkSeed } from './cataclysmInk';
import { avatarInkSeeds,boilFrameIndex } from './avatarBoil';

export interface AssetConversionOptions {
  additionalInkSeeds?: readonly number[];
  roughness?: number;
  bowing?: number;
  seed?: number;
  sketchPatterns?: boolean;
}
export interface ConvertedAsset {
  svg: string;
  inkVariants?: string[];
  canvas?: HTMLCanvasElement;
  originalSvg: string;
  options: AssetConversionOptions;
}
const MAX_SVG=512000;
const MAX_RASTER=2*1024*1024;
const localIcons = new Set('1f392 1f3da 1f3e0 1f3ea 1f3f9 1f431 1f436 1f438 1f43a 1f43b 1f47a 1f480 1f577 1f5e1 1f600 1f608 1f63a 1f642 1f6e1 1f920 1f977 1f984 1f98a 1f9cc 1f9d1 1f9d9-200d-2642 1f9d9 1f9df 1f9ea 2694'.split(' '));
const iconKey=(emoji:string)=>Array.from(emoji).filter(c=>c!=='\uFE0F').map(c=>c.codePointAt(0)!.toString(16)).join('-');
const inkOptions=(options:AssetConversionOptions,source:string)=>({
  vectorStyle:'noto' as const, roughness:options.roughness??1.2,
  bowing:options.bowing??1.5, fillWeight:1.5, strokeWidth:1.1,
  seed:options.seed&&options.seed>0?options.seed:inkSeed(source),
  ...(options.sketchPatterns===false?{roughOptions:{fillStyle:'solid' as const}}:{})
});

function rasterIdentity(source:string|HTMLImageElement|ImageData):string{
  if(typeof source==='string')return source;
  if('data' in source){
    const step=Math.max(1,Math.floor(source.data.length/2048));
    const hash=fnv1a(source.data,step);
    return `image-data:${source.width}x${source.height}:${source.data.length}:${hash}`;
  }
  return `image:${source.src||'anonymous'}:${source.width}x${source.height}`;
}

function loadImage(src:string):Promise<HTMLImageElement>{
  return new Promise((resolve,reject)=>{
    const img=new Image();
    const cleanup=()=>{clearTimeout(timer);img.onload=null;img.onerror=null;};
    const timer=setTimeout(()=>{cleanup();img.src='';reject(Error('Artwork decode timed out'));},5000);
    img.onload=()=>{cleanup();resolve(img);};
    img.onerror=()=>{cleanup();reject(Error('Artwork decode failed'));};
    img.src=src;
  });
}

export const artworkImageUrl=(source:string)=>source.startsWith('data:image/')?source:svgMarkupToDataUrl(source);
export const avatarImageUrl=(source:string|undefined):string|undefined=>{
  const value=source?.trim();
  if(!value)return;
  if(value.startsWith('<svg')||value.startsWith('data:image/'))return artworkImageUrl(value);
};

async function emojiPixels(emoji:string):Promise<ImageData>{
  if(!emoji||emoji.length>64||!/[\p{Emoji}]/u.test(emoji))throw Error('Unsupported avatar');
  const canvas=document.createElement('canvas');canvas.width=canvas.height=96;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  if(!ctx)throw Error('Canvas unavailable');
  ctx.font='72px "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(emoji,48,48);
  return ctx.getImageData(0,0,96,96);
}

export class AssetConverterService {
  async convertSvgToRough(svgString:string,options:AssetConversionOptions={}):Promise<ConvertedAsset>{
    const originalSvg=sanitizeSvgMarkup(svgString);
    const svg=renderImageInk(originalSvg,inkOptions(options,originalSvg));
    if(svg.length>MAX_SVG)throw Error('Rough artwork exceeds 512 KB');
    const inkVariants:string[]=[];
    for(const seed of (options.additionalInkSeeds??[]).slice(0,3)){
      await new Promise<void>(resolve=>setTimeout(resolve,0));
      const variant=renderImageInk(originalSvg,inkOptions({...options,seed},originalSvg));
      if(variant.length>MAX_SVG)break;
      inkVariants.push(variant);
    }
    return {svg,originalSvg,options,inkVariants};
  }
  async convertRasterToRough(source:string|HTMLImageElement|ImageData,options:AssetConversionOptions={}):Promise<ConvertedAsset>{
    if(typeof source==='string'&&!/^(blob:|data:image\/(png|jpeg|webp|gif);)/i.test(source))throw Error('Use local raster artwork');
    const image=typeof source==='string'?await loadImage(source):source;
    if(image.width>4096||image.height>4096||!image.width||!image.height)throw Error('Artwork dimensions must be 1–4096 pixels');
    const result=await convertToSketchySvg(image,{size:96,...inkOptions(options,rasterIdentity(source)),additionalInkSeeds:options.additionalInkSeeds});
    if(!result.svg||result.fallbackSrc)throw Error('Raster tracing did not produce vector artwork');
    if(result.svg.length>MAX_SVG)throw Error('Rough artwork exceeds 512 KB');
    return {svg:result.svg,inkVariants:result.inkVariants?.filter(s=>s.length<=MAX_SVG),originalSvg:typeof source==='string'&&source.startsWith('data:')?source:'',options};
  }
  async convertTwitchAvatar(ref:string,options:AssetConversionOptions={}):Promise<ConvertedAsset>{
    const url=twitchAvatarAssetUrl(ref);
    if(!url)throw Error('Unknown emote reference');
    // Only a provider-derived CDN path; never fetch a URL supplied in chat.
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),6000);
    let objectUrl:string|undefined;
    try{
      const response=await fetch(url,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});
      const type=response.headers.get('content-type')?.split(';')[0]??'';
      if(!response.ok||!['image/png','image/jpeg','image/webp','image/gif'].includes(type)||!response.body)
        throw Error('Emote image unavailable');
      const reader=response.body.getReader();
      const parts:Uint8Array<ArrayBuffer>[]=[];
      let bytes=0;
      try{
        while(true){
          const {done,value}=await reader.read();
          if(done)break;
          bytes+=value.byteLength;
          if(bytes>512*1024)throw Error('Emote image too large');
          parts.push(new Uint8Array(value));
        }
      }finally{await reader.cancel().catch(()=>{});}
      objectUrl=URL.createObjectURL(new Blob(parts,{type}));
      return await this.convertRasterToRough(objectUrl,{seed:inkSeed(ref),...options});
    }finally{clearTimeout(timer);if(objectUrl)URL.revokeObjectURL(objectUrl);}
  }
  async convertFile(file:File,options:AssetConversionOptions={}):Promise<ConvertedAsset>{
    if(file.type==='image/svg+xml'||/\.svg$/i.test(file.name)){
      if(file.size>MAX_SVG)throw Error('SVG exceeds 512 KB');
      return this.convertSvgToRough(await file.text(),options);
    }
    if(!['image/png','image/jpeg','image/webp','image/gif'].includes(file.type)||file.size>MAX_RASTER)
      throw Error('Choose SVG, PNG, JPG, WebP or GIF (raster limit 2 MB)');
    const data=await new Promise<string>((resolve,reject)=>{
      const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=()=>reject(Error('Could not read image'));r.readAsDataURL(file);
    });
    return this.convertRasterToRough(data,options);
  }
  private async localEmojiSource(emoji:string):Promise<string|undefined>{
    const key=iconKey(emoji);
    if(!localIcons.has(key))return;
    try{
      const response=await fetch(import.meta.env.BASE_URL+'realm-emoji/'+key+'.svg');
      if(response.ok)return sanitizeSvgMarkup(await response.text());
    }catch{/* Fall back to local glyph pixels. */}
  }
  async convertEmojiArtwork(emoji:string,options:AssetConversionOptions={}):Promise<ConvertedAsset>{
    const source=await this.localEmojiSource(emoji);
    if(source)return this.convertSvgToRough(source,options);
    return this.convertRasterToRough(await emojiPixels(emoji),{seed:inkSeed('emoji:'+iconKey(emoji)),...options});
  }
  async fetchEmojiSvg(emoji:string,_collection:'svgmoji'='svgmoji',opts?:{rough?:boolean;preset?:'sketch'|'cartoon'|'technical'|'wild';options?:AssetConversionOptions}):Promise<string>{
    const options=opts?.options??(opts?.preset?this.getPresetOptions(opts.preset):{});
    if(opts?.rough)return (await this.convertEmojiArtwork(emoji,options)).svg;
    const source=await this.localEmojiSource(emoji);
    if(source)return source;
    const pixels=await emojiPixels(emoji);
    const prepared=await prepareRasterForTrace(pixels,96);
    const geometry=await traceRasterGeometry(prepared.inkPixels,prepared.traceWidth,prepared.traceHeight);
    if(!geometry.svg)throw Error('Unable to trace emoji');
    return sanitizeSvgMarkup(geometry.svg.replace(/<svg(?=[\s>])(?![^>]*xmlns\s*=)/,'<svg xmlns="http://www.w3.org/2000/svg"'));
  }
  async convertSvgToCanvas(source:string,options:AssetConversionOptions={}):Promise<ConvertedAsset>{
    const result=await this.convertSvgToRough(source,options);
    const img=await loadImage(svgMarkupToDataUrl(result.svg));
    const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
    const ctx=canvas.getContext('2d');
    if(!ctx)throw Error('Canvas unavailable');
    const scale=128/Math.max(img.naturalWidth,img.naturalHeight,1);
    const w=img.naturalWidth*scale,h=img.naturalHeight*scale;
    ctx.drawImage(img,(128-w)/2,(128-h)/2,w,h);
    return {...result,canvas};
  }
  validateSvg(source:string):boolean{try{sanitizeSvgMarkup(source);return true;}catch{return false;}}
  /**
   * Get default conversion options
   */
  getDefaultOptions(): AssetConversionOptions {
    return {
      roughness: 1,
      bowing: 1,
      sketchPatterns: true
    };
  }

  /**
   * Get preset options for different styles
   */
  getPresetOptions(preset: 'sketch' | 'cartoon' | 'technical' | 'wild'): AssetConversionOptions {
    const presets = {
      sketch: {
        roughness: 1.5,
        bowing: 1,
        sketchPatterns: true
      },
      cartoon: {
        roughness: 0.5,
        bowing: 2,
        seed: 42,
        sketchPatterns: true
      },
      technical: {
        roughness: 0.3,
        bowing: 0.5,
        seed: 123,
        sketchPatterns: false
      },
      wild: {
        roughness: 3,
        bowing: 3,
        sketchPatterns: true
      }
    };

    return { ...this.getDefaultOptions(), ...presets[preset] };
  }
}


export const assetConverter=new AssetConverterService();
const artworkCache=createArtworkCache<HTMLImageElement[]>(async key=>{
  const mode=key[0],source=key.slice(1);
  const twitch=Boolean(twitchAvatarAssetUrl(source));
  const [seed,...extra]=avatarInkSeeds(source);
  const options=mode==='b'?{seed,additionalInkSeeds:extra}:{};
  const result=mode==='r'?{svg:sanitizeSvgMarkup(source),inkVariants:[]}:twitch?
    await assetConverter.convertTwitchAvatar(source,options):
    source.trim().startsWith('<')?await assetConverter.convertSvgToRough(source,options):
    /^data:image\/(png|jpeg|webp|gif);/i.test(source)?await assetConverter.convertRasterToRough(source,options):
    await assetConverter.convertEmojiArtwork(source,options);
  const frames:HTMLImageElement[]=[];
  for(const [index,svg] of [result.svg,...(result.inkVariants??[])].entries()){
    const suffix=twitch?'#realm-avatar-'+source.slice('emote:twitch:'.length)+(index?'-boil-'+index:''):index?'#realm-boil-'+index:'';
    try{frames.push(await loadImage(svgMarkupToDataUrl(svg)+suffix));}
    catch(error){if(!frames.length)throw error;break;}
  }
  return frames;
});
export function getRealmArtwork(source:string,alreadyRough=false):HTMLImageElement|undefined{
  if(!source||source.length>MAX_SVG)return;
  return artworkCache.get((alreadyRough?'r':'s')+source)?.[0];
}
let reducedMotion:MediaQueryList|undefined;
export function getRealmAvatar(source:string,playerId:string,timeMs:number):HTMLImageElement|undefined{
  if(!source||source.length>MAX_SVG)return;
  // Uploaded pre-roughened SVG has no original geometry; avoid double-roughening.
  if(source.startsWith('<svg'))return getRealmArtwork(source,true);
  const frames=artworkCache.get('b'+source);
  if(!frames?.length)return;
  reducedMotion??=window.matchMedia('(prefers-reduced-motion: reduce)');
  return frames[boilFrameIndex(timeMs,inkSeed(playerId)%frames.length,frames.length,reducedMotion.matches)];
}
export function paintRealmArtwork(ctx:CanvasRenderingContext2D,image:HTMLImageElement,cx:number,cy:number,size:number){
  const scale=size/Math.max(image.naturalWidth,image.naturalHeight,1);
  const w=image.naturalWidth*scale,h=image.naturalHeight*scale;
  ctx.drawImage(image,cx-w/2,cy-h/2,w,h);
}
