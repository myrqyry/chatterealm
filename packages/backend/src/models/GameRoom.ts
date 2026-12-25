import { isDeepStrictEqual } from 'node:util';
import { BUILDING_BLUEPRINTS, Buff, GameWorld, Player as PlayerData, PlayerProfile, GAME_CONFIG, GameStateDelta, WorldLifecycle, ItemType, ItemRarity, ClassAbilityId, type AbilityTarget, type GridCellPatch, type Item, type RegionThemeId } from '@chatterealm/shared';
import { GameStateManager } from '../services/gameStateManager';
import { Player } from './Player';
import { PlayerService } from '../services/PlayerService';
import { CombatService } from '../services/CombatService';
import { LootService } from '../services/LootService';
import { PlayerMovementService } from '../services/PlayerMovementService';
import { GameWorldManager } from '../services/GameWorldManager';
import { NPCManager } from '../services/NPCManager';
import { CataclysmService } from '../services/CataclysmService';
import { LootManager, type ItemResult } from '../services/LootManager';
import { AutoWanderService } from '../services/AutoWanderService';
import { clampEquipmentBonus, syncEffectiveStats } from '../services/playerStats';
import { BattleRoundService } from '../services/BattleRoundService';
import { BuffService } from '../services/BuffService';
import { EnvironmentEffectService } from '../services/EnvironmentEffectService';
import { ClassAbilityService, type AbilityResult } from '../services/ClassAbilityService';
import { StreamEventFeed } from '../services/StreamEventFeed';
import { REGION_THEME_IDS } from '../services/regionPlan';

export type CommunityEventKind = 'raid' | 'subscription' | 'gift-subscription' | 'cheer' | 'donation';
const COMMUNITY_COOLDOWN_MS = 15_000;
const MAX_THEME_VOTERS = 2048;

type DirtyCollection = 'players' | 'npcs' | 'items' | 'buildings' | 'grid' | 'world';
type DirtyFlags = Record<DirtyCollection, boolean>;

function createDirtyFlags(value: boolean): DirtyFlags {
  return {
    players: value,
    npcs: value,
    items: value,
    buildings: value,
    grid: value,
    world: value,
  };
}

type DeltaSnapshot = Record<Exclude<GameStateDelta['type'], 'grid_patch'>, string> & { phase: GameWorld['phase'] };

function serializeDeltaSnapshot(world: GameWorld): DeltaSnapshot {
  const lifecycle: WorldLifecycle = {
    phase: world.phase, cataclysmCircle: world.cataclysmCircle,
    cataclysmRoughnessMultiplier: world.cataclysmRoughnessMultiplier,
    worldAge: world.worldAge, lastResetTime: world.lastResetTime,
    rebirth: world.rebirth ?? null, round: world.round,
    regionSeed: world.regionSeed, regionTheme: world.regionTheme
  };
  return {
    phase: world.phase,
    players: JSON.stringify(world.players),
    npcs: JSON.stringify(world.npcs),
    items: JSON.stringify(world.items),
    buildings: JSON.stringify(world.buildings),
    grid: JSON.stringify(world.grid),
    world: JSON.stringify(lifecycle)
  };
}

function gridDelta(previous: DeltaSnapshot, current: DeltaSnapshot): GameStateDelta {
  const grid = JSON.parse(current.grid) as GameWorld['grid'];
  const full = { type: 'grid', data: grid } as const;
  if (previous.phase !== 'rebirth' && current.phase !== 'rebirth') return full;

  // Compare against the detached wire baseline, not the in-place room grid.
  // This also handles an accumulated batch after an unusually delayed broadcast.
  const before = JSON.parse(previous.grid) as GameWorld['grid'];
  if (before.length !== grid.length) return full;
  const patches: GridCellPatch[] = [];
  for (let y = 0; y < grid.length; y++) {
    if (before[y].length !== grid[y].length) return full;
    for (let x = 0; x < grid[y].length; x++) {
      const tile = grid[y][x];
      if (!isDeepStrictEqual(before[y][x], tile)) patches.push({x, y, tile});
    }
  }
  // A large catch-up batch can be larger than a complete grid. Include the
  // differing event-type names in the comparison; common envelope bytes cancel.
  return Buffer.byteLength(JSON.stringify(patches)) + 'grid_patch'.length <
      Buffer.byteLength(current.grid) + 'grid'.length
    ? { type: 'grid_patch', data: patches }
    : full;
}

