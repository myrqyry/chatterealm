import React from 'react';
import type { GameWorld, Item, Player } from '@chatterealm/shared';
import { afterEach,describe,expect,it,vi } from 'vitest';
import { cleanup,render,screen,fireEvent } from '@testing-library/react';
import MaterialChip from '../../components/ui/MaterialChip';
import MaterialButton from '../../components/ui/MaterialButton';
import SettingCheckbox from '../../components/shared/settings/SettingCheckbox';
import { useClientStateStore } from '../../stores/clientStateStore';
import { notificationQueue } from '../notification/NotificationQueue';
import { GameNotificationService } from '../notification/GameNotificationService';
afterEach(()=>{cleanup();useClientStateStore.getState().clearNotifications();vi.useRealTimers();});
describe('runtime contracts behind static errors',()=>{
 it('normalizes legacy button props to DOM styles and scoped interaction styles',()=>{
  render(<MaterialButton size="small" fullWidth sx={{px:2,mt:'1rem','&:hover':{backgroundColor:'red'}}}>Action</MaterialButton>);
  const button=screen.getByRole('button',{name:'Action'});
  expect(button).toHaveStyle({paddingLeft:'16px',paddingRight:'16px',marginTop:'1rem'});
  expect(button).toHaveClass('w-full');
  expect(button).not.toHaveAttribute('fullWidth');
  expect(button.style.getPropertyValue('--realm-hover-background-color')).toBe('red');
 });
 it('makes selectable artwork chips operable',()=>{
  const onClick=vi.fn();render(<MaterialChip label="Cartoon" onClick={onClick}/>);
  fireEvent.click(screen.getByRole('button',{name:'Cartoon'}));expect(onClick).toHaveBeenCalledOnce();
 });
 it('forwards native checkbox changes',()=>{
  const onChange=vi.fn();
  render(<SettingCheckbox label="Visible" checked={false} onChange={onChange}/>);
  fireEvent.click(screen.getByRole('checkbox',{name:'Visible'}));
  expect(onChange).toHaveBeenCalledWith(true);
 });
 it('forgets tracking entries when players and items leave the world',()=>{
  const service=new GameNotificationService();
  const player={id:'p',displayName:'Player',isAlive:true,level:1} as unknown as Player;
  const world={players:[player],items:[{id:'i',rarity:'common',isHidden:false,canBeLooted:true} as Item],npcs:[],buildings:[],grid:[]} as unknown as GameWorld;
  service.processGameStateUpdate(world,player);
  const tracked=(service as unknown as {lastKnownState:Map<string,unknown>}).lastKnownState;
  expect(tracked.size).toBeGreaterThan(0);
  service.processGameStateUpdate({players:[],items:[],npcs:[],buildings:[],grid:[]} as unknown as GameWorld,player);
  expect(tracked.size).toBe(0);
 });
 it('offers a real heal action once per low-health transition',()=>{
  vi.useFakeTimers();
  const heal=vi.fn();
  const service=new GameNotificationService(heal);
  const player={id:'p',displayName:'Player',isAlive:true,level:1,stats:{hp:25,maxHp:100}} as Player;
  const world={players:[player],items:[]} as unknown as GameWorld;
  service.processGameStateUpdate(world,player);
  service.processGameStateUpdate(world,player);
  let notices=useClientStateStore.getState().notifications;
  expect(notices).toHaveLength(1);
  expect(notices[0].actions?.[0].label).toBe('Heal');
  notices[0].actions?.[0].action();
  expect(heal).toHaveBeenCalledWith('p');
  player.stats.hp=70;
  service.processGameStateUpdate(world,player);
  player.stats.hp=30;
  service.processGameStateUpdate(world,player);
  notices=useClientStateStore.getState().notifications;
  expect(notices).toHaveLength(2);
 });
 it('publishes and expires notifications through the actual client store',()=>{
  vi.useFakeTimers();
  const changed=vi.fn(),unsubscribe=notificationQueue.subscribe(changed);
  try{
   notificationQueue.addNotification({title:'Test',message:'Message',type:'info',duration:100});
   expect(useClientStateStore.getState().notifications).toHaveLength(1);
   expect(changed).toHaveBeenLastCalledWith(expect.arrayContaining([expect.objectContaining({title:'Test'})]));
   vi.advanceTimersByTime(100);
   expect(useClientStateStore.getState().notifications).toHaveLength(0);
  }finally{unsubscribe();}
 });
});
