import { BiomeType, Buff, type NPC, type Player, type Terrain } from '@chatterealm/shared';
import { BuffService } from '../BuffService';
import { CombatService } from '../CombatService';
import { NPCManager } from '../NPCManager';

function makeGrid(width = 12, height = 12): Terrain[][] {
  return Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => ({
      type: BiomeType.GRASSLAND,
      position: { x, y },
      movementCost: 1,
      defenseBonus: 0,
      visibilityModifier: 1,
    })),
  );
}

function makePlayer(x: number, y: number, id = 'p1'): Player {
  return {
    id,
    displayName: 'Hero',
    avatar: '',
    position: { x, y },
    level: 1,
    experience: 0,
    health: 100,
    mana: 50,
    stamina: 50,
    hunger: 100,
    thirst: 100,
    class: 'mochi',
    baseStats: { hp: 100, maxHp: 100, attack: 12, defense: 6, speed: 6 },
    stats: { hp: 100, maxHp: 100, attack: 12, defense: 6, speed: 6 },
    inventory: [],
    equipment: {},
    buffs: [],
    achievements: [],
    titles: [],
    isAlive: true,
    lastMoveTime: 0,
  } as unknown as Player;
}

function makeNpc(overrides: Partial<NPC>): NPC {
  return {
    id: 'n1',
    name: 'Test NPC',
    type: 'wolf',
    archetypeId: 'wolf',
    tier: 'normal',
    position: { x: 5, y: 5 },
    spawnPosition: { x: 5, y: 5 },
    stats: { hp: 40, maxHp: 40, attack: 12, defense: 4, speed: 10 },
    behavior: 'aggressive',
    lootTable: [],
    isAlive: true,
    lastMoveTime: 0,
    ...overrides,
  };
}

describe('Active NPC behavior AI & counterattacks (E-05)', () => {
  it('wolf chases within radius 3, telegraphs 1 tick, and strikes after telegraph', () => {
    const manager = new NPCManager(new Set<string>());
    const grid = makeGrid();
    const player = makePlayer(6, 5);
    const wolf = makeNpc({
      id: 'wolf-1',
      type: 'wolf',
      archetypeId: 'wolf',
      behavior: 'aggressive',
      position: { x: 4, y: 5 },
    });
    const hits: Array<{ npc: NPC; player: Player }> = [];

    manager.updateNPCs([wolf], grid, {
      players: [player],
      now: 20000,
      onAttack: (npc, p) => hits.push({ npc, player: p }),
    });
    expect(wolf.position.x).toBe(5);
    expect(hits).toHaveLength(0);

    manager.updateNPCs([wolf], grid, {
      players: [player],
      now: 21500,
      onAttack: (npc, p) => hits.push({ npc, player: p }),
    });
    expect(wolf.intent?.targetId).toBe(player.id);
    expect(hits).toHaveLength(0);

    manager.updateNPCs([wolf], grid, {
      players: [player],
      now: 23000,
      onAttack: (npc, p) => hits.push({ npc, player: p }),
    });
    expect(hits).toHaveLength(1);
    expect(hits[0].npc.id).toBe('wolf-1');
  });

  it('goblin flees adjacent player', () => {
    const manager = new NPCManager(new Set<string>());
    const grid = makeGrid();
    const player = makePlayer(5, 5);
    const goblin = makeNpc({
      id: 'gob-1',
      type: 'goblin',
      archetypeId: 'goblin',
      behavior: 'passive',
      position: { x: 6, y: 5 },
      stats: { hp: 25, maxHp: 25, attack: 5, defense: 2, speed: 12 },
    });

    manager.updateNPCs([goblin], grid, { players: [player], now: 20000 });
    const dist = Math.abs(goblin.position.x - player.position.x) + Math.abs(goblin.position.y - player.position.y);
    expect(dist).toBeGreaterThan(1);
  });

  it('bear ignores distant player and leashes back home when unprovoked', () => {
    const manager = new NPCManager(new Set<string>());
    const grid = makeGrid();
    const player = makePlayer(1, 1);
    const bear = makeNpc({
      id: 'bear-1',
      type: 'bear',
      archetypeId: 'bear',
      behavior: 'defensive',
      position: { x: 9, y: 5 },
      spawnPosition: { x: 5, y: 5 },
    });

    manager.updateNPCs([bear], grid, { players: [player], now: 20000 });
    const homeDist = Math.abs(bear.position.x - 5) + Math.abs(bear.position.y - 5);
    expect(homeDist).toBeLessThan(4);
  });

  it('spider applies Poison via CombatService.processNpcAttack()', () => {
    const combat = new CombatService();
    const buffs = new BuffService();
    const player = makePlayer(6, 5);
    const spider = makeNpc({
      id: 'spd-1',
      type: 'spider',
      archetypeId: 'spider',
      behavior: 'aggressive',
      position: { x: 5, y: 5 },
      onHitEffect: Buff.Poison,
    });

    const result = combat.processNpcAttack(spider, player, 25000, buffs);
    expect(result.damage).toBeGreaterThan(0);
    expect((player.buffs ?? []).some((b) => b.type === Buff.Poison)).toBe(true);
    expect(player.health).toBe(player.stats.hp);
  });

  it('freezes NPC AI during pause and rebirth phase', () => {
    const manager = new NPCManager(new Set<string>());
    const grid = makeGrid();
    const player = makePlayer(6, 5);
    const wolf = makeNpc({ position: { x: 5, y: 5 } });
    const hits: number[] = [];

    manager.updateNPCs([wolf], grid, {
      players: [player],
      now: 20000,
      paused: true,
      onAttack: () => hits.push(1),
    });
    manager.updateNPCs([wolf], grid, {
      players: [player],
      now: 22000,
      phase: 'rebirth',
      onAttack: () => hits.push(1),
    });
    expect(hits).toHaveLength(0);
    expect(wolf.intent).toBeUndefined();
  });

  it('enforces 10s spawn grace on freshly spawned players', () => {
    const manager = new NPCManager(new Set<string>());
    const grid = makeGrid();
    const player = makePlayer(6, 5);
    (player as Player & { spawnTime?: number }).spawnTime = 10000;
    const wolf = makeNpc({ position: { x: 5, y: 5 } });
    const hits: number[] = [];

    manager.updateNPCs([wolf], grid, {
      players: [player],
      now: 15000,
      onAttack: () => hits.push(15000),
    });
    expect(wolf.intent).toBeUndefined();
    expect(hits).toHaveLength(0);
  });
});
