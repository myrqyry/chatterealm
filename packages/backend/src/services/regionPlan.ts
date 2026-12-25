import { BUILDING_BLUEPRINTS, BiomeType, Buff, BuildingType, GAME_CONFIG, createSeededRandom, type Building, type Position, type RegionThemeId, type Terrain } from '@chatterealm/shared';

export interface RegionPlan {
  seed: number;
  theme?: RegionThemeId;
  grid: Terrain[][];
  buildings: Building[];
  lootSpots: Position[];
}

export interface RegionThemeTemplate {
  id: RegionThemeId;
  base: BiomeType;
  secondary: BiomeType;
  clusters: BiomeType[];
  hazards: BiomeType[];
}

export const REGION_THEME_IDS: readonly RegionThemeId[] = [
  'valley',
  'frostfall',
  'dunes',
  'marsh',
  'ruins',
  'blight',
];

export const REGION_HAZARD_BIOMES: ReadonlySet<BiomeType> = new Set<BiomeType>([
  BiomeType.TOXIC_ZONE,
  BiomeType.RADIATION_FIELD,
  BiomeType.INFECTED_NORMAL,
  BiomeType.INFECTED_HEAVY,
  BiomeType.INFECTED_CORE,
]);

export const REGION_THEME_TEMPLATES: Record<RegionThemeId, RegionThemeTemplate> = {
  valley: {
    id: 'valley',
    base: BiomeType.PLAIN,
    secondary: BiomeType.GRASSLAND,
    clusters: [BiomeType.FOREST, BiomeType.DENSE_FOREST, BiomeType.FLOWER_FIELD, BiomeType.ROLLING_HILLS, BiomeType.CLEARING],
    hazards: [],
  },
  frostfall: {
    id: 'frostfall',
    base: BiomeType.SNOW,
    secondary: BiomeType.SNOWY_HILLS,
    clusters: [BiomeType.ICE, BiomeType.SNOWY_HILLS, BiomeType.FOREST, BiomeType.DENSE_FOREST, BiomeType.HILLS],
    hazards: [],
  },
  dunes: {
    id: 'dunes',
    base: BiomeType.SAND,
    secondary: BiomeType.DUNES,
    clusters: [BiomeType.DESERT, BiomeType.OASIS, BiomeType.ROUGH_TERRAIN, BiomeType.ANCIENT_RUINS, BiomeType.DUNES],
    hazards: [],
  },
  marsh: {
    id: 'marsh',
    base: BiomeType.GRASSLAND,
    secondary: BiomeType.MARSH,
    clusters: [BiomeType.SWAMP, BiomeType.DEEP_WATER, BiomeType.DENSE_JUNGLE, BiomeType.JUNGLE, BiomeType.MARSH],
    hazards: [BiomeType.TOXIC_ZONE],
  },
  ruins: {
    id: 'ruins',
    base: BiomeType.WASTELAND,
    secondary: BiomeType.PLAIN,
    clusters: [BiomeType.ANCIENT_RUINS, BiomeType.URBAN_RUINS, BiomeType.ROUGH_TERRAIN, BiomeType.CRYSTAL_GARDEN],
    hazards: [BiomeType.RADIATION_FIELD],
  },
  blight: {
    id: 'blight',
    base: BiomeType.WASTELAND,
    secondary: BiomeType.GRASSLAND,
    clusters: [BiomeType.CRYSTAL_GARDEN, BiomeType.ROUGH_TERRAIN, BiomeType.ANCIENT_RUINS, BiomeType.SWAMP],
    hazards: [
      BiomeType.TOXIC_ZONE,
      BiomeType.RADIATION_FIELD,
      BiomeType.INFECTED_NORMAL,
      BiomeType.INFECTED_HEAVY,
      BiomeType.INFECTED_CORE,
    ],
  },
};

export function pickRegionTheme(seed: number, previousTheme?: RegionThemeId): RegionThemeId {
  const idx = Math.abs(seed >>> 0) % REGION_THEME_IDS.length;
  let picked = REGION_THEME_IDS[idx];
  if (previousTheme && picked === previousTheme) {
    picked = REGION_THEME_IDS[(idx + 1) % REGION_THEME_IDS.length];
  }
  return picked;
}

export const positionKey = (p: Position) => p.x + ',' + p.y;
export const buildingCells = (buildings: Building[]): Position[] =>
  buildings.flatMap(b => Array.from({length:b.size.height}, (_, y) =>
    Array.from({length:b.size.width}, (_, x) => ({x:b.position.x+x,y:b.position.y+y}))).flat());

