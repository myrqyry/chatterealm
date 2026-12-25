import {
  BESTIARY_KEYS,
  BiomeType,
  CREATURE_BESTIARY,
  ItemRarity,
  type NPC,
  type Terrain,
} from '@chatterealm/shared';
import * as fs from 'fs';
import * as path from 'path';
import { LootManager } from '../LootManager';
import { NPCManager } from '../NPCManager';

function makeGrid(width: number, height: number, type: BiomeType): Terrain[][] {
  return Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => ({
      type,
      position: { x, y },
      movementCost: 1,
      defenseBonus: 0,
      visibilityModifier: 1,
    })),
  );
}

describe('CREATURE_BESTIARY & NPCManager (E-43)', () => {
  it('maintains distinct stat envelopes across archetypes', () => {
    expect(CREATURE_BESTIARY.troll.baseStats.hp).toBeGreaterThan(CREATURE_BESTIARY.bear.baseStats.hp);
    expect(CREATURE_BESTIARY.bear.baseStats.hp).toBeGreaterThan(CREATURE_BESTIARY.wolf.baseStats.hp);
    expect(CREATURE_BESTIARY.wolf.baseStats.hp).toBeGreaterThan(CREATURE_BESTIARY.goblin.baseStats.hp);
  });

  it('covers 100% of creature sprite keys in realmAtlas.ts', () => {
    const atlasPath = path.resolve(__dirname, '../../../../frontend/src/services/realmAtlas.ts');
    const atlasContent = fs.readFileSync(atlasPath, 'utf8');
    for (const key of BESTIARY_KEYS) {
      const spriteKey = `creature-${key}`;
      expect(atlasContent).toContain(spriteKey);
    }
  });

  it('filters spawns by biome and caps elites at 20%', () => {
    const manager = new NPCManager(new Set<string>());
    const grid = makeGrid(20, 15, BiomeType.FOREST);
    const npcs = manager.generateNPCs(20, 15, grid);
    expect(npcs.length).toBeGreaterThan(0);

    let elites = 0;
    for (const npc of npcs) {
      const def = CREATURE_BESTIARY[npc.archetypeId as keyof typeof CREATURE_BESTIARY];
      expect(def).toBeDefined();
      expect(def.preferredBiomes).toContain(BiomeType.FOREST);
      if (npc.tier === 'elite') elites++;
    }
    expect(elites / npcs.length).toBeLessThanOrEqual(0.2 + 1e-6);
  });

  it('enforces uncommon+ rarity floor on elite drops via rollNpcLoot', () => {
    const lootManager = new LootManager();
    const eliteNpc: NPC = {
      id: 'elite-1',
      name: 'Ancient Troll',
      type: 'troll',
      archetypeId: 'troll',
      tier: 'elite',
      position: { x: 1, y: 1 },
      stats: { hp: 200, maxHp: 200, attack: 25, defense: 14, speed: 4 },
      behavior: 'aggressive',
      lootTable: [],
      isAlive: true,
      lastMoveTime: 0,
    };

    for (let i = 0; i < 20; i++) {
      const items = lootManager.rollNpcLoot(eliteNpc, () => 0);
      expect(items.length).toBeGreaterThan(0);
      for (const item of items) {
        expect([ItemRarity.UNCOMMON, ItemRarity.RARE, ItemRarity.EPIC, ItemRarity.LEGENDARY]).toContain(
          item.rarity,
        );
      }
    }
  });

  it('scales generateItemStats strictly monotonically across all rarities', () => {
    const lootManager = new LootManager();
    const statsFor = (rarity: ItemRarity) =>
      (lootManager as unknown as { generateItemStats: (t: string, r: string) => { attack: number } })
        .generateItemStats('weapon', rarity).attack;

    expect(statsFor(ItemRarity.LEGENDARY)).toBeGreaterThan(statsFor(ItemRarity.EPIC));
    expect(statsFor(ItemRarity.EPIC)).toBeGreaterThan(statsFor(ItemRarity.RARE));
    expect(statsFor(ItemRarity.RARE)).toBeGreaterThan(statsFor(ItemRarity.UNCOMMON));
    expect(statsFor(ItemRarity.UNCOMMON)).toBeGreaterThan(statsFor(ItemRarity.COMMON));
  });

  it('falls back cleanly when rollNpcLoot receives an unknown archetype', () => {
    const lootManager = new LootManager();
    const unknownNpc: NPC = {
      id: 'unknown-1',
      name: 'Mystery',
      type: 'mystery_beast',
      position: { x: 0, y: 0 },
      stats: { hp: 20, maxHp: 20, attack: 5, defense: 2, speed: 4 },
      behavior: 'passive',
      lootTable: [],
      isAlive: true,
      lastMoveTime: 0,
    };

    const items = lootManager.rollNpcLoot(unknownNpc, () => 0);
    expect(items).toHaveLength(1);
    expect(items[0].rarity).toBeDefined();
  });
});
