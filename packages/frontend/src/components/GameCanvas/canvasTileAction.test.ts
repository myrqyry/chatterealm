import { BiomeType, BuildingType, ItemRarity, ItemType, type Building, type GameWorld, type Item } from '@chatterealm/shared';
import { describe, expect, it } from 'vitest';
import { getCanvasTileAction } from './canvasTileAction';

const building: Building = { id: 'clicked', name: 'Warehouse', emoji: '🏠', description: '',
  type: BuildingType.HOUSE, position: { x: 5, y: 5 }, size: { width: 2, height: 2 },
  isAccessible: false, spawnChance: 1, terrainPreference: [BiomeType.PLAIN] };
const hidden: Item = { id: 'hidden', name: 'Hidden', rarity: ItemRarity.COMMON, description: '',
  type: ItemType.CONSUMABLE, position: { x: 5, y: 5 }, revealDuration: 0, revealProgress: 0,
  isHidden: true, canBeLooted: false, stats: {} };
const loot: Item = { ...hidden, id: 'loot', revealProgress: 1, isHidden: false, canBeLooted: true };
const player = { id: 'player', position: { x: 4, y: 5 } };
const world = { players: [], npcs: [], items: [], buildings: [building] } satisfies
  Pick<GameWorld,'players'|'npcs'|'items'|'buildings'>;

describe('contextual realm map click', () => {
  it('selects the exact reachable landmark, including its non-origin tiles', () => {
    expect(getCanvasTileAction(world, player, { x: 6, y: 6 })).toEqual({ type: 'search', id: 'clicked' });
    expect(getCanvasTileAction(world, { ...player, position: {x: 3, y: 5} }, { x: 6, y: 6 })).toEqual({ type: 'move' });
  });

  it('selects reachable revealed loot over a hidden item on a landmark tile', () => {
    expect(getCanvasTileAction({ ...world, items: [hidden, loot] }, player, { x: 5, y: 5 }))
      .toEqual({ type: 'item', item: loot });
  });

  it('retains existing hidden-item interaction outside landmarks', () => {
    expect(getCanvasTileAction({ ...world, buildings: [], items: [hidden] }, player, { x: 5, y: 5 }))
      .toEqual({ type: 'item', item: hidden });
  });
});
