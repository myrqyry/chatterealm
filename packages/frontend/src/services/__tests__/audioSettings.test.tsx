import React from 'react';
import { act,cleanup,fireEvent,render,renderHook,screen } from '@testing-library/react';
import { afterEach,describe,expect,it,vi } from 'vitest';
import { Theme } from '@chatterealm/shared';
import { useClientStateStore } from '../../stores/clientStateStore';
import { useTheme } from '../../hooks/useTheme';
import { SoundService } from '../soundService';
import RealmSettings from '../../components/settings/RealmSettings';
const audio=vi.hoisted(()=>({gains:[] as any[],nodes:[] as any[]}));
vi.mock('tone',()=>{
 class Node{
  gain={value:1,rampTo:(value:number)=>{this.gain.value=value;}};
  disposed=false;
  constructor(value?:number){if(typeof value==='number'){this.gain.value=value;audio.gains.push(this);}audio.nodes.push(this);}
  connect(){return this;}
  dispose(){this.disposed=true;}
  triggerAttackRelease(){}
  triggerAttack(){}
  getValue(){return -12;}
 }
 return {start:async()=>{},Synth:Node,MonoSynth:Node,PolySynth:Node,AMSynth:Node,FMSynth:Node,PluckSynth:Node,Meter:Node,Gain:Node,Compressor:Node,Destination:new Node()};
});
afterEach(()=>{cleanup();useClientStateStore.getState().resetAllSettings();vi.unstubAllGlobals();});
describe('live settings',()=>{
 it('applies persisted master, effects and music levels on initialization and updates existing buses',async()=>{
  audio.gains.length=0;
  const store=useClientStateStore.getState();
  store.updateAudioSettings({audioMasterVolume:25,sfxVolume:40,musicVolume:60,soundEnabled:true,musicEnabled:true});
  const service=new SoundService();
  try{
   await service.initialize();
   expect(audio.gains.map(g=>g.gain.value)).toEqual([.25,.4,.6]);
   store.updateAudioSettings({audioMasterVolume:50,sfxVolume:0,musicEnabled:false});
   expect(audio.gains.map(g=>g.gain.value)).toEqual([.5,0,0]);
   store.updateAudioSettings({soundEnabled:false});
   expect(audio.gains[0].gain.value).toBe(0);
  }finally{service.dispose();}
  expect(audio.gains.every(g=>g.disposed)).toBe(true);
 });
 it('auto theme tracks changes to system preference, explicit selection overrides it',()=>{
  let listener:(event:{matches:boolean})=>void=()=>{};
  vi.stubGlobal('matchMedia',()=>({matches:false,addEventListener:(_:string,fn:typeof listener)=>listener=fn,removeEventListener:()=>{}}));
  useClientStateStore.getState().updateVisualSettings({theme:Theme.AUTO});
  const {result}=renderHook(useTheme);
  expect(result.current.effectiveTheme).toBe(Theme.LIGHT);
  const light=document.documentElement.style.getPropertyValue('--color-surface');
  act(()=>listener({matches:true}));
  expect(result.current.effectiveTheme).toBe(Theme.DARK);
  expect(document.documentElement.style.getPropertyValue('--color-surface')).not.toBe(light);
  act(()=>useClientStateStore.getState().updateVisualSettings({theme:Theme.LIGHT}));
  expect(result.current.effectiveTheme).toBe(Theme.LIGHT);
 });
 it('settings dialog writes to the render and audio fields actually consumed by the game',()=>{
  render(<RealmSettings/>);
  fireEvent.click(screen.getByRole('button',{name:'Realm settings'}));
  fireEvent.click(screen.getByRole('checkbox',{name:'Show grid'}));
  expect(useClientStateStore.getState().unifiedSettings.visual.showGrid).toBe(false);
  fireEvent.change(screen.getByRole('slider',{name:'Master volume'}),{target:{value:'35'}});
  expect(useClientStateStore.getState().unifiedSettings.audio.audioMasterVolume).toBe(35);
  fireEvent.click(screen.getByRole('checkbox',{name:'All sound'}));
  expect(useClientStateStore.getState().unifiedSettings.audio.soundEnabled).toBe(false);
 });
});
