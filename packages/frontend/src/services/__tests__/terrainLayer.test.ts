import { describe, expect, it, vi } from 'vitest';
import { BiomeType } from '@chatterealm/shared';
import { TerrainLayer, terrainNeedsAnimation } from '../terrainLayer';
const grid=[[{type:BiomeType.FOREST},{type:BiomeType.RIVER}]];
describe('terrain layer cache',()=>{
 it('reuses static terrain across frames and invalidates on grid, backing size and transform changes',()=>{
  const layer=new TerrainLayer<string>();
  const render=vi.fn(()=> 'image');
  const matrix=[1,0,0,1,8,8];
  const read=(g=grid,w=100,h=100,m=matrix,tile=20)=>layer.get(g,w,h,m,tile,render);
  expect(read()).toBe('image');read();expect(render).toHaveBeenCalledTimes(1);
  read([[...grid[0]]]);expect(render).toHaveBeenCalledTimes(2);
  read(grid,200);expect(render).toHaveBeenCalledTimes(3);
  read(grid,200,120);expect(render).toHaveBeenCalledTimes(4);
  read(grid,200,120,[2,0,0,2,8,8]);expect(render).toHaveBeenCalledTimes(5);
  read(grid,200,120,[2,0,0,2,8,8],25);expect(render).toHaveBeenCalledTimes(6);
 });
 it('caches static base pass once across frames even on grids with animated biomes like TOXIC_ZONE',()=>{
  const toxicGrid=[[{type:BiomeType.TOXIC_ZONE},{type:BiomeType.PLAIN}]];
  expect(terrainNeedsAnimation(grid)).toBe(false);
  expect(terrainNeedsAnimation(toxicGrid)).toBe(true);
  const layer=new TerrainLayer<string>(),render=vi.fn(()=> 'toxic-base');
  const matrix=[1,0,0,1,0,0];
  expect(layer.get(toxicGrid,100,100,matrix,20,render)).toBe('toxic-base');
  expect(layer.get(toxicGrid,100,100,matrix,20,render)).toBe('toxic-base');
  expect(render).toHaveBeenCalledTimes(1);
  expect(layer.get(grid,8000,8000,matrix,20,render)).toBeUndefined();
  expect(render).toHaveBeenCalledTimes(1);
 });
 it('invalidates cached terrain when rough settings change',()=>{
  const layer=new TerrainLayer<string>(),render=vi.fn(()=> 'image');
  const matrix=[1,0,0,1,8,8];
  layer.get(grid,100,100,matrix,20,render,'settings-a');
  layer.get(grid,100,100,matrix,20,render,'settings-a');
  expect(render).toHaveBeenCalledTimes(1);
  layer.get(grid,100,100,matrix,20,render,'settings-b');
  expect(render).toHaveBeenCalledTimes(2);
 });
});