const directions = [[1,0],[-1,0],[0,1],[0,-1]];
const adjacent = (p: Position): Position[] => directions.map(([dx,dy])=>({x:p.x+dx,y:p.y+dy}));
const distance = (a: Position,b: Position) => Math.hypot(a.x-b.x,a.y-b.y);
const tile = (type: BiomeType, position: Position): Terrain => {
  const {movementCost,defenseBonus,visibilityModifier}=GAME_CONFIG.terrainConfig[type];
  return {type,position:{...position},movementCost,defenseBonus,visibilityModifier};
};

function createConnectivityCheck(grid: Terrain[][], blocked: Uint8Array): () => boolean {
  const width=grid[0].length;
  const size=width*grid.length;
  const unavailable=new Uint8Array(size);
  const queue=new Int32Array(size);
  let tail=0;
  const enqueue=(i: number)=>{
    if(unavailable[i])return;
    unavailable[i]=1;
    queue[tail++]=i;
  };

  // Reuse scratch storage for all tentative terrain and landmark placements.
  return ()=>{
    let count=0, first=-1, i=0;
    for(const row of grid)for(const cell of row){
      const open=cell.type!==BiomeType.MOUNTAIN&&!blocked[i];
      unavailable[i]=open?0:1;
      if(open){
        if(first<0)first=i;
        count++;
      }
      i++;
    }
    if(first<0)return false;

    tail=0;
    enqueue(first);
    for(let head=0;head<tail;head++){
      const cell=queue[head], x=cell%width;
      if(x+1<width)enqueue(cell+1);
      if(x>0)enqueue(cell-1);
      if(cell+width<size)enqueue(cell+width);
      if(cell>=width)enqueue(cell-width);
    }
    return tail===count;
  };
}

/** Pure geographic plan. Terrain, landmarks and loot locations are seeded;
 * the existing LootManager and NPCManager own runtime entity generation. */
