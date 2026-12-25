import {
  BUILDING_BLUEPRINTS,
  BiomeType,
  Buff,
  BuildingType,
  ItemType,
} from '@chatterealm/shared';
import { generateRegionV2 } from '../regionPlan';

describe('BUILDING_BLUEPRINTS & generateRegionV2 (E-42)', () => {
  it('defines a valid blueprint for every BuildingType enum value', () => {
    const allTypes = Object.values(BuildingType);
    expect(allTypes.length).toBe(20);
    for (const type of allTypes) {
      const bp = BUILDING_BLUEPRINTS[type];
      expect(bp).toBeDefined();
      expect(bp.name.length).toBeGreaterThan(0);
      expect(bp.maxSupplies).toBeGreaterThanOrEqual(1);
      expect(bp.size.width).toBeGreaterThanOrEqual(1);
      expect(bp.size.height).toBeGreaterThanOrEqual(1);
    }
  });

  it('assigns SpeedBoost to STABLES and WATCHTOWER', () => {
    expect(BUILDING_BLUEPRINTS[BuildingType.STABLES].providesBuff).toBe(Buff.SpeedBoost);
    expect(BUILDING_BLUEPRINTS[BuildingType.WATCHTOWER].providesBuff).toBe(Buff.SpeedBoost);
  });

  it('biases BLACKSMITH loot toward weapons and armor', () => {
    const prefs = BUILDING_BLUEPRINTS[BuildingType.BLACKSMITH].preferredItemTypes;
    expect(prefs).toContain(ItemType.WEAPON);
    expect(prefs).toContain(ItemType.ARMOR);
  });

  it('marks BRIDGE and GATE as passable', () => {
    expect(BUILDING_BLUEPRINTS[BuildingType.BRIDGE].isPassable).toBe(true);
    expect(BUILDING_BLUEPRINTS[BuildingType.GATE].isPassable).toBe(true);
  });

  it('spawns 4-5 distinct landmarks with passable BRIDGE over RIVER in generateRegionV2', () => {
    const region = generateRegionV2(20, 15, 424242);
    expect(region.buildings.length).toBeGreaterThanOrEqual(4);
    expect(region.buildings.length).toBeLessThanOrEqual(5);

    const uniqueTypes = new Set(region.buildings.map((b) => b.type));
    expect(uniqueTypes.size).toBe(region.buildings.length);

    const hasSpeedBoost = region.buildings.some((b) => b.providesBuff === Buff.SpeedBoost);
    expect(hasSpeedBoost).toBe(true);

    const bridge = region.buildings.find((b) => b.type === BuildingType.BRIDGE);
    if (bridge) {
      expect(bridge.isPassable).toBe(true);
      const tile = region.grid[bridge.position.y][bridge.position.x];
      expect(tile.type).toBe(BiomeType.RIVER);
    }
  });
});
