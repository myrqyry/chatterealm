import { BiomeType } from '../types/biomes';
import { Buff, ItemRarity, ItemType, type Stats } from '../types/game';

export type CreatureArchetypeId =
  | 'goblin'
  | 'wolf'
  | 'bandit'
  | 'spider'
  | 'skeleton'
  | 'orc'
  | 'bear'
  | 'troll';

export type CreaturePrefixId = 'Wild' | 'Dark' | 'Ancient' | 'Cursed';

export interface LootTableSpec {
  dropChance: number;
  itemTypes: ItemType[];
  rarityWeights: Partial<Record<ItemRarity, number>>;
}

export interface CreatureArchetype {
  id: CreatureArchetypeId;
  name: string;
  atlasKey: string;
  baseStats: Stats;
  behavior: 'aggressive' | 'defensive' | 'passive' | 'wandering';
  preferredBiomes: BiomeType[];
  lootTable: LootTableSpec;
  onHitEffect?: Buff;
}

export interface CreaturePrefix {
  id: CreaturePrefixId;
  statMultiplier: number;
  isElite: boolean;
}

export const CREATURE_PREFIXES: Record<CreaturePrefixId, CreaturePrefix> = {
  Wild: { id: 'Wild', statMultiplier: 0.9, isElite: false },
  Dark: { id: 'Dark', statMultiplier: 1.1, isElite: false },
  Ancient: { id: 'Ancient', statMultiplier: 1.3, isElite: true },
  Cursed: { id: 'Cursed', statMultiplier: 1.45, isElite: true },
};

export const CREATURE_PREFIX_LIST: CreaturePrefix[] = Object.values(CREATURE_PREFIXES);

