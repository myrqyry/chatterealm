import { inkSeed } from './cataclysmInk';
export const BOIL_FRAME_MS=150;
export function avatarInkSeeds(source:string):number[]{
  const base=inkSeed(source);
  return Array.from({length:3},(_,i)=>((base+i*97)%2147483646)+1);
}
export function boilFrameIndex(ms:number,phase:number,count:number,reduced:boolean):number{
  return reduced||count<=1?0:(Math.floor(Math.max(0,ms)/BOIL_FRAME_MS)+phase)%count;
}