export type { GameStateDelta } from '@chatterealm/shared';

export class GameRoom {
  id: string;
  private players: Map<string, Player> = new Map();
  private gameStateManager: GameStateManager;
  private playerService: PlayerService;
  private combatService: CombatService;
  private lootService: LootService;
  private movementService: PlayerMovementService;
  private cataclysmService: CataclysmService;
  private lastDeltaSnapshot: DeltaSnapshot;
  private dirtyFlags: DirtyFlags = createDirtyFlags(false);
  private battle = new BattleRoundService();
  private streamFeed = new StreamEventFeed();
  private wander = new AutoWanderService();
  private buffs = new BuffService();
  private environment = new EnvironmentEffectService();
  private abilities: ClassAbilityService;
  private themeVotes = new Map<string, RegionThemeId>();
  private lastCelebrationAt = -Infinity;
  private pacing = {
    paused: false,
    pausedAt: 0,
    preset: "standard" as "turbo" | "standard" | "chill",
    explorationMs: GAME_CONFIG.cataclysmDuration,
    cataclysmMs: GAME_CONFIG.cataclysmDuration,
  };

  private constructor(roomId: string) {
    this.id = roomId;
    // Properties will be initialized in the async `initialize` method
    this.players = new Map();
    this.gameStateManager = null!;
    this.playerService = null!;
    this.combatService = null!;
    this.lootService = null!;
    this.movementService = null!;
    this.cataclysmService = null!;
    this.abilities = null!;
    this.lastDeltaSnapshot = null!;
    this.dirtyFlags = createDirtyFlags(false);
  }

  public static async create(roomId: string): Promise<GameRoom> {
    const room = new GameRoom(roomId);
    await room.initialize();
    return room;
  }

  private async initialize(): Promise<void> {
    this.gameStateManager = await GameStateManager.create();
    const gameWorld = this.gameStateManager.getGameWorld();
    const npcManager = this.gameStateManager.getNPCManager();
    const gameWorldManager = this.gameStateManager.getGameWorldManager();
    this.playerService = new PlayerService(gameWorld, gameWorldManager, new Set(), new Set());
    this.combatService = new CombatService();
    this.abilities = new ClassAbilityService(
      (actor, target, damage) => this.combatService.processAttack(actor, target, actor.position, target.position, damage),
      (world, actor, target, damage) => this.battle.abilityAttack(world, actor, target, damage),
    );
    this.cataclysmService = new CataclysmService(new LootManager(), npcManager, new Set());
    this.lootService = new LootService(this.cataclysmService);
    this.movementService = new PlayerMovementService(gameWorld);
    this.battle.open(gameWorld);
    this.lastDeltaSnapshot = serializeDeltaSnapshot(gameWorld);
    this.dirtyFlags = createDirtyFlags(false);
  }

  private syncNpcOccupancy(world: GameWorld): void {
    const occupied = new Set<string>();
    for (const player of world.players) {
      if (player.isAlive) occupied.add(`${player.position.x},${player.position.y}`);
    }
    for (const npc of world.npcs) {
      if (npc.isAlive) occupied.add(`${npc.position.x},${npc.position.y}`);
    }
    for (const building of world.buildings) {
      if (building.isPassable ?? BUILDING_BLUEPRINTS[building.type]?.isPassable) continue;
      for (let y = 0; y < building.size.height; y++) {
        for (let x = 0; x < building.size.width; x++) {
          occupied.add(`${building.position.x + x},${building.position.y + y}`);
        }
      }
    }
    this.gameStateManager.getNPCManager().updateOccupiedPositions(occupied);
  }

  private beginCataclysm(world: GameWorld): { success: boolean; message: string } {
    const { result } = this.cataclysmService.startCataclysm(world);
    if (result.success) this.battle.start(world, Date.now());
    return result;
  }

  public getPacingState() {
    return {
      paused: this.pacing.paused,
      preset: this.pacing.preset,
      explorationMs: this.pacing.explorationMs,
      cataclysmMs: this.pacing.cataclysmMs,
    };
  }

