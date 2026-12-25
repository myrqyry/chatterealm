import { describe, expect, it } from 'vitest';
import { BiomeType, BuildingType, ItemType } from '@chatterealm/shared';
import { buildScenery, creatureArtwork, equipmentArtwork, landmarkArtwork, atlasSource, ATLAS_KEYS } from '../realmAtlas';

describe('illustrated realm atlas',()=>{
  it('maps each current creature and equipment kind to a distinct stable artwork',()=>{
    const creatures=['Goblin','Orc','Wolf','Bear','Spider','Skeleton','Troll','Bandit'];
    expect(new Set(creatures.map(name=>creatureArtwork({name:'Ancient '+name,type:'monster'}))).size).toBe(8);
    expect(new Set(Object.values(ItemType).map(type=>equipmentArtwork(type))).size).toBe(4);
    expect(new Set([BuildingType.HOUSE,BuildingType.SHOP,BuildingType.RUINS].map(landmarkArtwork)).size).toBe(3);
    expect(creatureArtwork({name:'Unknown',type:'monster'})).toBe('creature-goblin');
  });
  it('places deterministic, bounded scenery inside the actual biome and away from buildings',()=>{
    const grid=Array.from({length:15},()=>Array.from({length:20},()=>({type:BiomeType.FOREST})));
    grid[0][0]={type:BiomeType.RIVER};
    const buildings=[{position:{x:3,y:3},size:{width:2,height:2}}];
    const a=buildScenery(grid,buildings);
    expect(a).toEqual(buildScenery(grid,buildings));
    expect(a.length).toBeGreaterThan(40);
    expect(a.length).toBeLessThan(200);
    for(const p of a){
      expect([BiomeType.FOREST,BiomeType.RIVER]).toContain(grid[p.y][p.x].type);
      expect(p.x>=3&&p.x<5&&p.y>=3&&p.y<5).toBe(false);
      expect(p.size).toBeLessThanOrEqual(.88);
      expect(Math.abs(p.offsetX)+p.size/2).toBeLessThanOrEqual(.5);
      expect(Math.abs(p.offsetY)+p.size/2).toBeLessThanOrEqual(.5);
    }
    expect(a.some(p=>p.key==='ripple')).toBe(true);
    const awayFromOrigin=a.filter(p=>p.x!==0||p.y!==0);
    grid[0][0]={type:BiomeType.MOUNTAIN};
    expect(buildScenery(grid,buildings).filter(p=>p.x!==0||p.y!==0)).toEqual(awayFromOrigin);
  });
  it('places flowers, ripples and pebbles only in their intended biomes',()=>{
    const cases=[[BiomeType.FLOWER_FIELD,'flower'],[BiomeType.WATER,'ripple'],[BiomeType.DESERT,'pebble']] as const;
    for(const [type,key] of cases){
      const grid=Array.from({length:12},()=>Array.from({length:12},()=>({type})));
      const scenery=buildScenery(grid,[]);
      expect(scenery.some(p=>p.key===key)).toBe(true);
      for(const p of scenery){
        expect(grid[p.y][p.x].type).toBe(type);
        expect(p.key).toBe(key);
        expect(Math.abs(p.offsetX)+p.size/2).toBeLessThanOrEqual(.5);
        expect(Math.abs(p.offsetY)+p.size/2).toBeLessThanOrEqual(.5);
      }
    }
  });
  it('has a bounded, locally defined source for every atlas key',()=>{
    for(const key of ATLAS_KEYS){
      const source=atlasSource(key);
      expect(source).toBeTruthy();
      expect(source.length).toBeLessThan(12000);
      expect(source.includes('https://')).toBe(false);
    }
  });
});
