import { PlayerMovementService } from '../PlayerMovementService';
import { createMockGameWorld, createMockPlayer } from '../../testUtils/mockGameWorld';
import { BiomeType, BuildingType, GameWorld, Player, Position } from '@chatterealm/shared';

describe('PlayerMovementService', () => {
  let gameWorld: GameWorld;
  let player: Player;
  let movementService: PlayerMovementService;

  beforeEach(() => {
    gameWorld = createMockGameWorld(100, 100); // Create a large world
    player = createMockPlayer('player-1', 'Test Player', { x: 10, y: 10 });
    gameWorld.players.push(player);
    movementService = new PlayerMovementService(gameWorld);
  });

  it('preserves weighted path order, the search cap, and occupancy rules', () => {
    const world = createMockGameWorld(5, 5);
    world.grid[2][2].type = BiomeType.MOUNTAIN;
    world.grid[1][2].movementCost = 9;
    const target = { x: 4, y: 2 };
    world.players.push(createMockPlayer('target', 'Target', target));
    const service = new PlayerMovementService(world);
    const expected = [{ x: 1, y: 2 }, { x: 2, y: 3 }, { x: 3, y: 3 }, target];

    expect(service.findPath({ x: 0, y: 2 }, target, world.grid)).toEqual(expected);
    expect(service.findPath({ x: -1, y: 2 }, target, world.grid)).toEqual([{ x: 0, y: 2 }, ...expected]);
    expect(service.findPath({ x: 0, y: 2 }, target, world.grid, 2)).toBeNull();
    expect(service.findPath(target, target, world.grid)).toEqual([target]);
  });

  describe('requestMoveTo', () => {
    it('should reject distant move requests instantly without expensive pathfinding', () => {
      const target: Position = { x: 80, y: 80 }; // A target far away

      const startTime = performance.now();
      const result = movementService.requestMoveTo(player.id, target, gameWorld);
      const duration = performance.now() - startTime;

      // This will fail initially. The goal is to make it pass.
      expect(result.success).toBe(false);
      expect(result.message).toBe('Target is too far.');
      expect(duration).toBeLessThan(50); // Should be very fast
    });
  });

  it('allows moving onto a passable BRIDGE cell over RIVER', () => {
    const world = createMockGameWorld(5, 5);
    world.grid[2][2].type = BiomeType.RIVER;
    world.buildings.push({
      id: 'bridge-1',
      type: BuildingType.BRIDGE,
      name: 'Stone Bridge',
      emoji: '🌉',
      description: 'Crosses the river',
      position: { x: 2, y: 2 },
      size: { width: 1, height: 1 },
      isAccessible: true,
      isPassable: true,
      spawnChance: 1,
      terrainPreference: [BiomeType.RIVER],
    });
    const p = createMockPlayer('walker', 'Walker', { x: 1, y: 2 });
    world.players.push(p);

    const service = new PlayerMovementService(world);
    const result = service.movePlayer(p.id, { x: 2, y: 2 }, world);
    expect(result.success).toBe(true);
    expect(p.position).toEqual({ x: 2, y: 2 });
  });
});
