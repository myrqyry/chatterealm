import React from 'react';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import useResponsive from '../../hooks/useResponsive';
import { LAYOUT } from '../../utils/designSystem';
import { ClassCard } from '../../components/character/ClassCard';
import ChatWindow from '../../components/chat/ChatWindow';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { CharacterClass } from '@chatterealm/shared';

afterEach(cleanup);
describe('browser interaction regressions',()=>{
 it('classifies mobile, tablet and desktop widths exclusively and supplies a mobile sidebar size',()=>{
  const width=window.innerWidth;
  const resize=(n:number)=>act(()=>{Object.defineProperty(window,'innerWidth',{value:n,writable:true,configurable:true});window.dispatchEvent(new Event('resize'));});
  try{
   const {result}=renderHook(useResponsive);
   resize(375);expect(result.current).toEqual({isMobile:true,isTablet:false,isDesktop:false});
   resize(800);expect(result.current).toEqual({isMobile:false,isTablet:true,isDesktop:false});
   resize(1280);expect(result.current).toEqual({isMobile:false,isTablet:false,isDesktop:true});
   expect(LAYOUT.sidebarHeight.mobile).toBeDefined();
  }finally{resize(width);}
 });
 it('offers semantic keyboard-operable class selection',()=>{
  const select=vi.fn();
  render(<ClassCard characterClass={{name:'Knight',description:'Defender',primaryColor:'#888',secondaryColor:'#333'} as CharacterClass} isSelected={false} onSelect={select}/>);
  const button=screen.getByRole('button',{name:/Knight/});
  expect(button).toHaveAttribute('aria-pressed','false');
  fireEvent.click(button);expect(select).toHaveBeenCalledOnce();
 });
 it('keeps username, display name and message independent',()=>{
  const input=vi.fn(),username=vi.fn(),displayName=vi.fn();
  render(<QueryClientProvider client={new QueryClient()}><ChatWindow messages={[]} inputMessage="!join" setInputMessage={input} handleKeyPress={()=>{}} sendChatCommand={()=>{}} isConnected={true} username="testuser" setUsername={username} displayName="Test User" setDisplayName={displayName} channelPoints={0} setChannelPoints={()=>{}} players={[]} presetCommands={[]} setInputMessageAndFocus={()=>{}}/></QueryClientProvider>);
  fireEvent.change(screen.getByPlaceholderText('Username'),{target:{value:'hero_1'}});
  fireEvent.change(screen.getByPlaceholderText('Display Name'),{target:{value:'Hero One'}});
  expect(username).toHaveBeenCalledWith('hero_1');
  expect(displayName).toHaveBeenCalledWith('Hero One');
  expect(input).not.toHaveBeenCalled();
 });
});
