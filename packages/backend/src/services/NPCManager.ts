import {
  BESTIARY_KEYS,
  BiomeType,
  CREATURE_BESTIARY,
  CREATURE_PREFIXES,
  WORLD_CONSTANTS,
  type CreatureArchetype,
  type NPC,
  type Player,
  type Position,
} from '@chatterealm/shared';

export interface NPCUpdateOptions {
  players?: Player[];
  now?: number;
  paused?: boolean;
  phase?: 'exploration' | 'cataclysm' | 'rebirth';
  onAttack?: (npc: NPC, target: Player, now: number) => void;
  maxBfsCells?: number;
}

const AGGRO_RADIUS = 3;
const DROP_CHASE_RADIUS = 5;
const DEFENSIVE_HOME_RADIUS = 2;
const PASSIVE_FLEE_RADIUS = 2;
const NEW_PLAYER_GRACE_MS = 10000;
const PLAYER_HIT_COOLDOWN_MS = 2000;
const DEFAULT_MAX_BFS_CELLS = 64;
const ELITE_CAP_RATIO = 0.2;

const CARDINAL_DIRS: readonly Position[] = [
  { x: 0, y: -1 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
  { x: 1, y: 0 },
];

const chebyshev = (a: Position, b: Position) =>
  Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

export class NPCManager {
  private occupiedPositions: Set<string>;
  private lastPlayerAttackAt = new Map<string, number>();

  constructor(occupiedPositions: Set<string>) {
    this.occupiedPositions = occupiedPositions;
  }

  private pickArchetypeForBiome(biome: BiomeType, rng: () => number = Math.random): CreatureArchetype {
    const matching = BESTIARY_KEYS
      .map(id => CREATURE_BESTIARY[id])
      .filter(arch => arch.preferredBiomes.includes(biome));
    const pool = matching.length > 0 ? matching : BESTIARY_KEYS.map(id => CREATURE_BESTIARY[id]);
    return pool[Math.floor(rng() * pool.length)];
  }

  private createNpcFromArchetype(
    id: string,
    position: Position,
    biome: BiomeType,
    allowElite: boolean,
    now: number,
    statScale = 1,
    homeBuildingId?: string
  ): NPC {
    const archetype = this.pickArchetypeForBiome(biome);
    const prefixPool = allowElite
      ? [CREATURE_PREFIXES.Wild, CREATURE_PREFIXES.Dark, CREATURE_PREFIXES.Ancient, CREATURE_PREFIXES.Cursed]
      : [CREATURE_PREFIXES.Wild, CREATURE_PREFIXES.Dark];
    const prefix = prefixPool[Math.floor(Math.random() * prefixPool.length)];
    const mult = prefix.statMultiplier * statScale;

    const maxHp = Math.max(1, Math.round(archetype.baseStats.maxHp * mult));
    const attack = Math.max(1, Math.round(archetype.baseStats.attack * mult));
    const defense = Math.max(0, Math.round(archetype.baseStats.defense * mult));
    const speed = Math.max(1, Math.round(archetype.baseStats.speed));

    return {
      id,
      name: `${prefix.id} ${archetype.name}`,
      type: archetype.id,
      archetypeId: archetype.id,
      prefix: prefix.id,
      tier: prefix.isElite ? 'elite' : 'normal',
      homeBuildingId,
      spawnPosition: { ...position },
      position: { ...position },
      stats: { hp: maxHp, maxHp, attack, defense, speed },
      behavior: archetype.behavior,
      lootTable: [],
      isAlive: true,
      lastMoveTime: now,
      onHitEffect: archetype.onHitEffect,
    };
  }

  /**
   * Generate NPCs for the initial world, filtered by tile BiomeType.
   * Caps elite spawns at 20% of the batch.
   */
  public generateNPCs(gridWidth: number, gridHeight: number, grid: any[]): NPC[] {
    const npcs: NPC[] = [];
    const npcCount = Math.floor(gridWidth * gridHeight * WORLD_CONSTANTS.NPC_SPAWN_CHANCE);
    const maxElites = Math.max(0, Math.floor(npcCount * ELITE_CAP_RATIO));
    let eliteCount = 0;
    const now = Date.now();

    for (let i = 0; i < npcCount; i++) {
      const position = this.findEmptySpawnPosition(gridWidth, gridHeight, grid);
      if (!position) continue;
      const biome: BiomeType = grid[position.y]?.[position.x]?.type ?? BiomeType.PLAIN;
      const npc = this.createNpcFromArchetype(
        `npc_${i}_${now}`,
        position,
        biome,
        eliteCount < maxElites,
        now,
        1
      );
      if (npc.tier === 'elite') eliteCount++;
      npcs.push(npc);
      this.occupiedPositions.add(`${position.x},${position.y}`);
    }

    return npcs;
  }

  /**
   * Generate NPCs in a specific zone (for cataclysm events), filtered by tile BiomeType.
   */
  public generateNPCsInZone(
    centerPosition: Position,
    innerRadius: number,
    outerRadius: number,
    gridWidth: number,
    gridHeight: number,
    grid: any[]
  ): NPC[] {
    const npcs: NPC[] = [];
    const npcCount = Math.floor(
      Math.PI * (outerRadius * outerRadius - innerRadius * innerRadius) *
      WORLD_CONSTANTS.NPC_SPAWN_CHANCE * 0.5
    );
    const maxElites = Math.max(0, Math.floor(npcCount * ELITE_CAP_RATIO));
    let eliteCount = 0;
    const now = Date.now();

    for (let i = 0; i < npcCount; i++) {
      let attempts = 0;
      let position: Position | null = null;

      while (attempts < 50 && !position) {
        const angle = Math.random() * Math.PI * 2;
        const distance = innerRadius + Math.random() * (outerRadius - innerRadius);
        const x = Math.round(centerPosition.x + Math.cos(angle) * distance);
        const y = Math.round(centerPosition.y + Math.sin(angle) * distance);

        if (x >= 0 && x < gridWidth && y >= 0 && y < gridHeight &&
            !this.occupiedPositions.has(`${x},${y}`) &&
            grid[y][x].type !== BiomeType.MOUNTAIN) {
          position = { x, y };
        }
        attempts++;
      }

      if (position) {
        const biome: BiomeType = grid[position.y]?.[position.x]?.type ?? BiomeType.PLAIN;
        const npc = this.createNpcFromArchetype(
          `npc_cataclysm_${i}_${now}`,
          position,
          biome,
          eliteCount < maxElites,
          now,
          1.15
        );
        if (npc.tier === 'elite') eliteCount++;
        npcs.push(npc);
        this.occupiedPositions.add(`${position.x},${position.y}`);
      }
    }

    return npcs;
  }

  /**
   * Update NPC AI, intent telegraphs, movement, and combat.
   * Freezes completely during pause and rebirth.
   */
  public updateNPCs(npcs: NPC[], grid: any[], options?: NPCUpdateOptions): void {
    if (options?.paused || options?.phase === 'rebirth') return;

    const now = options?.now ?? Date.now();
    const players = options?.players ?? [];
    const maxBfsCells = options?.maxBfsCells ?? DEFAULT_MAX_BFS_CELLS;

    const eligiblePlayers = players.filter(
      p => p.isAlive && (now - (p.spawnTime ?? 0) >= NEW_PLAYER_GRACE_MS)
    );

    for (const npc of npcs) {
      if (!npc.isAlive) continue;

      if (!npc.spawnPosition) {
        npc.spawnPosition = { ...npc.position };
      }

      // Resolve pending 1-tick attack telegraph
      if (npc.intent?.type === 'attack') {
        const target = eligiblePlayers.find(p => p.id === npc.intent!.targetId);
        npc.intent = undefined;
        if (target && chebyshev(npc.position, target.position) === 1) {
          const lastHit = this.lastPlayerAttackAt.get(target.id) ?? -Infinity;
          if (now - lastHit >= PLAYER_HIT_COOLDOWN_MS) {
            this.lastPlayerAttackAt.set(target.id, now);
            options?.onAttack?.(npc, target, now);
          }
          npc.lastMoveTime = now;
          continue;
        }
      }

      const cooldown = Math.max(1200, Math.round(4800 / Math.max(1, npc.stats.speed)));
      const nearestPlayer = eligiblePlayers.length > 0
        ? eligiblePlayers
            .map(p => ({ p, d: chebyshev(npc.position, p.position) }))
            .sort((a, b) => a.d - b.d)[0]
        : undefined;

      if (npc.behavior === 'aggressive') {
        const tracked = npc.targetPlayerId
          ? eligiblePlayers.find(p => p.id === npc.targetPlayerId)
          : undefined;
        let target = tracked && chebyshev(npc.position, tracked.position) <= DROP_CHASE_RADIUS
          ? tracked
          : undefined;

        if (!target && nearestPlayer && nearestPlayer.d <= AGGRO_RADIUS) {
          target = nearestPlayer.p;
        }

        if (target) {
          npc.targetPlayerId = target.id;
          const dist = chebyshev(npc.position, target.position);
          if (dist === 1) {
            npc.intent = {
              type: 'attack',
              targetId: target.id,
              targetPosition: { ...target.position },
              createdAt: now,
            };
            continue;
          }
          if (now - npc.lastMoveTime >= cooldown) {
            const step = this.nextStepBfs(npc.position, target.position, grid, maxBfsCells);
            if (step) this.moveNpcTo(npc, step, now);
          }
          continue;
        }
        npc.targetPlayerId = undefined;
      } else if (npc.behavior === 'defensive') {
        const home = npc.spawnPosition;
        const distFromHome = chebyshev(npc.position, home);
        const struckBy = npc.targetPlayerId && (npc.aggroExpiresAt ?? 0) > now
          ? eligiblePlayers.find(p => p.id === npc.targetPlayerId)
          : undefined;
        const adjacentThreat = nearestPlayer && nearestPlayer.d === 1 ? nearestPlayer.p : undefined;
        const target = struckBy ?? adjacentThreat;

        if (target && chebyshev(target.position, home) <= DROP_CHASE_RADIUS) {
          const dist = chebyshev(npc.position, target.position);
          if (dist === 1) {
            npc.intent = {
              type: 'attack',
              targetId: target.id,
              targetPosition: { ...target.position },
              createdAt: now,
            };
            continue;
          }
          if (now - npc.lastMoveTime >= cooldown) {
            const step = this.nextStepBfs(npc.position, target.position, grid, maxBfsCells);
            if (step) this.moveNpcTo(npc, step, now);
          }
          continue;
        }

        npc.targetPlayerId = undefined;
        if (distFromHome > DEFENSIVE_HOME_RADIUS && now - npc.lastMoveTime >= cooldown) {
          const step = this.nextStepBfs(npc.position, home, grid, maxBfsCells);
          if (step) this.moveNpcTo(npc, step, now);
          continue;
        }
        continue;
      } else if (npc.behavior === 'passive') {
        if (nearestPlayer && nearestPlayer.d <= PASSIVE_FLEE_RADIUS) {
          if (now - npc.lastMoveTime >= cooldown) {
            const fleeStep = this.findFleeStep(npc.position, nearestPlayer.p.position, grid);
            if (fleeStep) this.moveNpcTo(npc, fleeStep, now);
          }
          continue;
        }
      }

      // Wandering fallback for idle wandering/passive NPCs
      if (now - npc.lastMoveTime > 5000 && Math.random() < 0.3) {
        const direction = CARDINAL_DIRS[Math.floor(Math.random() * CARDINAL_DIRS.length)];
        const candidate = { x: npc.position.x + direction.x, y: npc.position.y + direction.y };
        if (this.canStep(npc.position, candidate, grid)) {
          this.moveNpcTo(npc, candidate, now);
        }
      }
    }
  }

  private moveNpcTo(npc: NPC, next: Position, now: number): boolean {
    const oldKey = `${npc.position.x},${npc.position.y}`;
    const nextKey = `${next.x},${next.y}`;
    if (this.occupiedPositions.has(nextKey)) return false;
    this.occupiedPositions.delete(oldKey);
    npc.position = { ...next };
    this.occupiedPositions.add(nextKey);
    npc.lastMoveTime = now;
    return true;
  }

  private findFleeStep(from: Position, threat: Position, grid: any[]): Position | null {
    const currentDist = chebyshev(from, threat);
    let best: Position | null = null;
    let bestDist = currentDist;
    for (const dir of CARDINAL_DIRS) {
      const candidate = { x: from.x + dir.x, y: from.y + dir.y };
      if (!this.canStep(from, candidate, grid)) continue;
      const dist = chebyshev(candidate, threat);
      if (dist > bestDist) {
        bestDist = dist;
        best = candidate;
      }
    }
    return best;
  }

  private nextStepBfs(from: Position, goal: Position, grid: any[], maxCells: number): Position | null {
    if (chebyshev(from, goal) <= 1) return null;
    const height = grid.length;
    const width = grid[0]?.length ?? 0;
    const startKey = `${from.x},${from.y}`;
    const visited = new Set<string>([startKey]);
    const queue: Array<{ pos: Position; firstStep: Position | null }> = [{ pos: from, firstStep: null }];

    while (queue.length > 0 && visited.size <= maxCells) {
      const current = queue.shift()!;
      for (const dir of CARDINAL_DIRS) {
        const next = { x: current.pos.x + dir.x, y: current.pos.y + dir.y };
        if (next.x < 0 || next.x >= width || next.y < 0 || next.y >= height) continue;
        const key = `${next.x},${next.y}`;
        if (visited.has(key)) continue;
        if (grid[next.y][next.x].type === BiomeType.MOUNTAIN) continue;

        const firstStep = current.firstStep ?? next;
        if (next.x === goal.x && next.y === goal.y) {
          return this.canStep(from, firstStep, grid) ? firstStep : null;
        }
        if (this.occupiedPositions.has(key) && !(next.x === goal.x && next.y === goal.y)) continue;

        visited.add(key);
        queue.push({ pos: next, firstStep });
      }
    }
    return null;
  }

  private canStep(from: Position, to: Position, grid: any[]): boolean {
    return this.isValidMove(from, to, grid) && !this.occupiedPositions.has(`${to.x},${to.y}`);
  }

  private isValidMove(from: Position, to: Position, grid: any[]): boolean {
    if (to.x < 0 || to.x >= grid[0]?.length || to.y < 0 || to.y >= grid.length) {
      return false;
    }
    const distance = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y));
    if (distance > 1) {
      return false;
    }
    return grid[to.y][to.x].type !== BiomeType.MOUNTAIN;
  }

  private findEmptySpawnPosition(gridWidth: number, gridHeight: number, grid: any[]): Position | null {
    let attempts = 0;
    const maxAttempts = 100;
    while (attempts < maxAttempts) {
      const x = Math.floor(Math.random() * gridWidth);
      const y = Math.floor(Math.random() * gridHeight);
      if (this.isValidSpawnPosition(x, y, grid)) {
        return { x, y };
      }
      attempts++;
    }
    return null;
  }

  private isValidSpawnPosition(x: number, y: number, grid: any[]): boolean {
    if (x < 0 || x >= grid[0]?.length || y < 0 || y >= grid.length) {
      return false;
    }
    if (this.occupiedPositions.has(`${x},${y}`)) {
      return false;
    }
    if (grid[y][x].type === BiomeType.MOUNTAIN) {
      return false;
    }
    let adjacentMountains = 0;
    const directions = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
    for (const [dx, dy] of directions) {
      const checkX = x + dx;
      const checkY = y + dy;
      if (checkX >= 0 && checkX < grid[0].length && checkY >= 0 && checkY < grid.length) {
        if (grid[checkY][checkX].type === BiomeType.MOUNTAIN) {
          adjacentMountains++;
        }
      }
    }
    return adjacentMountains <= 2;
  }

  public getNPCAtPosition(npcs: NPC[], position: Position): NPC | null {
    return npcs.find(npc =>
      npc.isAlive &&
      npc.position.x === position.x &&
      npc.position.y === position.y
    ) || null;
  }

  public cleanupDeadNPCs(npcs: NPC[]): void {
    npcs.forEach(npc => {
      if (!npc.isAlive) {
        this.occupiedPositions.delete(`${npc.position.x},${npc.position.y}`);
      }
    });
  }

  public addNPCPosition(position: Position): void {
    this.occupiedPositions.add(`${position.x},${position.y}`);
  }

  public removeNPCPosition(position: Position): void {
    this.occupiedPositions.delete(`${position.x},${position.y}`);
  }

  public updateOccupiedPositions(occupiedPositions: Set<string>): void {
    this.occupiedPositions = occupiedPositions;
  }
}
