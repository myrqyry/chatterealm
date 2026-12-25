import { BiomeType, BuildingType, ItemType, type Position, type Building, type NPC } from '@chatterealm/shared';
import { inkSeed } from './cataclysmInk';

// A compact, original map illustration set. Native paths go through the same
// Roughifier as imported raster artwork, without unnecessary raster tracing.
const svg=(body:string)=>'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'+body+'</svg>';
const pine=svg('<path d="M28 43L29 59H36L35 43Z" fill="#926e4d" stroke="#574637" stroke-width="1.4"/><path d="M32 3L47 25H41L54 43H10L23 25H17Z" fill="#527f64" stroke="#344f42" stroke-width="1.6"/><path d="M32 9L24 23M32 27L19 39" fill="none" stroke="#a7ba82" stroke-width="2"/>');
const oak=svg('<path d="M28 36L27 57H36L35 37M31 44L41 32" fill="#9f7452" stroke="#604a38" stroke-width="2"/><path d="M13 39Q3 32 12 22Q10 10 24 10Q35 0 44 12Q57 11 56 26Q64 41 49 45Q40 50 31 44Q19 50 13 39Z" fill="#85a06b" stroke="#435b42" stroke-width="1.5"/><path d="M17 26Q21 15 29 17M35 12Q42 12 46 19" fill="none" stroke="#d3d7a1" stroke-width="2"/>');
const mountain=svg('<path d="M3 52L24 17L33 31L43 6L61 52Z" fill="#a5a1a0" stroke="#57585d" stroke-width="1.6"/><path d="M13 36L24 17L30 28L23 26L20 34ZM35 25L43 6L53 31L45 24L41 28Z" fill="#eee6d8" stroke="#777578" stroke-width="1"/><path d="M26 39L19 51M43 32L36 51" stroke="#73717b" fill="none" stroke-width="1.5"/>');
const hill=svg('<path d="M4 47Q12 24 26 29Q40 10 60 47Z" fill="#b4ad75" stroke="#77774e" stroke-width="1.4"/><path d="M17 42Q28 25 39 31M42 37L48 43" fill="none" stroke="#ded7a2" stroke-width="2"/>');
const grass=svg('<path d="M31 51Q29 31 14 22Q17 43 31 51M32 51Q39 25 53 17Q51 40 32 51M32 49Q27 20 35 7Q43 28 32 49" fill="#88966a" stroke="#697c53" stroke-width="1.5"/>');
const flower=svg('<path d="M32 55V31M32 43Q22 35 18 25M32 47Q42 39 46 29" fill="none" stroke="#697c53" stroke-width="2" stroke-linecap="round"/><circle cx="32" cy="22" r="7" fill="#d99aa8" stroke="#9b6f7d" stroke-width="1.4"/><circle cx="22" cy="28" r="6" fill="#e7c6c5" stroke="#9b6f7d" stroke-width="1.2"/><circle cx="43" cy="30" r="6" fill="#e7c6c5" stroke="#9b6f7d" stroke-width="1.2"/><circle cx="32" cy="22" r="2.5" fill="#f0d58a"/>');
const ripple=svg('<path d="M7 25Q18 17 29 25T51 25M13 37Q23 30 33 37T55 37M7 49Q18 42 29 49T51 49" fill="none" stroke="#6b9eaa" stroke-width="2" stroke-linecap="round"/>');
const pebble=svg('<path d="M9 43Q13 29 27 30Q41 25 55 39Q48 53 29 51Q15 54 9 43Z" fill="#c5b8a4" stroke="#807466" stroke-width="1.5"/><path d="M18 37Q27 31 36 35M31 45Q39 40 47 42" fill="none" stroke="#a29482" stroke-width="1.4" stroke-linecap="round"/>');
const cottage=svg('<path d="M10 30L32 13L54 30V57H10Z" fill="#e4c89b" stroke="#5c4838" stroke-width="1.5"/><path d="M4 31L32 7L60 31L54 35L32 17L10 35Z" fill="#b67657" stroke="#684537" stroke-width="1.5"/><path d="M44 17V6H51V23" fill="#9a7967" stroke="#5c4838" stroke-width="1.4"/><rect x="27" y="40" width="11" height="17" fill="#806044" stroke="#5c4838"/><rect x="15" y="36" width="9" height="10" fill="#f4e6b1" stroke="#6f5643"/><rect x="41" y="36" width="9" height="10" fill="#f4e6b1" stroke="#6f5643"/><path d="M19 36V46M15 41H24M45 36V46M41 41H50" fill="none" stroke="#6f5643"/>');
const shop=svg('<rect x="9" y="23" width="46" height="34" fill="#e2cbaa" stroke="#665443" stroke-width="1.6"/><path d="M5 23L13 10H51L59 23Z" fill="#64847e" stroke="#455f59" stroke-width="1.6"/><path d="M7 24H57L61 37H3Z" fill="#e6b877" stroke="#785b42" stroke-width="1.5"/><path d="M14 24L12 37M26 24L25 37M38 24L39 37M50 24L52 37" stroke="#9c6748" fill="none" stroke-width="3"/><rect x="25" y="40" width="14" height="17" fill="#80654c" stroke="#5d4939"/><rect x="13" y="41" width="9" height="8" fill="#8db2ae" stroke="#5d4939"/><rect x="42" y="41" width="9" height="8" fill="#8db2ae" stroke="#5d4939"/>');
const ruins=svg('<path d="M5 55V30H12V14H25V25H36V8H50V30H59V55Z" fill="#beb4a0" stroke="#6e655b" stroke-width="1.6"/><path d="M25 55V41Q32 29 39 41V55Z" fill="#746b61" stroke="#6e655b"/><path d="M12 24H25M36 19H50M5 43H21M44 43H59M12 32L21 39L15 45" stroke="#857a6d" fill="none" stroke-width="1.5"/><path d="M7 56L16 49L24 57M47 57L52 49L61 57" fill="#88936a" stroke="#687650"/>');