export const CREATURE_BESTIARY: Record<CreatureArchetypeId, CreatureArchetype> = {
  goblin: {
    id: 'goblin',
    name: 'Goblin',
    atlasKey: 'creature-goblin',
    baseStats: { hp: 28, maxHp: 28, attack: 5, defense: 2, speed: 3 },
    behavior: 'passive',
    preferredBiomes: [BiomeType.PLAIN, BiomeType.GRASSLAND, BiomeType.HILLS, BiomeType.FOREST, BiomeType.CLEARING],
    lootTable: {
      dropChance: 0.35,
      itemTypes: [ItemType.CONSUMABLE, ItemType.WEAPON],
      rarityWeights: { [ItemRarity.COMMON]: 70, [ItemRarity.UNCOMMON]: 25, [ItemRarity.RARE]: 5 },
    },
  },
  wolf: {
    id: 'wolf',
    name: 'Wolf',
    atlasKey: 'creature-wolf',
    baseStats: { hp: 40, maxHp: 40, attack: 8, defense: 3, speed: 4 },
    behavior: 'aggressive',
    preferredBiomes: [BiomeType.FOREST, BiomeType.DENSE_FOREST, BiomeType.GRASSLAND, BiomeType.HILLS, BiomeType.ROLLING_HILLS, BiomeType.SNOW],
    lootTable: {
      dropChance: 0.3,
      itemTypes: [ItemType.CONSUMABLE, ItemType.ARMOR],
      rarityWeights: { [ItemRarity.COMMON]: 60, [ItemRarity.UNCOMMON]: 30, [ItemRarity.RARE]: 10 },
    },
  },
  bandit: {
    id: 'bandit',
    name: 'Bandit',
    atlasKey: 'creature-bandit',
    baseStats: { hp: 46, maxHp: 46, attack: 9, defense: 4, speed: 3 },
    behavior: 'aggressive',
    preferredBiomes: [BiomeType.PLAIN, BiomeType.URBAN_RUINS, BiomeType.ANCIENT_RUINS, BiomeType.DESERT, BiomeType.SAND, BiomeType.HILLS],
    lootTable: {
      dropChance: 0.5,
      itemTypes: [ItemType.WEAPON, ItemType.ARMOR, ItemType.CONSUMABLE],
      rarityWeights: { [ItemRarity.COMMON]: 45, [ItemRarity.UNCOMMON]: 35, [ItemRarity.RARE]: 18, [ItemRarity.EPIC]: 2 },
    },
  },
  spider: {
    id: 'spider',
    name: 'Spider',
    atlasKey: 'creature-spider',
    baseStats: { hp: 36, maxHp: 36, attack: 7, defense: 3, speed: 4 },
    behavior: 'aggressive',
    preferredBiomes: [BiomeType.FOREST, BiomeType.DENSE_FOREST, BiomeType.SWAMP, BiomeType.MARSH, BiomeType.JUNGLE, BiomeType.DENSE_JUNGLE, BiomeType.TOXIC_ZONE, BiomeType.INFECTED_NORMAL],
    lootTable: {
      dropChance: 0.35,
      itemTypes: [ItemType.CONSUMABLE],
      rarityWeights: { [ItemRarity.COMMON]: 50, [ItemRarity.UNCOMMON]: 35, [ItemRarity.RARE]: 15 },
    },
    onHitEffect: Buff.Poison,
  },
  skeleton: {
    id: 'skeleton',
    name: 'Skeleton',
    atlasKey: 'creature-skeleton',
    baseStats: { hp: 44, maxHp: 44, attack: 8, defense: 5, speed: 2 },
    behavior: 'wandering',
    preferredBiomes: [BiomeType.ANCIENT_RUINS, BiomeType.URBAN_RUINS, BiomeType.WASTELAND, BiomeType.RADIATION_FIELD, BiomeType.INFECTED_HEAVY, BiomeType.INFECTED_CORE],
    lootTable: {
      dropChance: 0.45,
      itemTypes: [ItemType.WEAPON, ItemType.ARMOR],
      rarityWeights: { [ItemRarity.COMMON]: 40, [ItemRarity.UNCOMMON]: 40, [ItemRarity.RARE]: 18, [ItemRarity.EPIC]: 2 },
    },
  },
  orc: {
    id: 'orc',
    name: 'Orc',
    atlasKey: 'creature-orc',
    baseStats: { hp: 62, maxHp: 62, attack: 11, defense: 6, speed: 2 },
    behavior: 'aggressive',
    preferredBiomes: [BiomeType.HILLS, BiomeType.ROLLING_HILLS, BiomeType.ROUGH_TERRAIN, BiomeType.WASTELAND, BiomeType.PLAIN, BiomeType.FOREST],
    lootTable: {
      dropChance: 0.55,
      itemTypes: [ItemType.WEAPON, ItemType.ARMOR],
      rarityWeights: { [ItemRarity.COMMON]: 35, [ItemRarity.UNCOMMON]: 40, [ItemRarity.RARE]: 20, [ItemRarity.EPIC]: 5 },
    },
  },
  bear: {
    id: 'bear',
    name: 'Bear',
    atlasKey: 'creature-bear',
    baseStats: { hp: 74, maxHp: 74, attack: 12, defense: 8, speed: 2 },
    behavior: 'defensive',
    preferredBiomes: [BiomeType.FOREST, BiomeType.DENSE_FOREST, BiomeType.HILLS, BiomeType.SNOWY_HILLS, BiomeType.SNOW, BiomeType.MOUNTAIN_PEAK],
    lootTable: {
      dropChance: 0.45,
      itemTypes: [ItemType.ARMOR, ItemType.CONSUMABLE],
      rarityWeights: { [ItemRarity.COMMON]: 35, [ItemRarity.UNCOMMON]: 40, [ItemRarity.RARE]: 20, [ItemRarity.EPIC]: 5 },
    },
  },
  troll: {
    id: 'troll',
    name: 'Troll',
    atlasKey: 'creature-troll',
    baseStats: { hp: 96, maxHp: 96, attack: 15, defense: 10, speed: 1 },
    behavior: 'defensive',
    preferredBiomes: [BiomeType.MOUNTAIN_PEAK, BiomeType.SWAMP, BiomeType.MARSH, BiomeType.ROUGH_TERRAIN, BiomeType.WASTELAND, BiomeType.INFECTED_CORE],
    lootTable: {
      dropChance: 0.65,
      itemTypes: [ItemType.WEAPON, ItemType.ARMOR, ItemType.CONSUMABLE],
      rarityWeights: { [ItemRarity.UNCOMMON]: 45, [ItemRarity.RARE]: 35, [ItemRarity.EPIC]: 15, [ItemRarity.LEGENDARY]: 5 },
    },
  },
};

export const BESTIARY_KEYS = Object.keys(CREATURE_BESTIARY) as CreatureArchetypeId[];