  public togglePause(): { success: boolean; message: string; paused: boolean } {
    const now = Date.now();
    if (!this.pacing.paused) {
      this.pacing.paused = true;
      this.pacing.pausedAt = now;
      this.markDirty("world");
      return { success: true, message: "Match paused.", paused: true };
    }
    const delta = Math.max(0, now - this.pacing.pausedAt);
    const world = this.getGameState();
    world.lastResetTime += delta;
    this.cataclysmService.shiftTimers(delta, world);
    this.battle.shiftClock(delta);
    this.buffs.shiftClock(world, delta);
    this.abilities.shiftClock(world, delta);
    this.pacing.paused = false;
    this.pacing.pausedAt = 0;
    this.markDirty("world", "players");
    return { success: true, message: "Match resumed.", paused: false };
  }

  public setPacingPreset(preset: "turbo" | "standard" | "chill"): { success: boolean; message: string } {
    const presets = {
      turbo: { explorationMs: 90000, cataclysmMs: 90000 },
      standard: { explorationMs: 300000, cataclysmMs: 300000 },
      chill: { explorationMs: 600000, cataclysmMs: 300000 },
    } as const;
    const cfg = presets[preset];
    if (!cfg) return { success: false, message: "Unknown pacing preset." };
    this.pacing.preset = preset;
    this.pacing.explorationMs = cfg.explorationMs;
    this.pacing.cataclysmMs = cfg.cataclysmMs;
    this.cataclysmService.setCataclysmDurationMs(cfg.cataclysmMs);
    this.markDirty("world");
    return { success: true, message: `Pacing set to ${preset}.` };
  }

  /** Host launcher only. Neither player nor spectator sockets call this. */
  public startCataclysmEarly(expectedRound: number): { success: boolean; message: string } {
    const world = this.getGameState();
    if (world.phase !== 'exploration' || world.round?.status !== 'open' ||
        world.round.number !== expectedRound) {
      return { success: false, message: 'Round or phase changed; refresh and try again.' };
    }
    if (!world.players.some(player => player.isAlive)) {
      return { success: false, message: 'Wait for a participant to join.' };
    }
    return this.beginCataclysm(world);
  }

  /**
   * The main update tick for this room.
   */
  public update(): void {
    if (this.pacing.paused) return;
    const world = this.getGameState();
    const now = Date.now();
    this.syncNpcOccupancy(world);
    this.gameStateManager.update({
      now,
      paused: this.pacing.paused,
      onNpcAttack: (npc, player, at) => {
        const res = this.combatService.processNpcAttack(npc, player, at, this.buffs);
        this.recordCombat(npc.name, player.displayName, player.isAlive, res);
        this.markDirty('players', 'npcs');
      },
    });
    this.environment.update(world, now, this.buffs);
    this.buffs.update(world, now);
    this.abilities.update(world, now);
    this.movementService.updateOccupiedPositions(world);
    if (world.phase === 'exploration' && world.players.length > 0 &&
        world.worldAge >= this.pacing.explorationMs) {
      this.beginCataclysm(world);
    }
    const previousPhase = world.phase;
    const previousRadius = world.cataclysmCircle.radius;
    const deadline = world.cataclysmCircle.nextShrinkTime;
    this.cataclysmService.updateCataclysm(world);
    if (previousPhase === 'cataclysm') {
      const atRisk = world.players.filter(player => player.isAlive);
      this.battle.advance(world, Math.min(Date.now(), deadline || Date.now()), previousRadius, world.phase === 'rebirth');
      for (const player of atRisk) {
        if (!player.isAlive) this.streamFeed.record({ kind: 'storm', target: player.displayName });
      }
    }
    if (previousPhase === 'rebirth' && world.phase === 'exploration') this.battle.reopen(world);
    if (previousPhase === 'cataclysm' && world.phase === 'rebirth') this.themeVotes.clear();
    if (previousPhase === 'cataclysm' || previousPhase === 'rebirth' || world.phase === 'rebirth') {
      this.movementService.updateOccupiedPositions(world);
    }
    this.lootService.update(world, now, (player, building) => {
      if (building.providesBuff) this.buffs.apply(player, building.providesBuff, now);
      this.streamFeed.record({ kind: 'search', actor: player.displayName, landmark: building.name });
      this.markDirty('buildings', 'items', 'players');
    });
    this.wander.update(world, id => this.battle.canAct(world,id),
      (id,p) => this.movementService.movePlayer(id,p,world).success,
      id => this.pickupNearby(id).success,
      now,
      {
        heal: (id: string) => Boolean(this.healNearby(id)?.success),
        equip: (id: string) => Boolean(this.equipBest(id)?.success),
        search: (id: string) => Boolean(this.wanderSearchNearby(id)?.success),
      });
    this.markDirty("players", "npcs", "items", "buildings", "world");
    if (previousPhase === "rebirth" && world.phase === "exploration") {
      this.markDirty("grid");
    }
  }

