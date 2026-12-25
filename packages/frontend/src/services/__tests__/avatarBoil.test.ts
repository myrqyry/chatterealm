import { describe, expect, it, vi } from 'vitest';
import { convertToSketchySvg } from '../../vendor/sketchy-artwork/utils/sketchyConverter';
import { traceRasterGeometry } from '../../vendor/sketchy-artwork/utils/rasterGeometry';
import { boilFrameIndex, avatarInkSeeds } from '../avatarBoil';
vi.mock('../../vendor/sketchy-artwork/utils/rasterGeometry',()=>({
 traceRasterGeometry:vi.fn(async()=>({svg:'<svg xmlns="http://www.w3.org/2000/svg"><path d="M2 2H44V44H2Z" fill="#ba785d"/><path d="M12 14H19V22H12Z" fill="#312a29"/></svg>',strokes:[]}))
}));
vi.mock('../../vendor/sketchy-artwork/utils/rustorizerTrace',()=>({traceRustorizer:vi.fn(async()=>null)}));
describe('avatar ink boil',()=>{
 it('traces pixels once and renders three distinct deterministic drawings on the same canvas',async()=>{
  const pixels={width:48,height:48,data:new Uint8ClampedArray(48*48*4).fill(255)} as ImageData;
  const options={size:48,vectorStyle:'noto' as const,seed:42,additionalInkSeeds:[139,236],roughOptions:{seed:42}};
  const result=await convertToSketchySvg(pixels,options);
  expect(traceRasterGeometry).toHaveBeenCalledTimes(1);
  const frames=[result.svg,...result.inkVariants!];
  expect(frames).toHaveLength(3);
  expect(new Set(frames).size).toBe(3);
  const docs=frames.map(s=>new DOMParser().parseFromString(s,'image/svg+xml'));
  expect(new Set(docs.map(d=>d.documentElement.getAttribute('viewBox'))).size).toBe(1);
  expect(docs.every(d=>d.querySelectorAll('path[d]').length>0&&!d.querySelector('image'))).toBe(true);
  const repeat=await convertToSketchySvg(pixels,options);
  expect([repeat.svg,...repeat.inkVariants!]).toEqual(frames);
 });
 it('cycles three drawings at 150ms, with stable phase and reduced motion',()=>{
  expect([0,149,150,300,449,450].map(ms=>boilFrameIndex(ms,0,3,false))).toEqual([0,0,1,2,2,0]);
  expect(boilFrameIndex(150,1,3,false)).toBe(2);
  expect(boilFrameIndex(150,1,3,true)).toBe(0);
  expect(boilFrameIndex(150,1,1,false)).toBe(0);
  const seeds=avatarInkSeeds('emote:twitch:25');
  expect(seeds).toEqual(avatarInkSeeds('emote:twitch:25'));
  expect(new Set(seeds).size).toBe(3);
 });
});
