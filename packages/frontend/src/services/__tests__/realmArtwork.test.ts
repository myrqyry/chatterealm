import { describe, expect, it, vi } from 'vitest';
import { assetConverter } from '../assetConverter';
import { createArtworkCache } from '../artworkCache';

const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect x="5" y="5" width="30" height="30" fill="#bc7655"/></svg>';
describe('shared realm artwork',()=>{
  it('roughens native SVG with the shared deterministic vector renderer',async()=>{
    const a=await assetConverter.convertSvgToRough(svg,{seed:42});
    const b=await assetConverter.convertSvgToRough(svg,{seed:42});
    expect(a.svg).toBe(b.svg);
    const doc=new DOMParser().parseFromString(a.svg,'image/svg+xml');
    expect(doc.querySelectorAll('path').length).toBeGreaterThan(0);
    expect(doc.querySelector('image')).toBeNull();
    expect(typeof assetConverter.convertRasterToRough).toBe('function');
  });
  it('coalesces repeated frame requests and draws only completed assets',async()=>{
    let finish!:(asset:HTMLImageElement)=>void;
    const load=vi.fn(()=>new Promise<HTMLImageElement>(resolve=>{finish=resolve;}));
    const cache=createArtworkCache(load,4,1);
    expect(cache.get('sword')).toBeUndefined();
    expect(cache.get('sword')).toBeUndefined();
    expect(load).toHaveBeenCalledTimes(1);
    const image=document.createElement('img');
    finish(image);
    await new Promise(resolve=>setTimeout(resolve,0));
    expect(cache.get('sword')).toBe(image);
    expect(load).toHaveBeenCalledTimes(1);
  });
  it('bounds outstanding work without evicting in-flight entries',async()=>{
    let finish!:(asset:HTMLImageElement)=>void;
    const load=vi.fn(()=>new Promise<HTMLImageElement>(resolve=>{finish=resolve;}));
    const cache=createArtworkCache(load,2,1);
    cache.get('a');cache.get('b');cache.get('c');cache.get('a');
    expect(load).toHaveBeenCalledTimes(1);
    finish(document.createElement('img'));
    await new Promise(resolve=>setTimeout(resolve,0));
    cache.get('b');
    expect(load).toHaveBeenCalledTimes(2);
  });
});