  /**
   * Cleans up the game state.
   */
  private touchActive(playerId: string): void {
    const p = this.playerService.getPlayer(playerId);
    if (p) p.lastActive = Date.now();
  }

  public wanderSearchNearby(id: string): ItemResult {
    if (!this.battle.canAct(this.getGameState(), id)) return { success: false, message: "Wait for the next round" };
    const world = this.getGameState();
    const res = this.lootService.searchNearby(id, world);
    if (res.success) this.markDirty("players", "buildings");
    return res;
  }

  public cleanup(): void {
    const now = Date.now();
    const world = this.getGameState();
    const disconnectedPlayers = this.playerService.getPlayers().filter(p => !p.connected && (now - p.lastActive > 15000));
    for (const player of disconnectedPlayers) {
      this.removePlayer(player.id);
      this.wander.stop(player.id);
    }
    const maxPlayers = GAME_CONFIG.maxPlayers;
    const isChatOrPlayalong = (p: { id: string }) => p.id.startsWith("chat:") || p.id.startsWith("playalong:");
    const staleParticipants = this.playerService.getPlayers().filter(
      p => isChatOrPlayalong(p) && (now - p.lastActive > 20 * 60 * 1000)
    );
    for (const player of staleParticipants) {
      this.removePlayer(player.id);
      this.wander.stop(player.id);
    }
    if (world.players.length >= maxPlayers - 2) {
      const candidates = this.playerService.getPlayers()
        .filter(p => isChatOrPlayalong(p) && (now - p.lastActive > 5 * 60 * 1000))
        .sort((a, b) => a.lastActive - b.lastActive);
      while (this.playerService.getPlayers().length >= maxPlayers - 2 && candidates.length > 0) {
        const oldest = candidates.shift()!;
        this.removePlayer(oldest.id);
        this.wander.stop(oldest.id);
      }
    }
  }

  /**
   * Adds a player to the game room and to the underlying game state.
   */
  public addPlayer(playerData: PlayerData): Player {
    const world = this.getGameState();
    const wasEmpty = world.players.length === 0;
    const player = this.playerService.addPlayer(playerData);
    this.players.set(player.id, player);
    const added = this.getPlayers().find(p => p.id === player.id);
    if (added === playerData) {
      if (wasEmpty && world.phase === 'exploration') {
        world.lastResetTime = Date.now();
        world.worldAge = 0;
      }
      this.battle.joined(world, added);
    }
    this.movementService.updateOccupiedPositions(this.getGameState());
    return player;
  }

  /**
   * Removes a player from the game room and the underlying game state.
   */
  public removePlayer(playerId: string): PlayerData | null {
    const player = this.players.get(playerId);
    if (player) {
      player.disconnect();
      this.players.delete(playerId);
    }
    this.wander.stop(playerId);
    this.lootService.cancelSearch(playerId,this.getGameState());
    const removed = this.playerService.removePlayer(playerId);
    this.battle.refresh(this.getGameState());
    this.movementService.updateOccupiedPositions(this.getGameState());
    return removed;
  }

  public getPlayers(): PlayerData[] {
    return this.playerService.getPlayers();
  }

  public getPlayerProfile(playerId: string): PlayerProfile | null {
    return this.playerService.getPlayerProfile(playerId);
  }

  /**
   * Returns the current state of the game world from the state manager.
   */
  public getGameState(): GameWorld {
    return this.gameStateManager.getGameWorld();
  }