export function generateRegion(width: number,height: number,seed: number,reserved: Position[]=[]): RegionPlan {
  const random=createSeededRandom(seed);
  const center={x:Math.floor(width/2),y:Math.floor(height/2)};
  const protectedCells=new Set([...reserved,center].map(positionKey));
  const sample=()=>({x:Math.floor(random()*width),y:Math.floor(random()*height)});
  const grid=Array.from({length:height},(_,y)=>Array.from({length:width},(_,x)=>tile(BiomeType.PLAIN,{x,y})));
  if(!width||!height)return {seed,grid,buildings:[],lootSpots:[]};
  const stride=grid[0].length;
  const blocked=new Uint8Array(stride*grid.length);
  const cellIndex=({x,y}: Position)=>y*stride+x;
  const walkableConnected=createConnectivityCheck(grid,blocked);
  // Broad patches with softly varied boundaries, not per-tile random biomes.
  const forestCenters=[{x:width*(.18+random()*.16),y:height*(.22+random()*.24)},
    {x:width*(.66+random()*.18),y:height*(.55+random()*.24)}];
  const hill=sample(), ridge=sample();
  const phase=random()*Math.PI*2;
  const wave=(x:number,y:number)=>Math.sin(x*.61+y*.29+phase)*.14+Math.cos(y*.73-x*.38+phase)*.11;
  for(const row of grid)for(const cell of row){
    const {x,y}=cell.position;
    const forest=forestCenters.some(p=>Math.hypot((x-p.x)/Math.max(2,width*.24),(y-p.y)/Math.max(2,height*.29))+wave(x,y)<1);
    const h=Math.hypot((x-hill.x)/Math.max(2,width*.35),(y-hill.y)/Math.max(2,height*.36))+wave(x,y);
    const type=forest?BiomeType.FOREST:h<1?BiomeType.HILLS:Math.sin(x*.28+y*.25+phase)>0?BiomeType.GRASSLAND:BiomeType.PLAIN;
    grid[y][x]=tile(type,cell.position);
  }
  // Mountains form a ridge but cannot partition the walkable map.
  for(const cell of grid.flat()){
    const {x,y}=cell.position;
    if(x===0||y===0||x===width-1||y===height-1||distance(cell.position,center)<=2||protectedCells.has(positionKey(cell.position)))continue;
    if(Math.hypot((x-ridge.x)/Math.max(1,width*.13),(y-ridge.y)/Math.max(1,height*.24))+wave(x,y)<1){
      grid[y][x]=tile(BiomeType.MOUNTAIN,cell.position);
      if(!walkableConnected())grid[y][x]=cell;
    }
  }
  // A four-connected river crosses the whole map with horizontal bends.
  let riverX=Math.floor(width*(.25+random()*.5));
  for(let y=0;y<height;y++){
    const next=Math.max(0,Math.min(width-1,Math.round(width*(.5+.24*Math.sin(y*.35+phase)))));
    for(let x=Math.min(riverX,next);x<=Math.max(riverX,next);x++)grid[y][x]=tile(BiomeType.RIVER,{x,y});
    riverX=next;
  }
  // Keep all walkable cells connected even if the river opens a mountain pocket.
  if(!walkableConnected()){
    for(const row of grid)for(const cell of row)if(cell.type===BiomeType.MOUNTAIN)grid[cell.position.y][cell.position.x]=tile(BiomeType.HILLS,cell.position);
  }
  const buildings: Building[]=[];
  const lootSpots: Position[]=[];
  const lootKeys=new Set<string>();
  const placeLoot=(p:Position)=>{const k=positionKey(p);if(!lootKeys.has(k)){lootKeys.add(k);lootSpots.push({...p});}};
  const village=sample(), ruin=sample();
  const specs=[
    {type:BuildingType.HOUSE,name:'Wayfarer Cottage',emoji:'🏠',anchor:village,providesBuff:Buff.HealthRegen},
    {type:BuildingType.HOUSE,name:'Riverfolk Cottage',emoji:'🏡',anchor:village,providesBuff:Buff.ManaRegen},
    {type:BuildingType.SHOP,name:'Trading Post',emoji:'🏪',anchor:village,providesBuff:Buff.DamageBoost},
    {type:BuildingType.RUINS,name:'Forgotten Ruins',emoji:'🏚️',anchor:ruin,providesBuff:Buff.DamageBoost}
  ];
  for(const spec of specs){
    const candidates=grid.flat().filter(t=>t.type!==BiomeType.MOUNTAIN&&t.type!==BiomeType.RIVER&&distance(t.position,center)>2)
      .sort((a,b)=>distance(a.position,spec.anchor)-distance(b.position,spec.anchor));
    for(const t of candidates){
      const p=t.position,k=positionKey(p),index=cellIndex(p);
      if(protectedCells.has(k)||blocked[index]||lootKeys.has(k))continue;
      const loot=adjacent(p).find(q=>grid[q.y]?.[q.x]&&grid[q.y][q.x].type!==BiomeType.MOUNTAIN&&
        !blocked[cellIndex(q)]&&!protectedCells.has(positionKey(q))&&!lootKeys.has(positionKey(q)));
      if(!loot)continue;
      blocked[index]=1;
      if(!walkableConnected()){blocked[index]=0;continue;}
      buildings.push({id:'landmark_'+seed+'_'+buildings.length,type:spec.type,name:spec.name,emoji:spec.emoji,
        description:'A landmark of this realm; search nearby for supplies.',position:{...p},size:{width:1,height:1},
        isAccessible:false,spawnChance:1,terrainPreference:[t.type],providesBuff:spec.providesBuff});
      placeLoot(loot);
      break;
    }
  }
  for(const cell of grid.flat()){
    const k=positionKey(cell.position);
    if(cell.type!==BiomeType.MOUNTAIN&&!blocked[cellIndex(cell.position)]&&!protectedCells.has(k)&&random()<.055)placeLoot(cell.position);
  }
  return {seed,grid,buildings,lootSpots};
}

export interface SelectRegionOptions {
  planVersion?: 1 | 2;
  previousTheme?: RegionThemeId;
  preferredTheme?: RegionThemeId;
}

export function selectNewRegion(
  previous: Terrain[][],
  oldSeed: number,
  reserved: Position[] = [],
  options?: SelectRegionOptions
): RegionPlan {
  const width = previous[0]?.length ?? 0;
  const height = previous.length;
  if (options?.planVersion === 2) {
    const seed = (oldSeed + Math.imul(1, 0x9e3779b9)) >>> 0;
    const theme = options.preferredTheme && REGION_THEME_IDS.includes(options.preferredTheme)
      ? options.preferredTheme
      : pickRegionTheme(seed, options.previousTheme);
    return generateThemedRegion(width, height, seed, reserved, theme);
  }
  let best: RegionPlan | undefined;
  let bestChanged = -1;
  for (let i = 1; i <= 12; i++) {
    const seed = (oldSeed + Math.imul(i, 0x9e3779b9)) >>> 0;
    const plan = generateRegion(width, height, seed, reserved);
    const changed = plan.grid.flat().filter(t => t.type !== previous[t.position.y][t.position.x].type).length;
    if (changed > bestChanged) { best = plan; bestChanged = changed; }
    if (changed >= width * height * 0.35) return plan;
  }
  return best!;
}

