import { BIOME_RENDER_CONFIGS, type BiomeType } from '@chatterealm/shared';

type Grid=ReadonlyArray<ReadonlyArray<{type:BiomeType}>>;
export function terrainNeedsAnimation(grid:Grid):boolean {
  return grid.some(row=>row.some(t=>Boolean(BIOME_RENDER_CONFIGS[t.type]?.animationProperties)));
}
interface Entry<T>{grid:Grid;width:number;height:number;matrix:number[];tile:number;cacheKey:string;image:T}
/** One backing layer per render target. Immutable grid snapshots are the
 * authority; changes to viewport, DPR or terrain rebuild the layer.
 * Animated biome overlays are drawn on top as a lightweight native Canvas2D pass,
 * so the static Rough.js base layer stays cached even when animated tiles exist. */
export class TerrainLayer<T> {
  private entry?:Entry<T>;
  get(grid:Grid,width:number,height:number,matrix:number[],tile:number,render:()=>T,cacheKey:string=''):T|undefined {
    // At most 32 MiB of RGBA pixels, avoiding unbounded 4K+ DPR allocations.
    if(width<=0||height<=0||width*height>8_388_608){
      this.entry=undefined;return;
    }
    const old=this.entry;
    if(old?.grid===grid&&old.width===width&&old.height===height&&old.tile===tile&&old.cacheKey===cacheKey&&old.matrix.every((v,i)=>v===matrix[i]))return old.image;
    const image=render();
    this.entry={grid,width,height,matrix:[...matrix],tile,cacheKey,image};
    return image;
  }
}