  public movePlayer(playerId: string, newPosition: { x: number; y: number }): any {
    this.touchActive(playerId);
        if (!this.battle.canAct(this.getGameState(), playerId)) return { success: false, message: 'Wait for the next round' };
    this.wander.stop(playerId);
    const mover = this.playerService.getPlayer(playerId); if (mover) mover.lastActive = Date.now();
    const result=this.movementService.movePlayer(playerId, newPosition, this.gameStateManager.getGameWorld());
    if(result.success){
      this.lootService.cancelSearch(playerId,this.getGameState(),'Search interrupted by movement');
      this.markDirty('players');
    }
    return result;
  }

  public attackEnemy(playerId: string, targetPosition: { x: number; y: number }): any {
    const player = this.playerService.getPlayer(playerId);
    if (!player || !this.battle.canAct(this.getGameState(), playerId)) {
      return { success: false, message: 'Player not found.' };
    }
    this.lootService.cancelSearch(playerId,this.getGameState(),'Search interrupted by attack');
    const opponent = this.getPlayers().find(p => p.id !== playerId && p.isAlive &&
      p.position.x === targetPosition.x && p.position.y === targetPosition.y);
    if (opponent) {
      const result = this.battle.attack(this.getGameState(), player, opponent, Date.now());
      this.recordCombat(player.displayName, opponent.displayName, opponent.isAlive, result);
      this.movementService.updateOccupiedPositions(this.getGameState());
      return result;
    }
    const enemy = this.combatService.getEnemyAtPosition(this.gameStateManager.getGameWorld().npcs, targetPosition);
    if (!enemy) {
      return { success: false, message: 'No enemy found at target position.' };
    }
    const result = this.combatService.processAttack(player, enemy, player.position, targetPosition);
    this.recordCombat(player.displayName, enemy.name, enemy.isAlive, result);
    if (result.lootDropped?.length) this.getGameState().items.push(...result.lootDropped.map(item => ({
      ...item, isHidden:false, canBeLooted:true, revealProgress:1
    })));
    if (!enemy.isAlive) this.movementService.updateOccupiedPositions(this.getGameState());
    this.markDirty('players', 'npcs', 'world');
    return result;
  }

  private recordCombat(actor: string, target: string, stillAlive: boolean,
    result: { success: boolean; damage?: number }): void {
    if (!result.success) return;
    if (!stillAlive) this.streamFeed.record({ kind: 'eliminated', actor, target });
    else if (result.damage) this.streamFeed.record({ kind: 'hit', actor, target, damage: result.damage });
  }

  public drainStreamEvents() {
    return this.streamFeed.drain();
  }

  public getThemeVoteSummary(): { votes: Partial<Record<RegionThemeId, number>>; leader: RegionThemeId | null; total: number } {
    const counts = new Map<RegionThemeId, number>();
    let leader: RegionThemeId | null = null;
    let best = 0;
    for (const theme of this.themeVotes.values()) {
      const next = (counts.get(theme) ?? 0) + 1;
      counts.set(theme, next);
      if (next > best) { best = next; leader = theme; }
    }
    const votes: Partial<Record<RegionThemeId, number>> = {};
    for (const [theme, count] of counts) votes[theme] = count;
    return { votes, leader, total: this.themeVotes.size };
  }

  public voteRegionTheme(voterId: string, theme: RegionThemeId): {
    success: boolean;
    message: string;
    leader: RegionThemeId | null;
    votes: number;
  } {
    const world = this.getGameState();
    if (this.pacing.paused) {
      return { success: false, message: 'Match is paused', ...this.themeVoteLeaderCount() };
    }
    if (world.phase === 'rebirth') {
      return { success: false, message: 'Rebirth is already underway', ...this.themeVoteLeaderCount() };
    }
    if (!REGION_THEME_IDS.includes(theme)) {
      return { success: false, message: 'Unknown region theme', ...this.themeVoteLeaderCount() };
    }
    if (!this.themeVotes.has(voterId) && this.themeVotes.size >= MAX_THEME_VOTERS) {
      return { success: false, message: 'Vote limit reached', ...this.themeVoteLeaderCount() };
    }
    this.themeVotes.set(voterId, theme);
    const summary = this.getThemeVoteSummary();
    this.cataclysmService.setNextTheme(summary.leader ?? undefined);
    const count = summary.votes[theme] ?? 0;
    return {
      success: true,
      message: `Voted ${theme} (${count} vote${count === 1 ? '' : 's'})`,
      leader: summary.leader,
      votes: count,
    };
  }

