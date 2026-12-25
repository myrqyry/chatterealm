import { describe, expect, it, vi } from 'vitest';
import { ItemType, ItemRarity, type Item, type NPC } from '@chatterealm/shared';
import { drawAnimatedItem } from '../../components/renderers/entities/ItemRenderer';
import { drawAnimatedNPC } from '../../components/renderers/entities/NPCRenderer';
import { drawAtlasArtwork } from '../realmAtlasRenderer';
vi.mock('../realmAtlasRenderer',()=>({drawAtlasArtwork:vi.fn(()=>true)}));
const rc=()=>({circle:vi.fn(),rectangle:vi.fn(),polygon:vi.fn(),line:vi.fn()});
describe('map atlas rendering',()=>{
  it('never requests the real equipment sprite before reveal',()=>{
    const item:Item={id:'s',type:ItemType.WEAPON,rarity:ItemRarity.COMMON,name:'Sword',description:'',position:{x:1,y:1},stats:{attack:4},isHidden:true,revealProgress:1,revealDuration:0,canBeLooted:true};
    vi.mocked(drawAtlasArtwork).mockClear();
    drawAnimatedItem(rc(),1,1,40,item,0);
    expect(drawAtlasArtwork).not.toHaveBeenCalled();
    drawAnimatedItem(rc(),1,1,40,{...item,isHidden:false,revealProgress:.5},0);
    expect(drawAtlasArtwork).not.toHaveBeenCalled();
    drawAnimatedItem(rc(),1,1,40,{...item,isHidden:false},0);
    expect(drawAtlasArtwork).toHaveBeenCalledWith(undefined,'equipment-weapon',60,expect.any(Number),23.2);
  });
  it('draws the named creature and retains a fallback while its artwork loads',()=>{
    const monster={name:'Dark Wolf',type:'monster',stats:{hp:20,maxHp:30}} as NPC;
    const ready=rc();drawAnimatedNPC(ready,1,1,40,0,42,monster);
    expect(drawAtlasArtwork).toHaveBeenCalledWith(undefined,'creature-wolf',60,expect.any(Number),30.4);
    expect(ready.circle).not.toHaveBeenCalled();
    vi.mocked(drawAtlasArtwork).mockReturnValueOnce(false);
    const cold=rc();drawAnimatedNPC(cold,1,1,40,0,42,monster);
    expect(cold.circle).toHaveBeenCalled();
  });
  it('keeps fallback entity rough geometry deterministic for the same entity seed',()=>{
    const monster={id:'wolf-1',name:'Dark Wolf',type:'monster',stats:{hp:20,maxHp:30}} as NPC;
    vi.mocked(drawAtlasArtwork).mockReturnValue(false);
    const first=rc();drawAnimatedNPC(first,1,1,40,0,42,monster);
    const second=rc();drawAnimatedNPC(second,1,1,40,0,42,monster);
    expect(JSON.stringify(second.circle.mock.calls)).toBe(JSON.stringify(first.circle.mock.calls));
    expect(first.circle.mock.calls[0][3].seed).toBeGreaterThan(0);
  });
});
