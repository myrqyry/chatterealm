import { GameWorld, Position, GAME_CONFIG, getRebirthOrder, BiomeType, type Item, type RegionThemeId } from '@chatterealm/shared';
import { LootManager } from './LootManager';
import { NPCManager } from './NPCManager';
import { buildingCells, positionKey, selectNewRegion, type RegionPlan } from './regionPlan';

export interface GameEvent {
  type: string;
  data?: any;
}

export interface GameActionResult {
  success: boolean;
  message: string;
  data?: any;
}

export class CataclysmService {
  private lootManager: LootManager;
  private npcManager: NPCManager;
  private occupiedPositions: Set<string>;
  private contractionStartedAt = 0;
  private initialRadius = 0;
  private redrawOrder: Position[] = [];
  private nextRegion: RegionPlan | null = null;
  private nextThemeOverride: RegionThemeId | undefined;
  private readonly rebirthDuration = 15000;
  private cataclysmDurationMs = GAME_CONFIG.cataclysmDuration;

  constructor(lootManager: LootManager, npcManager: NPCManager, occupiedPositions: Set<string>) {
    this.lootManager = lootManager;
    this.npcManager = npcManager;
    this.occupiedPositions = occupiedPositions;
  }

  public setNextTheme(theme?: RegionThemeId): void {
    this.nextThemeOverride = theme;
  }

  public dropCommunitySupply(gameWorld: GameWorld): Item | null {
    if (gameWorld.items.length >= 40) return null;
    const occupied = new Set([
      ...gameWorld.players.filter(p => p.isAlive).map(p => positionKey(p.position)),
      ...gameWorld.items.filter(i => i.position).map(i => positionKey(i.position!)),
      ...buildingCells(gameWorld.buildings).map(positionKey),
    ]);
    const center = gameWorld.cataclysmCircle.center;
    const spot = gameWorld.grid.flat()
      .filter(t => t.type !== BiomeType.MOUNTAIN && !occupied.has(positionKey(t.position)))
      .sort((a, b) =>
        Math.hypot(a.position.x - center.x, a.position.y - center.y) -
        Math.hypot(b.position.x - center.x, b.position.y - center.y))[0];
    if (!spot) return null;
    const generated = this.lootManager.generateTerrainBasedLoot(spot.position, spot.type, true);
    if (!generated) return null;
    const item: Item = { ...generated, isHidden: false, canBeLooted: true, revealProgress: 1 };
    gameWorld.items.push(item);
    return item;
  }

  /**
   * Start the cataclysm event
   */
  public setCataclysmDurationMs(durationMs: number): void {
    if (Number.isFinite(durationMs) && durationMs >= 10000) {
      this.cataclysmDurationMs = durationMs;
    }
  }

  public shiftTimers(deltaMs: number, gameWorld: GameWorld): void {
    if (!Number.isFinite(deltaMs) || deltaMs === 0) return;
    if (this.contractionStartedAt > 0) this.contractionStartedAt += deltaMs;
    if (gameWorld.cataclysmCircle.nextShrinkTime > 0) {
      gameWorld.cataclysmCircle.nextShrinkTime += deltaMs;
    }
    if (gameWorld.rebirth) {
      gameWorld.rebirth.startedAt += deltaMs;
      gameWorld.rebirth.endsAt += deltaMs;
    }
  }

  public startCataclysm(gameWorld: GameWorld): { result: GameActionResult, events: GameEvent[] } {
    if (gameWorld.phase !== 'exploration' || gameWorld.cataclysmCircle.isActive) {
      return { result: { success: false, message: 'Cataclysm is already active.' }, events: [] };
    }

    this.contractionStartedAt = Date.now();
    const { center } = gameWorld.cataclysmCircle;
    this.initialRadius = Math.max(1, ...gameWorld.grid.flat().map(
      tile => Math.hypot(tile.position.x - center.x, tile.position.y - center.y)
    ));
    gameWorld.cataclysmCircle.radius = this.initialRadius;
    gameWorld.cataclysmCircle.isActive = true;
    gameWorld.cataclysmCircle.nextShrinkTime = this.contractionStartedAt + this.cataclysmDurationMs;
    gameWorld.rebirth = null;
    gameWorld.phase = 'cataclysm';

    const event: GameEvent = { type: 'cataclysm_started', data: { timestamp: Date.now() } };

    return {
      result: {
        success: true,
        message: 'The cataclysm has begun! The world will start changing soon.'
      },
      events: [event]
    };
  }