  private themeVoteLeaderCount(): { leader: RegionThemeId | null; votes: number } {
    const summary = this.getThemeVoteSummary();
    return { leader: summary.leader, votes: summary.leader ? (summary.votes[summary.leader] ?? 0) : 0 };
  }

  public applyCommunityCelebration(
    kind: CommunityEventKind,
    actor: string,
    options?: { amount?: number; now?: number }
  ): { success: boolean; message: string; inspiredCount: number; droppedSupply: boolean } {
    const world = this.getGameState();
    if (this.pacing.paused) {
      return { success: false, message: 'Match is paused', inspiredCount: 0, droppedSupply: false };
    }
    if (world.phase === 'rebirth') {
      return { success: false, message: 'Rebirth is underway', inspiredCount: 0, droppedSupply: false };
    }
    const now = options?.now ?? Date.now();
    if (now - this.lastCelebrationAt < COMMUNITY_COOLDOWN_MS) {
      return { success: false, message: 'Celebration cooldown active', inspiredCount: 0, droppedSupply: false };
    }
    const living = world.players.filter(p => p.isAlive);
    if (!living.length) {
      return { success: false, message: 'No active players', inspiredCount: 0, droppedSupply: false };
    }
    this.lastCelebrationAt = now;
    const rawAmount = options?.amount;
    const amount = typeof rawAmount === 'number' && Number.isSafeInteger(rawAmount) && rawAmount > 0
      ? Math.min(rawAmount, 1_000_000)
      : undefined;
    const durationMs = kind === 'raid' || kind === 'gift-subscription' ? 20_000 : 12_000;
    for (const player of living) {
      this.buffs.apply(player, Buff.Inspired, now, { durationMs });
    }
    const shouldDrop = kind === 'raid' || kind === 'gift-subscription' || kind === 'donation' ||
      (kind === 'cheer' && (amount ?? 0) >= 100);
    const dropped = shouldDrop ? Boolean(this.cataclysmService.dropCommunitySupply(world)) : false;
    const summary = kind === 'raid'
      ? (amount ? `sent a raid of ${amount}` : 'sent a raid')
      : kind === 'gift-subscription'
        ? (amount && amount > 1 ? `gifted ${amount} subs` : 'gifted a sub')
        : kind === 'subscription'
          ? 'subscribed'
          : kind === 'cheer'
            ? (amount ? `cheered ${amount} bits` : 'cheered')
            : (amount ? `sent a gift (${amount})` : 'sent a gift');
    this.streamFeed.record({ kind: 'community', actor, summary });
    this.markDirty('players', ...(dropped ? (['items'] as const) : []));
    return {
      success: true,
      message: `${actor} ${summary}`,
      inspiredCount: living.length,
      droppedSupply: dropped,
    };
  }

  public attackNearby(playerId: string) {
    const world = this.getGameState();
    const player = this.getPlayers().find(p => p.id === playerId);
    if (!player || !this.battle.canAct(world, playerId)) return { success: false, message: 'Wait for the next round' };
    const adjacent = (p: {x: number; y: number}) =>
      Math.max(Math.abs(p.x - player.position.x), Math.abs(p.y - player.position.y)) === 1;
    const opponent = world.round?.status === 'active' ? world.players.find(p => p.id !== playerId && p.isAlive && adjacent(p.position)) : undefined;
    const target = opponent ?? world.npcs.find(p => p.isAlive && adjacent(p.position));
    return target ? this.attackEnemy(playerId, target.position) : { success: false, message: 'No nearby target' };
  }

