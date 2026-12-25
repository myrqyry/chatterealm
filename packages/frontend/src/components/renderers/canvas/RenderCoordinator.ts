import type { Player, Item, NPC, Building, AnimationSettings, RegionThemeId } from '@chatterealm/shared';
import { BiomeType, GAME_CONFIG } from '@chatterealm/shared';
import type { RoughCanvas } from 'roughjs/bin/canvas';
import { BiomeIdentificationService } from '../../../services/BiomeIdentificationService';
import { BiomeRenderer } from '../BiomeRenderer';
import { drawAnimatedItem } from '../entities/ItemRenderer';
import { drawAnimatedNPC } from '../entities/NPCRenderer';
import { drawAnimatedPlayer } from '../entities/PlayerRenderer';
import { drawAnimatedBuilding, drawLandmarkOverlay } from '../entities/BuildingRenderer';
import { drawEffects } from '../effects/EffectRenderer';
import { drawAnimatedGridLines } from './GridRenderer';
import { drawWorldFrame, paintWorldPaper } from './WorldStyleRenderer';
import { drawAtmosphere, drawWeatherOverlay, deriveWeatherKind, type TimeOfDay } from './AtmosphereRenderer';
import { Particle } from '../effects/ParticleSystem';
import { drawWorldScenery } from '../../../services/realmAtlasRenderer';
import rough from 'roughjs';
import { TerrainLayer } from '../../../services/terrainLayer';
import { makeRoughOptions, roughSettingsKey } from '../../../services/roughSettings';

export interface ParticleEmitter {
  (x: number, y: number, color: string, count?: number): void;
}

interface AnimatedCell {
  x: number;
  y: number;
  type: BiomeType;
}

const ANIMATED_BIOMES = new Set<BiomeType>([
  BiomeType.TOXIC_ZONE,
  BiomeType.RADIATION_FIELD,
  BiomeType.CRYSTAL_GARDEN,
  BiomeType.INFECTED_NORMAL,
  BiomeType.INFECTED_HEAVY,
  BiomeType.INFECTED_CORE,
]);

const terrainLayers=new WeakMap<CanvasRenderingContext2D,TerrainLayer<HTMLCanvasElement>>();
const biomeCache=new WeakMap<object,ReturnType<BiomeIdentificationService['identifyBiomeRegions']>>();
const biomeRenderers=new WeakMap<object,BiomeRenderer>();
const animatedCellsCache=new WeakMap<object,AnimatedCell[]>();

function getAnimatedCells(grid:{type:BiomeType}[][]):AnimatedCell[]{
  let cells=animatedCellsCache.get(grid);
  if(!cells){
    cells=[];
    for(let y=0;y<grid.length;y++){
      const row=grid[y];
      for(let x=0;x<row.length;x++){
        const type=row[x].type;
        if(ANIMATED_BIOMES.has(type))cells.push({x,y,type});
      }
    }
    animatedCellsCache.set(grid,cells);
  }
  return cells;
}