  /**
   * Update cataclysm mechanics each tick
   */
  public updateCataclysm(gameWorld: GameWorld): void {
    const now = Date.now();
    if (gameWorld.phase === 'rebirth') {
      this.updateRebirth(gameWorld, now);
      return;
    }
    if (!gameWorld.cataclysmCircle.isActive) return;

    const progress = Math.max(0, Math.min(1,
      (now - this.contractionStartedAt) / this.cataclysmDurationMs
    ));
    gameWorld.cataclysmCircle.radius = this.initialRadius * (1 - progress);
    gameWorld.cataclysmRoughnessMultiplier = 1 + progress * 3;
    // Do not replace the map while the old ink is being destroyed.
    if (progress === 1) this.beginRebirth(gameWorld, now);
  }

  private beginRebirth(gameWorld: GameWorld, now: number): void {
    const { center } = gameWorld.cataclysmCircle;
    // Reconstruct from the outside inward, matching the contraction.
    this.redrawOrder = getRebirthOrder(gameWorld.grid, center);
    const preferredTheme = this.nextThemeOverride;
    this.nextThemeOverride = undefined;
    this.nextRegion = selectNewRegion(
      gameWorld.grid,
      gameWorld.regionSeed ?? gameWorld.lastResetTime,
      gameWorld.players.map(p => p.position),
      { planVersion: 2, previousTheme: gameWorld.regionTheme, preferredTheme }
    );
    gameWorld.cataclysmCircle.isActive = false;
    gameWorld.cataclysmCircle.nextShrinkTime = 0;
    gameWorld.phase = 'rebirth';
    gameWorld.rebirth = {
      startedAt: now, endsAt: now + this.rebirthDuration,
      revealedCells: 0, totalCells: this.redrawOrder.length
    };
    // The old world's entities disappear with its ink; keep viewer characters.
    gameWorld.items = [];
    gameWorld.npcs = [];
    gameWorld.buildings = [];
  }

  private updateRebirth(gameWorld: GameWorld, now: number): void {
    const rebirth = gameWorld.rebirth;
    if (!rebirth || !this.nextRegion) return;
    const plan = this.nextRegion;
    const progress = Math.max(0, Math.min(1,
      (now - rebirth.startedAt) / (rebirth.endsAt - rebirth.startedAt)
    ));
    const target = Math.floor(progress * rebirth.totalCells);
    const occupied = new Set(gameWorld.players.map(p => `${p.position.x},${p.position.y}`));
    // Each tile is rewritten once, even after a delayed tick.
    for (let i = rebirth.revealedCells; i < target; i++) {
      const { x, y } = this.redrawOrder[i];
      const tile = plan.grid[y][x];
      gameWorld.grid[y][x] = tile;
      const building = plan.buildings.find(b => b.position.x === x && b.position.y === y);
      if (building) gameWorld.buildings.push(building);
      if (plan.lootSpots.some(p => p.x === x && p.y === y)) {
        const item = this.lootManager.generateTerrainBasedLoot(tile.position, tile.type, true);
        if (item) gameWorld.items.push({ ...item, isHidden: false, canBeLooted: true, revealProgress: 1 });
      }
    }
    gameWorld.rebirth = { ...rebirth, revealedCells: target };
    gameWorld.cataclysmRoughnessMultiplier = 4 - progress * 3;
    if (progress < 1) return;

    for (const p of buildingCells(gameWorld.buildings)) occupied.add(positionKey(p));
    this.npcManager.updateOccupiedPositions(occupied);
    gameWorld.npcs = this.npcManager.generateNPCs(gameWorld.grid[0]?.length ?? 0, gameWorld.grid.length, gameWorld.grid);
    gameWorld.phase = 'exploration';
    gameWorld.rebirth = null;
    gameWorld.cataclysmCircle.radius = this.initialRadius;
    gameWorld.cataclysmRoughnessMultiplier = 1;
    gameWorld.lastResetTime = now;
    gameWorld.worldAge = 0;
    gameWorld.regionSeed = plan.seed;
    if (plan.theme) gameWorld.regionTheme = plan.theme;
    this.nextRegion = null;
    this.redrawOrder = [];
  }

