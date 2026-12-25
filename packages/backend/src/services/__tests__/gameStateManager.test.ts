import { GAME_CONFIG, PlayerClass } from '@chatterealm/shared';
import { GameStateManager } from '../gameStateManager';

describe('GameStateManager', () => {
  let gameStateManager: GameStateManager;

  beforeEach(async () => {
    gameStateManager = await GameStateManager.create({ options: { worldType: 'test', generateNPCs: false } });
  });

  const input = (characterClass: string) => ({
    name: 'Test Player',
    emoji: '👤',
    characterClass,
    color: { r: 1, g: 2, b: 3 },
  });

  it('should be created', () => {
    expect(gameStateManager).toBeDefined();
  });

  it.each([
    ['mochi', PlayerClass.MOCHI],
    ['bao', PlayerClass.BAO],
    ['kiko', PlayerClass.KIKO],
    ['knight', PlayerClass.MOCHI],
    ['rogue', PlayerClass.BAO],
    ['mage', PlayerClass.KIKO],
  ] as const)('creates %s with canonical class stats', async (requestedClass, expectedClass) => {
    const player = await gameStateManager.createPlayer(input(requestedClass));
    expect(player.class).toBe(expectedClass);
    expect(player.stats).toEqual(GAME_CONFIG.baseStats[expectedClass]);
    expect(player.health).toBe(GAME_CONFIG.baseStats[expectedClass].hp);
  });

  it('rejects unknown classes without adding a player', async () => {
    await expect(gameStateManager.createPlayer(input('unknown'))).rejects.toThrow('Invalid character class');
    expect(gameStateManager.getGameWorld().players).toHaveLength(0);
  });

  it('does not run NPC attacks after a cataclysm round resolves with a winner', async () => {
    const winner = await gameStateManager.createPlayer(input('mochi'));
    const world = gameStateManager.getGameWorld();
    world.phase = 'cataclysm';
    world.round = {
      number: 1,
      status: 'resolved',
      entrantCount: 2,
      aliveCount: 1,
      winner: { id: winner.id, displayName: winner.displayName },
      previousResult: { number: 1, winner: { id: winner.id, displayName: winner.displayName }, reason: 'last-survivor' },
    };
    world.npcs.push({
      id: 'npc-aggro',
      name: 'Wolf',
      type: 'wolf',
      archetypeId: 'wolf',
      position: { x: winner.position.x + 1, y: winner.position.y },
      stats: { hp: 50, maxHp: 50, attack: 25, defense: 5, speed: 6 },
      behavior: 'aggressive',
      lootTable: [],
      isAlive: true,
      lastMoveTime: 0,
    });

    const onNpcAttack = jest.fn();
    gameStateManager.update({ now: Date.now() + 5000, onNpcAttack });
    expect(onNpcAttack).not.toHaveBeenCalled();
    expect(winner.isAlive).toBe(true);
  });
});