  public useClassAbility(playerId: string, abilityId: ClassAbilityId, target?: AbilityTarget): AbilityResult {
    if (this.pacing.paused) return { success: false, message: 'Match is paused' };
    const world = this.getGameState();
    const actor = world.players.find(player => player.id === playerId);
    if (!actor || !this.battle.canAct(world, playerId)) {
      return { success: false, message: 'Wait for the next round' };
    }
    this.lootService.cancelSearch(playerId, world, 'Search interrupted by ability');
    const result = this.abilities.use(world, actor, abilityId, target, Date.now());
    if (result.success) {
      if (result.lootDropped?.length) {
        world.items.push(...result.lootDropped.map(item => ({
          ...item, isHidden: false, canBeLooted: true, revealProgress: 1,
        })));
      }
      for (const hit of result.hits ?? []) {
        this.recordCombat(actor.displayName, hit.target, hit.stillAlive, { success: true, damage: hit.damage });
      }
      this.movementService.updateOccupiedPositions(world);
      this.markDirty('players', 'npcs', 'items', 'world');
    }
    return result;
  }

  public isWandering(id:string){return this.wander.active(id);}

  public toggleWander(id:string, stopOnly=false):ItemResult{
    if(this.wander.active(id)||stopOnly){this.wander.stop(id);return {success:true,message:'Wandering stopped'};}
    if(!this.battle.canAct(this.getGameState(),id))return {success:false,message:'Wait for the next round'};
    this.lootService.cancelSearch(id,this.getGameState(),'Search interrupted by wandering');
    this.wander.start(id);return {success:true,message:'Wandering enabled'};
  }

  public searchNearby(id:string, buildingId?:string):ItemResult{
    this.touchActive(id);
        if(!this.battle.canAct(this.getGameState(),id))return {success:false,message:'Wait for the next round'};
    const world=this.getGameState();
    const result=buildingId===undefined
      ? this.lootService.searchNearby(id,world)
      : this.lootService.startLooting(id,buildingId,world);
    if(result.success)this.wander.stop(id);
    return result;
  }
  public stopSearch(id:string):ItemResult{return this.lootService.cancelSearch(id,this.getGameState(),'Search stopped');}

  public lootNearby(id:string):ItemResult{return this.pickupNearby(id);}

  private pickupNearby(id:string){
    const world=this.getGameState(), p=this.playerService.getPlayer(id);
    if(!p||!this.battle.canAct(world,id))return {success:false,message:'Wait for the next round'};
    const distance=(i:Item)=>i.position?Math.max(Math.abs(i.position.x-p.position.x),Math.abs(i.position.y-p.position.y)):Infinity;
    const item=world.items.filter(i=>!i.isHidden&&i.canBeLooted&&i.revealProgress>=1&&distance(i)<=GAME_CONFIG.lootInteractionRadius)
      .sort((a,b)=>distance(a)-distance(b)||a.id.localeCompare(b.id))[0];
    return item?this.lootItem(id,item.id):{success:false,message:'No revealed loot nearby'};
  }

  public equipBest(id:string):ItemResult{
    const p=this.playerService.getPlayer(id); if (p) p.lastActive = Date.now();
    if(!p||!this.battle.canAct(this.getGameState(),id))return {success:false,message:'Wait for the next round'};
    const upgrades:string[]=[];
    for(const [slot,type,stat] of [['weapon',ItemType.WEAPON,'attack'],['armor',ItemType.ARMOR,'defense']] as const){
      const bonus=(i?:Item)=>clampEquipmentBonus(i?.stats?.[stat]);
      const old=p.equipment[slot];
      const best=p.inventory.filter(i=>i.type===type).sort((a,b)=>bonus(b)-bonus(a))[0];
      if(!best||bonus(best)<=bonus(old))continue;
      p.inventory=p.inventory.filter(i=>i.id!==best.id);
      if(old)p.inventory.push(old);
      p.equipment[slot]=best;upgrades.push(best.name);
    }
    if (upgrades.length > 0) {
      syncEffectiveStats(p, Date.now());
      this.markDirty('players');
    }
    return {success:upgrades.length>0,message:upgrades.length?'Equipped '+upgrades.join(', '):'No equipment upgrades'};
  }

  public healNearby(id:string):ItemResult{
    const p=this.playerService.getPlayer(id); if (p) p.lastActive = Date.now();
    if(!p||!this.battle.canAct(this.getGameState(),id))return {success:false,message:'Wait for the next round'};
    if(p.stats.hp>=p.stats.maxHp)return {success:false,message:'Health is full'};
    const potion=p.inventory.filter(i=>i.type===ItemType.CONSUMABLE&&Number(i.stats?.hp)>0)
      .sort((a,b)=>Number(a.stats?.hp)-Number(b.stats?.hp))[0];
    return potion?this.useItem(id,potion.id):{success:false,message:'No healing item in inventory'};
  }