function prefersReducedMotion():boolean{
  return typeof window!=='undefined'&&typeof window.matchMedia==='function'&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function drawAnimatedBiomeOverlays(ctx:CanvasRenderingContext2D,grid:{type:BiomeType}[][],tileSize:number,time:number){
  if(prefersReducedMotion())return;
  const cells=getAnimatedCells(grid);
  if(cells.length===0)return;
  ctx.save();
  for(const cell of cells){
    const px=cell.x*tileSize;
    const py=cell.y*tileSize;
    const phase=time*1.8+(cell.x*0.7+cell.y*1.1);
    const wave=0.5+0.5*Math.sin(phase);
    switch(cell.type){
      case BiomeType.TOXIC_ZONE:
        ctx.fillStyle=`rgba(163, 212, 72, ${(0.08+wave*0.14).toFixed(3)})`;
        ctx.fillRect(px,py,tileSize,tileSize);
        break;
      case BiomeType.RADIATION_FIELD:
        ctx.fillStyle=`rgba(232, 212, 82, ${(0.06+wave*0.16).toFixed(3)})`;
        ctx.fillRect(px,py,tileSize,tileSize);
        break;
      case BiomeType.CRYSTAL_GARDEN:{
        const glint=Math.pow(0.5+0.5*Math.sin(phase*1.6),4);
        if(glint>0.08){
          ctx.fillStyle=`rgba(220, 250, 255, ${(glint*0.42).toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(px+tileSize*0.2,py+tileSize*0.5);
          ctx.lineTo(px+tileSize*0.5,py+tileSize*0.18);
          ctx.lineTo(px+tileSize*0.8,py+tileSize*0.5);
          ctx.lineTo(px+tileSize*0.5,py+tileSize*0.82);
          ctx.closePath();
          ctx.fill();
        }
        break;
      }
      case BiomeType.INFECTED_NORMAL:
      case BiomeType.INFECTED_HEAVY:
      case BiomeType.INFECTED_CORE:{
        const base=cell.type===BiomeType.INFECTED_CORE?0.14:cell.type===BiomeType.INFECTED_HEAVY?0.1:0.06;
        ctx.fillStyle=`rgba(139, 92, 148, ${(base+wave*0.14).toFixed(3)})`;
        ctx.fillRect(px,py,tileSize,tileSize);
        break;
      }
    }
  }
  ctx.restore();
}

function isBuildingConcealed(building:Building,concealedCells?:Set<string>):boolean{
  if(!concealedCells||concealedCells.size===0)return false;
  for(let y=0;y<building.size.height;y++){
    for(let x=0;x<building.size.width;x++){
      if(concealedCells.has(`${building.position.x+x},${building.position.y+y}`))return true;
    }
  }
  return false;
}
function identifyBiomes(grid:{type:BiomeType}[][]){
  let biomes=biomeCache.get(grid);
  if(!biomes){biomes=new BiomeIdentificationService().identifyBiomeRegions(grid);biomeCache.set(grid,biomes);}
  return biomes;
}
function biomeRendererFor(target:RoughCanvas,settings:AnimationSettings){
  let renderer=biomeRenderers.get(target);
  if(!renderer){renderer=new BiomeRenderer(target);biomeRenderers.set(target,renderer);}
  renderer.setSettings(settings);
  return renderer;
}
function drawTerrain(rc:RoughCanvas,ctx:CanvasRenderingContext2D,grid:{type:BiomeType}[][],tile:number,time:number,settings:AnimationSettings){
  const render=(target:RoughCanvas,frame:number)=>{
    const biomes=identifyBiomes(grid);
    const renderer=biomeRendererFor(target,settings);
    renderer.setAnimationFrame(frame);
    biomes.forEach(b=>renderer.drawBiome(b,tile));
  };
  let layer=terrainLayers.get(ctx);
  if(!layer){layer=new TerrainLayer();terrainLayers.set(ctx,layer);}
  const transform=ctx.getTransform();
  const {width,height}=ctx.canvas;
  const image=layer.get(grid,width,height,[transform.a,transform.b,transform.c,transform.d,transform.e,transform.f],tile,()=>{
    const buffer=document.createElement('canvas');buffer.width=width;buffer.height=height;
    buffer.getContext('2d')!.setTransform(transform);
    render(rough.canvas(buffer),0);
    return buffer;
  },roughSettingsKey(settings));
  if(!image){render(rc,time);return;}
  ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(image,0,0);ctx.restore();
}

export const renderGame = (
  rc: RoughCanvas,
  ctx: CanvasRenderingContext2D,
  grid: { type: BiomeType }[][],
  players: Player[],
  npcs: NPC[],
  items: Item[],
  buildings: Building[],
  showGrid: boolean,
  time: number,
  animationSettings: AnimationSettings,
  currentParticles: Particle[],
  addParticlesFn: ParticleEmitter,
  tileSize: number = GAME_CONFIG.tileSize, // Use shared tile size constant as fallback
  nightMode: boolean = false,
  concealedCells?: Set<string>,
  regionTheme?: RegionThemeId,
  timeOfDay?: TimeOfDay
) => {
  const gridSize = tileSize; // Use the passed tileSize parameter
  const numTilesX = grid[0]?.length || 20;
  const numTilesY = grid.length || 15;

  // Calculate rendered dimensions
  const renderedWidth = numTilesX * gridSize;
  const renderedHeight = numTilesY * gridSize;

  // Clear the entire canvas first to prevent ghost frames
  // Clear the logical rendering area (accounting for transforms)
  ctx.clearRect(-gridSize, -gridSize, renderedWidth + 2 * gridSize, renderedHeight + 2 * gridSize);
  paintWorldPaper(ctx, renderedWidth, renderedHeight);

  // Reuse static terrain pixels at the exact backing resolution.
  drawTerrain(rc,ctx,grid,tileSize,time,animationSettings);
  drawAnimatedBiomeOverlays(ctx, grid, tileSize, time);
  drawWorldFrame(rc, renderedWidth, renderedHeight, animationSettings);
  drawWorldScenery(ctx,grid,buildings,tileSize);

  const activeSearchers = new Map<string, Player>();
  for (const player of players) {
    if (player.isAlive && player.buildingSearch?.status === 'searching') {
      activeSearchers.set(player.buildingSearch.buildingId, player);
    }
  }

  // Draw animated buildings
  buildings.forEach(building => {
    try {
      drawAnimatedBuilding(rc, building.position.x, building.position.y, gridSize, building, time, animationSettings.seed, ctx, animationSettings);
      if (!isBuildingConcealed(building, concealedCells)) {
        drawLandmarkOverlay(ctx, building, gridSize, activeSearchers.get(building.id));
      }
    } catch (error) {
      console.warn('Failed to render building:', error);
    }
  });

  // Draw animated items with floating effect
  items.forEach(item => {
    if (item.position) {
      drawAnimatedItem(rc, item.position.x, item.position.y, gridSize, item, time, animationSettings.seed, ctx, animationSettings);
    }
  });

  // Draw animated NPCs with movement
  npcs.forEach(npc => {
    if (npc.isAlive) {
      drawAnimatedNPC(rc, npc.position.x, npc.position.y, gridSize, time, animationSettings.seed, npc, ctx, animationSettings);
    }
  });

  // Draw animated players with special effects
  players.forEach(player => {
    if (player.isAlive) {
      try {
        drawAnimatedPlayer(rc, player.position.x, player.position.y, gridSize, player, time, addParticlesFn, animationSettings.seed, ctx, animationSettings);
      } catch (error) {
        console.warn('Failed to render player:', error);
        // Fallback to basic rendering if emoji fails
        const centerX = player.position.x * gridSize + gridSize / 2;
        const centerY = player.position.y * gridSize + gridSize / 2;
        const opts = makeRoughOptions(animationSettings);
        rc.circle(centerX, centerY, 12, opts('player-fallback:' + player.id, {
          fill: '#FFD700',
          fillStyle: 'solid',
          stroke: '#FFF',
          strokeWidth: 2,
          roughness: 1
        }));
      }
    }
  });

  // Draw animated particles
  drawEffects(ctx, currentParticles);

  // Preserve the ordering: atmosphere & weather sit above particles, below grid and cataclysm ink.
  try {
    drawAtmosphere(ctx, renderedWidth, renderedHeight, time);
    const weatherKind = deriveWeatherKind(regionTheme, grid);
    const resolvedTimeOfDay: TimeOfDay = timeOfDay ?? (nightMode ? 'night' : 'day');
    drawWeatherOverlay(ctx, renderedWidth, renderedHeight, time, weatherKind, resolvedTimeOfDay, prefersReducedMotion());
  } catch (error) {
    console.warn('Render overlay error', error);
  }

  // Draw animated grid lines with subtle pulsing
  if (showGrid) {
    drawAnimatedGridLines(ctx, rc, numTilesX, numTilesY, gridSize, time, animationSettings);
  }
};