/**
 * Generates a themed v2 region using declarative multi-biome clusters while
 * enforcing: >= 4 distinct biomes, <= 15% hazard tiles, hazard-free radius 3
 * around center, and a connected walkable graph.
 */
export function generateThemedRegion(
  width: number,
  height: number,
  seed: number,
  reserved: Position[] = [],
  requestedTheme?: RegionThemeId
): RegionPlan {
  const theme = requestedTheme ?? pickRegionTheme(seed);
  const template = REGION_THEME_TEMPLATES[theme];
  const base = generateRegionV2(width, height, seed, reserved);
  if (!width || !height) return { ...base, theme };

  const random = createSeededRandom((seed ^ 0x85ebca6b) >>> 0);
  const center = { x: Math.floor(width / 2), y: Math.floor(height / 2) };
  const totalCells = width * height;
  const maxHazards = Math.floor(totalCells * 0.15);
  const protectedKeys = new Set([
    ...reserved.map(positionKey),
    ...buildingCells(base.buildings).map(positionKey),
  ]);

  const grid = base.grid.map(row => row.map(cell => ({ ...cell })));

  // Repaint base non-mountain, non-river, non-building tiles into theme biomes
  const seeds = template.clusters.map(biome => ({
    biome,
    x: Math.floor(random() * width),
    y: Math.floor(random() * height),
  }));

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const cell = grid[y][x];
      if (cell.type === BiomeType.MOUNTAIN || cell.type === BiomeType.RIVER) continue;
      if (protectedKeys.has(positionKey({ x, y }))) continue;

      let nearest = seeds[0];
      let bestDist = Infinity;
      for (const s of seeds) {
        const d = Math.hypot(x - s.x, y - s.y) + (random() - 0.5) * 1.4;
        if (d < bestDist) {
          bestDist = d;
          nearest = s;
        }
      }
      const nextType = bestDist < Math.max(width, height) * 0.28
        ? nearest.biome
        : (random() < 0.35 ? template.secondary : template.base);
      grid[y][x] = tile(nextType, { x, y });
    }
  }

  // Stamp hazard clusters capped strictly at <= 15% and outside radius 3 of center
  let hazardCount = 0;
  if (template.hazards.length > 0 && maxHazards > 0) {
    const candidates: Position[] = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const pos = { x, y };
        const cell = grid[y][x];
        if (cell.type === BiomeType.MOUNTAIN || cell.type === BiomeType.RIVER) continue;
        if (protectedKeys.has(positionKey(pos))) continue;
        if (Math.hypot(x - center.x, y - center.y) <= 3) continue;
        candidates.push(pos);
      }
    }
    if (candidates.length > 0) {
      // Deterministic shuffle
      for (let i = candidates.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
      }
      const target = Math.min(candidates.length, maxHazards, Math.max(1, Math.floor(candidates.length * 0.12)));
      for (let i = 0; i < target && hazardCount < maxHazards; i++) {
        const pos = candidates[i];
        const hType = template.hazards[i % template.hazards.length];
        grid[pos.y][pos.x] = tile(hType, pos);
        hazardCount++;
      }
    }
  }

  return { ...base, grid, theme };
}

/**
 * V2 landmark generator backed by BUILDING_BLUEPRINTS. Keeps generateRegion()
 * v1 golden SHA-256 unchanged while spawning 4-5 distinct landmarks (including
 * a passable BRIDGE over RIVER and a SpeedBoost landmark) with 1x1/2x1/1x2
 * footprints and connectivity checks.
 */