  public pickupItem(playerId: string, itemId: string): any {
    if (!this.battle.canAct(this.getGameState(), playerId)) return { success: false, message: 'Wait for the next round' };
    const gameWorld = this.gameStateManager.getGameWorld();
    return this.awardPickup(playerId, itemId, gameWorld);
  }

  public useItem(playerId: string, itemId: string): any {
    if (!this.battle.canAct(this.getGameState(), playerId)) return { success: false, message: 'Wait for the next round' };
    const gameWorld = this.gameStateManager.getGameWorld();
    const res = this.lootService.useItem(playerId, itemId, gameWorld.players);
    if (res.success) this.markDirty('players', 'items');
    return res;
  }

  public lootItem(playerId: string, itemId: string): any {
    if (!this.battle.canAct(this.getGameState(), playerId)) return { success: false, message: 'Wait for the next round' };
    const gameWorld = this.gameStateManager.getGameWorld();
    return this.awardPickup(playerId, itemId, gameWorld);
  }

  private awardPickup(playerId: string, itemId: string, world: GameWorld): ItemResult {
    const item = world.items.find(candidate => candidate.id === itemId);
    const result = this.lootService.pickupItem(playerId, itemId, world.items, world.players);
    if (result.success && item && (item.rarity === ItemRarity.RARE ||
        item.rarity === ItemRarity.EPIC || item.rarity === ItemRarity.LEGENDARY)) {
      const player = this.playerService.getPlayer(playerId);
      if (player) this.streamFeed.record({ kind: 'loot', actor: player.displayName, item: item.name });
    }
    return result;
  }

  public inspectItem(playerId: string, itemId: string): any {
    const gameWorld = this.gameStateManager.getGameWorld();
    return this.lootService.inspectItem(playerId, itemId, gameWorld.items, gameWorld.players);
  }

  private markDirty(...keys: DirtyCollection[]): void {
    for (const key of keys) {
      this.dirtyFlags[key] = true;
    }
  }

  /**
   * Calculates the difference between the current and last game state using
   * dirty flags to skip JSON serialization of untouched collections.
   */
  public getGameStateDelta(): GameStateDelta[] {
    const world = this.gameStateManager.getGameWorld();
    const previous = this.lastDeltaSnapshot;
    const current = serializeDeltaSnapshot(world);
    const deltas: GameStateDelta[] = [];

    if (!previous) {
      this.lastDeltaSnapshot = current;
      this.dirtyFlags = createDirtyFlags(false);
      return deltas;
    }

    const dirty = this.dirtyFlags;
    const checkPlayers = dirty.players || previous.players !== current.players;
    const checkNpcs = dirty.npcs || previous.npcs !== current.npcs;
    const checkItems = dirty.items || previous.items !== current.items;
    const checkBuildings = dirty.buildings || previous.buildings !== current.buildings;
    const checkGrid = dirty.grid || previous.grid !== current.grid;
    const checkWorld = dirty.world || previous.world !== current.world;

    if (checkPlayers && previous.players !== current.players) {
      deltas.push({ type: "players", data: JSON.parse(current.players) });
    }
    if (checkNpcs && previous.npcs !== current.npcs) {
      deltas.push({ type: "npcs", data: JSON.parse(current.npcs) });
    }
    if (checkItems && previous.items !== current.items) {
      deltas.push({ type: "items", data: JSON.parse(current.items) });
    }
    if (checkBuildings && previous.buildings !== current.buildings) {
      deltas.push({ type: "buildings", data: JSON.parse(current.buildings) });
    }
    if (checkGrid && previous.grid !== current.grid) {
      deltas.push(gridDelta(previous, current));
    }
    if (checkWorld && previous.world !== current.world) {
      deltas.push({ type: "world", data: JSON.parse(current.world) });
    }

    this.lastDeltaSnapshot = current;
    this.dirtyFlags = createDirtyFlags(false);
    return deltas;
  }
}