  /**
   * Regenerate terrain for world reset
   */
  private regenerateTerrain(gameWorld: GameWorld): void {
    const plan = selectNewRegion(
      gameWorld.grid,
      gameWorld.regionSeed ?? gameWorld.lastResetTime,
      [],
      { planVersion: 2, previousTheme: gameWorld.regionTheme }
    );
    gameWorld.grid = plan.grid;
    gameWorld.regionSeed = plan.seed;
    if (plan.theme) gameWorld.regionTheme = plan.theme;
    gameWorld.buildings = plan.buildings;
    gameWorld.items = plan.lootSpots.flatMap(p => {
      const item = this.lootManager.generateTerrainBasedLoot(p, plan.grid[p.y][p.x].type);
      return item ? [{ ...item, isHidden: false, canBeLooted: true, revealProgress: 1 }] : [];
    });
    this.npcManager.updateOccupiedPositions(new Set(buildingCells(plan.buildings).map(positionKey)));
    gameWorld.npcs = this.npcManager.generateNPCs(plan.grid[0]?.length ?? 0, plan.grid.length, plan.grid);
    this.nextRegion = null;
  }

  /**
   * Check if a position is in the cataclysm circle
   */
  public isInCataclysmCircle(position: Position, gameWorld: GameWorld): boolean {
    if (!gameWorld.cataclysmCircle.isActive) return false;
    
    const center = gameWorld.cataclysmCircle.center;
    const distance = Math.sqrt(Math.pow(position.x - center.x, 2) + Math.pow(position.y - center.y, 2));
    return distance > gameWorld.cataclysmCircle.radius;
  }

  /**
   * Get cataclysm status information
   */
  public getCataclysmStatus(gameWorld: GameWorld): {
    isActive: boolean;
    radius: number;
    center: Position;
    nextShrinkTime: number;
    phase: string;
  } {
    return {
      isActive: gameWorld.cataclysmCircle.isActive,
      radius: gameWorld.cataclysmCircle.radius,
      center: gameWorld.cataclysmCircle.center,
      nextShrinkTime: gameWorld.cataclysmCircle.nextShrinkTime,
      phase: gameWorld.phase
    };
  }

  /**
   * Force trigger world regeneration (admin command)
   */
  public regenerateWorld(gameWorld: GameWorld): GameActionResult {
    // Clear all existing entities
    gameWorld.players = [];
    gameWorld.npcs = [];
    gameWorld.items = [];

    // Reset occupied positions
    this.occupiedPositions.clear();

    // Regenerate terrain
    this.regenerateTerrain(gameWorld);

    // Reset cataclysm
    gameWorld.cataclysmCircle.isActive = false;
    gameWorld.cataclysmCircle.radius = Math.max(GAME_CONFIG.gridWidth, GAME_CONFIG.gridHeight);
    gameWorld.cataclysmCircle.nextShrinkTime = 0;
    gameWorld.cataclysmRoughnessMultiplier = 1.0;
    gameWorld.phase = 'exploration';
    gameWorld.rebirth = null;
    this.redrawOrder = [];

    // Reset world age
    gameWorld.worldAge = 0;
    gameWorld.lastResetTime = Date.now();

    return {
      success: true,
      message: 'World has been completely regenerated.',
      data: { worldAge: gameWorld.worldAge }
    };
  }

  /**
   * Update occupied positions reference
   */
  public updateOccupiedPositions(occupiedPositions: Set<string>): void {
    this.occupiedPositions = occupiedPositions;
  }
}
