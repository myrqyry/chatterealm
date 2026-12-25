import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, renderHook, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { GameWorld } from '@chatterealm/shared';
import { COMBAT_CONSTANTS, Buff, ClassAbilityId, type Player } from '@chatterealm/shared';
import { getAbilityCooldown } from '../../utils/player/AbilityUtils';
import { HealthBar } from '../../components/player/HealthBar';
import { ExperienceBar } from '../../components/player/ExperienceBar';
import { usePlayerStatus } from '../../hooks/usePlayerStatus';
import { StatusEffects } from '../../components/player/StatusEffects';
import { calculatePlayerStats } from '../player/StatusCalculator';
import SpectatorSidebar from '../../components/sidebar/SpectatorSidebar';

vi.mock('../../stores/gameStore',()=>({useGameStore:()=>({gameWorld:null,currentPlayer:null})}));

afterEach(cleanup);
describe('authoritative player readouts',()=>{
  it('uses authoritative HP and max HP rather than stale mirrored/default health',()=>{
    const player={health:100,stats:{hp:47,maxHp:135},mana:30,stamina:45,experience:10,level:2,hunger:50,thirst:50} as Player;
    expect(calculatePlayerStats(player)).toMatchObject({health:47,maxHealth:135});
  });
  it('displays authoritative buff strength and duration without modifying HP',()=>{
    const player={health:100,stats:{hp:47,maxHp:135},mana:30,stamina:45,experience:10,level:2,hunger:50,thirst:50,buffs:[
      {type:Buff.HealthRegen,strength:2,durationMs:30000,expiresAt:1000000},
      {type:Buff.DamageBoost,strength:4,durationMs:30000,expiresAt:1000000},
    ]} as Player;
    const {result}=renderHook(()=>usePlayerStatus(player));
    expect(result.current.stats.health).toBe(47);
    expect(result.current.effects).toEqual([
      {type:Buff.HealthRegen,strength:2,durationMs:30000,expiresAt:1000000},
      {type:Buff.DamageBoost,strength:4,durationMs:30000,expiresAt:1000000},
    ]);
    render(<StatusEffects effects={result.current.effects}/>);
    expect(screen.getByText('Health Regen',{exact:true})).toBeInTheDocument();
    expect(screen.getByText('Damage Boost',{exact:true})).toBeInTheDocument();
    expect(screen.getByText(/\+2 HP\/s/)).toBeInTheDocument();
    expect(screen.getByText(/\+4 attack/)).toBeInTheDocument();
  });
  it('renders debuffs with negative polarity sign and stack counts from STATUS_EFFECT_REGISTRY',()=>{
    const player={health:100,stats:{hp:80,maxHp:100},mana:30,stamina:45,experience:10,level:2,hunger:50,thirst:50,buffs:[
      {type:Buff.Poison,strength:2,stacks:3,polarity:'negative',durationMs:12000,expiresAt:1000000},
      {type:Buff.Burn,strength:4,polarity:'negative',durationMs:6000,expiresAt:1000000},
    ]} as Player;
    const {result}=renderHook(()=>usePlayerStatus(player));
    render(<StatusEffects effects={result.current.effects}/>);
    expect(screen.getByText('Poison',{exact:true})).toBeInTheDocument();
    expect(screen.getByText('Burn',{exact:true})).toBeInTheDocument();
    expect(screen.getByText(/-2 HP\/s.*x3/)).toBeInTheDocument();
    expect(screen.getByText(/-4 HP\/s/)).toBeInTheDocument();
  });
  it('shows authoritative HP and renders image avatars instead of raw SVG markup in the spectator sidebar',()=>{
    const avatar='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0L10 10"/></svg>';
    const world={phase:'exploration',players:[{id:'p1',displayName:'Svg Player',avatar,health:40,
      stats:{hp:95,maxHp:120},position:{x:1,y:2},level:3,class:'mochi',experience:10,buffs:[]}],
      npcs:[],items:[],worldAge:0,cataclysmCircle:{isActive:false}} as unknown as GameWorld;
    render(<MemoryRouter><SpectatorSidebar world={world}/></MemoryRouter>);
    expect(screen.getByText('95/120')).toBeInTheDocument();
    expect(screen.queryByText(avatar)).not.toBeInTheDocument();
    expect(screen.getByRole('img',{name:'Svg Player avatar'}).getAttribute('src')).toContain('data:image/svg+xml');
  });
  it('bounds health progress even for invalid or out-of-range values',()=>{
    const {rerender}=render(<HealthBar currentHealth={150} maxHealth={100}/>);
    const fill=()=>screen.getByRole('progressbar');
    expect(fill().getAttribute('aria-valuenow')).toBe('100');
    rerender(<HealthBar currentHealth={-20} maxHealth={100}/>);
    expect(fill().getAttribute('aria-valuenow')).toBe('0');
    rerender(<HealthBar currentHealth={20} maxHealth={0}/>);
    expect(fill().getAttribute('aria-valuenow')).toBe('0');
  });
  it('uses the same level-scaled experience requirement as the backend',()=>{
    const required=COMBAT_CONSTANTS.EXPERIENCE_PER_LEVEL*Math.pow(COMBAT_CONSTANTS.LEVEL_SCALING_FACTOR,2);
    const {rerender}=render(<ExperienceBar level={3} currentExperience={required/2}/>);
    expect(Number(screen.getByRole('progressbar').getAttribute('aria-valuenow'))).toBeCloseTo(50);
    rerender(<ExperienceBar level={3} currentExperience={required*2}/>);
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('100');
  });
});

describe('ability readouts',()=>{
  it('reports remaining cooldown from the authoritative snapshot',()=>{
    const player={abilityCooldowns:[{id:ClassAbilityId.PlushBash,readyAt:11000}]} as Player;
    expect(getAbilityCooldown(player,ClassAbilityId.PlushBash,10000)).toBe(1000);
    expect(getAbilityCooldown(player,ClassAbilityId.PlushBash,11000)).toBe(0);
    expect(getAbilityCooldown(player,ClassAbilityId.SteamBurst,10000)).toBe(0);
  });
});