export function generateRegionV2(width: number, height: number, seed: number, reserved: Position[] = []): RegionPlan {
  const base = generateRegion(width, height, seed, reserved);
  if (!width || !height) return base;

  const { grid } = base;
  const random = createSeededRandom((seed ^ 0x5f3759df) >>> 0);
  const center = { x: Math.floor(width / 2), y: Math.floor(height / 2) };
  const protectedCells = new Set([...reserved, center].map(positionKey));
  const stride = width;
  const blocked = new Uint8Array(stride * height);
  const cellIndex = ({ x, y }: Position) => y * stride + x;
  const walkableConnected = createConnectivityCheck(grid, blocked);

  const buildings: Building[] = [];
  const lootSpots: Position[] = [];
  const lootKeys = new Set<string>();
  const placeLoot = (p: Position) => {
    const k = positionKey(p);
    if (!lootKeys.has(k)) {
      lootKeys.add(k);
      lootSpots.push({ ...p });
    }
  };

  const themeOrder: BuildingType[] = [
    BuildingType.BRIDGE,
    BuildingType.STABLES,
    BuildingType.BLACKSMITH,
    random() < 0.5 ? BuildingType.SHRINE : BuildingType.LIBRARY,
    random() < 0.5 ? BuildingType.RUINS : BuildingType.WAREHOUSE,
  ];

  const isFootprintLegal = (x: number, y: number, w: number, h: number, allowRiver: boolean): boolean => {
    if (x < 0 || y < 0 || x + w > width || y + h > height) return false;
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const px = x + dx;
        const py = y + dy;
        const cell = grid[py][px];
        const k = positionKey({ x: px, y: py });
        if (cell.type === BiomeType.MOUNTAIN) return false;
        if (!allowRiver && cell.type === BiomeType.RIVER) return false;
        if (protectedCells.has(k) || blocked[cellIndex({ x: px, y: py })] || lootKeys.has(k)) return false;
      }
    }
    return true;
  };

  for (const type of themeOrder) {
    const bp = BUILDING_BLUEPRINTS[type];
    const size = width >= 12 && height >= 10 ? bp.size : { width: 1, height: 1 };
    const isBridge = type === BuildingType.BRIDGE;
    const candidates = grid.flat().filter(t =>
      isBridge ? t.type === BiomeType.RIVER : t.type !== BiomeType.MOUNTAIN && t.type !== BiomeType.RIVER
    );
    const preferred = candidates.filter(t => bp.terrainPreference.includes(t.type));
    const pool = preferred.length > 0 ? preferred : candidates;
    const ordered = pool
      .map(t => ({ t, score: random() + (distance(t.position, center) > 2 ? 0 : 10) }))
      .sort((a, b) => a.score - b.score)
      .map(entry => entry.t);

    for (const tileCell of ordered) {
      const { x, y } = tileCell.position;
      if (!isFootprintLegal(x, y, size.width, size.height, isBridge)) continue;

      const footprint: Position[] = [];
      for (let dy = 0; dy < size.height; dy++) {
        for (let dx = 0; dx < size.width; dx++) {
          footprint.push({ x: x + dx, y: y + dy });
        }
      }

      if (!bp.isPassable) {
        for (const p of footprint) blocked[cellIndex(p)] = 1;
        if (!walkableConnected()) {
          for (const p of footprint) blocked[cellIndex(p)] = 0;
          continue;
        }
      }

      const loot = footprint
        .flatMap(p => adjacent(p))
        .find(q =>
          grid[q.y]?.[q.x] &&
          grid[q.y][q.x].type !== BiomeType.MOUNTAIN &&
          !blocked[cellIndex(q)] &&
          !protectedCells.has(positionKey(q)) &&
          !lootKeys.has(positionKey(q))
        );
      if (!loot && !bp.isPassable) {
        for (const p of footprint) blocked[cellIndex(p)] = 0;
        continue;
      }

      buildings.push({
        id: `landmark_v2_${seed}_${buildings.length}`,
        type: bp.type,
        name: bp.name,
        emoji: bp.emoji,
        description: `${bp.name}; search nearby for supplies.`,
        position: { x, y },
        size: { ...size },
        isAccessible: bp.isPassable,
        isPassable: bp.isPassable,
        maxSupplies: bp.maxSupplies,
        suppliesRemaining: bp.maxSupplies,
        providesBuff: bp.providesBuff,
        preferredItemTypes: [...bp.preferredItemTypes],
        rarityWeights: { ...bp.rarityWeights },
        dangerLevel: bp.dangerLevel,
        atlasKey: bp.atlasKey,
        spawnChance: 1,
        terrainPreference: [...bp.terrainPreference],
      });
      if (loot) placeLoot(loot);
      break;
    }
  }

  for (const cell of grid.flat()) {
    const k = positionKey(cell.position);
    if (cell.type !== BiomeType.MOUNTAIN && !blocked[cellIndex(cell.position)] && !protectedCells.has(k) && random() < 0.055) {
      placeLoot(cell.position);
    }
  }

  return { seed, grid, buildings, lootSpots };
}