const sources={
  'tree-pine':pine,'tree-oak':oak,'mountain':mountain,'hill':hill,'grass':grass,
  'flower':flower,'ripple':ripple,'pebble':pebble,
  'landmark-cottage':cottage,'landmark-shop':shop,'landmark-ruins':ruins,
  'creature-goblin':'👺','creature-orc':'🧟','creature-wolf':'🐺','creature-bear':'🐻',
  'creature-spider':'🕷️','creature-skeleton':'💀','creature-troll':'🧌','creature-bandit':'🥷',
  'equipment-weapon':'🗡️','equipment-armor':'🛡️','equipment-consumable':'🧪','equipment-utility':'🎒'
} as const;
export type AtlasKey=keyof typeof sources;
export const ATLAS_KEYS=Object.keys(sources) as AtlasKey[];
export const atlasSource=(key:AtlasKey)=>sources[key];
const creatures:Record<string,AtlasKey>={goblin:'creature-goblin',orc:'creature-orc',wolf:'creature-wolf',bear:'creature-bear',spider:'creature-spider',skeleton:'creature-skeleton',troll:'creature-troll',bandit:'creature-bandit'};
export function creatureArtwork(npc:Pick<NPC,'name'|'type'>):AtlasKey{
  return creatures[npc.type.toLowerCase()]??creatures[npc.name.toLowerCase().split(/\s+/).at(-1)??'']??'creature-goblin';
}
export function equipmentArtwork(type:ItemType):AtlasKey{
  return ({[ItemType.WEAPON]:'equipment-weapon',[ItemType.ARMOR]:'equipment-armor',[ItemType.CONSUMABLE]:'equipment-consumable',[ItemType.UTILITY]:'equipment-utility'} as const)[type]??'equipment-utility';
}
export function landmarkArtwork(type:BuildingType):AtlasKey|undefined{
  return type===BuildingType.HOUSE?'landmark-cottage':type===BuildingType.SHOP?'landmark-shop':type===BuildingType.RUINS?'landmark-ruins':undefined;
}
export interface Scenery extends Position{key:AtlasKey;size:number;offsetX:number;offsetY:number}
const random=(s:string)=>(inkSeed(s)%10000)/10000;
export const hasAtlasScenery=(type:BiomeType)=>[BiomeType.FOREST,BiomeType.DENSE_FOREST,BiomeType.JUNGLE,BiomeType.DENSE_JUNGLE,BiomeType.MOUNTAIN,BiomeType.MOUNTAIN_PEAK,BiomeType.HILLS,BiomeType.ROLLING_HILLS,BiomeType.GRASSLAND,BiomeType.PLAIN,BiomeType.FLOWER_FIELD,BiomeType.WATER,BiomeType.OCEAN,BiomeType.RIVER,BiomeType.DEEP_WATER,BiomeType.DESERT,BiomeType.SAND,BiomeType.DUNES,BiomeType.ROUGH_TERRAIN,BiomeType.WASTELAND].includes(type);
export function buildScenery(grid:ReadonlyArray<ReadonlyArray<{type:BiomeType}>>,buildings:ReadonlyArray<Pick<Building,'position'|'size'>>):Scenery[]{
  const blocked=new Set<string>();
  for(const b of buildings)for(let y=0;y<b.size.height;y++)for(let x=0;x<b.size.width;x++)blocked.add((b.position.x+x)+','+(b.position.y+y));
  const result:Scenery[]=[];
  grid.forEach((row,y)=>row.forEach(({type},x)=>{
    if(blocked.has(x+','+y))return;
    const seed=type+':'+x+','+y;
    const chance=random(seed);
    let key:AtlasKey|undefined,size=0;
    if([BiomeType.FOREST,BiomeType.DENSE_FOREST,BiomeType.JUNGLE,BiomeType.DENSE_JUNGLE].includes(type)&&chance<.47){
      key=random(seed+'kind')<.52?'tree-pine':'tree-oak';size=.68+random(seed+'size')*.18;
    }else if([BiomeType.MOUNTAIN,BiomeType.MOUNTAIN_PEAK].includes(type)&&chance<.77){key='mountain';size=.86;}
    else if([BiomeType.HILLS,BiomeType.ROLLING_HILLS].includes(type)&&chance<.25){key='hill';size=.76;}
    else if([BiomeType.GRASSLAND,BiomeType.PLAIN].includes(type)&&chance<.12){key='grass';size=.32+random(seed+'size')*.12;}
    else if([BiomeType.FLOWER_FIELD,BiomeType.GRASSLAND,BiomeType.PLAIN].includes(type)&&chance<.18){key='flower';size=.22+random(seed+'size')*.08;}
    else if([BiomeType.WATER,BiomeType.OCEAN,BiomeType.RIVER,BiomeType.DEEP_WATER].includes(type)&&chance<.22){key='ripple';size=.38+random(seed+'size')*.12;}
    else if([BiomeType.DESERT,BiomeType.SAND,BiomeType.DUNES,BiomeType.ROUGH_TERRAIN,BiomeType.WASTELAND].includes(type)&&chance<.16){key='pebble';size=.24+random(seed+'size')*.1;}
    if(key){
      const offsetX=(random(seed+'x')-.5)*(1-size)*.85;
      const offsetY=(random(seed+'y')-.5)*(1-size)*.85;
      result.push({x,y,key,size,offsetX,offsetY});
    }
  }));
  return result;
}
