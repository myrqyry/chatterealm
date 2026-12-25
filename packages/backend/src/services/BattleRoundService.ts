import { BiomeType, type GameWorld, type Player, type RoundResult } from '@chatterealm/shared';
import { computeEffectiveStats, setPlayerHp } from './playerStats';

const STORM_HP_PER_SECOND = 5;
const ATTACK_COOLDOWN_MS = 1500;
const damage = (player: Player, amount: number) => {
  const hp = setPlayerHp(player, player.stats.hp - amount);
  player.isAlive = hp > 0;
};

/** The room owns this clock, roster and outcome; renderers only read snapshots. */
export class BattleRoundService {
  private roster = new Set<string>();
  private attackTimes = new Map<string, number>();
  private fractionalDamage = new Map<string, number>();
  private lastTick = 0;

  public open(world: GameWorld, previousResult: RoundResult | null = null): void {
    this.roster.clear();
    this.attackTimes.clear();
    this.fractionalDamage.clear();
    world.round = {
      number: (world.round?.number ?? 0) + 1, status: 'open',
      entrantCount: world.players.length, aliveCount: world.players.filter(p => p.isAlive).length,
      winner: null, previousResult
    };
  }

  public joined(world: GameWorld, player: Player): void {
    if (world.round?.status !== 'open') {
      damage(player, player.stats.hp);
      return;
    }
    this.refresh(world);
  }

  public refresh(world: GameWorld): void {
    const round = world.round;
    if (!round || round.status === 'resolved') return;
    if (round.status === 'open') round.entrantCount = world.players.length;
    round.aliveCount = this.alive(world).length;
  }

  private alive(world: GameWorld): Player[] {
    return world.players.filter(p => p.isAlive &&
      (world.round?.status === 'open' || this.roster.has(p.id)));
  }

  public start(world: GameWorld, now: number): void {
    if (world.round?.status !== 'open') return;
    this.roster = new Set(world.players.filter(p => p.isAlive).map(p => p.id));
    world.round.status = 'active';
    world.round.entrantCount = this.roster.size;
    world.round.aliveCount = this.roster.size;
    this.lastTick = now;
  }

  public shiftClock(deltaMs: number): void {
    if (!Number.isFinite(deltaMs) || deltaMs <= 0) return;
    if (this.lastTick > 0) this.lastTick += deltaMs;
  }

  public canAct(world: GameWorld, playerId: string): boolean {
    return world.phase !== 'rebirth' && world.round?.status !== 'resolved' &&
      world.players.some(p => p.id === playerId && p.isAlive);
  }

  public advance(world: GameWorld, now: number, previousRadius: number, ended: boolean): void {
    const round = world.round;
    if (round?.status !== 'active') return;
    // Integrate the portion of the elapsed interval spent outside the linear
    // shrinking radius. A delayed tick must not grant free storm immunity.
    const tickEnd = Math.min(now, world.cataclysmCircle.nextShrinkTime || now);
    const elapsed = Math.max(0, tickEnd - this.lastTick);
    const radius = world.cataclysmCircle.radius;
    for (const player of this.alive(world)) {
      const distance = Math.hypot(player.position.x - world.cataclysmCircle.center.x,
        player.position.y - world.cataclysmCircle.center.y);
      if (distance <= radius) continue;
      const exposure = distance >= previousRadius || previousRadius === radius ? 1 :
        Math.max(0, Math.min(1, (distance - radius) / (previousRadius - radius)));
      const total = (this.fractionalDamage.get(player.id) ?? 0) +
        elapsed * exposure * STORM_HP_PER_SECOND / 1000;
      const whole = Math.floor(total);
      this.fractionalDamage.set(player.id, total - whole);
      if (whole > 0) damage(player, whole);
    }
    this.lastTick = Math.max(this.lastTick, tickEnd);
    this.resolveIfNeeded(world, ended);
  }

  private resolveIfNeeded(world: GameWorld, ended = false): void {
    const round = world.round;
    if (round?.status !== 'active') return;
    const survivors = this.alive(world);
    round.aliveCount = survivors.length;
    if (!ended && !(survivors.length === 0 || round.entrantCount > 1 && survivors.length === 1)) return;
    const winner = survivors.length === 1 ? survivors[0] : null;
    round.status = 'resolved';
    round.winner = winner ? { id: winner.id, displayName: winner.displayName } : null;
    round.previousResult = {
      number: round.number, winner: round.winner,
      reason: !winner ? 'draw' : round.entrantCount > 1 ? 'last-survivor' : 'survived'
    };
  }

  public attack(world: GameWorld, attacker: Player, defender: Player, now: number) {
    if (world.round?.status !== 'active' || !this.canAct(world, attacker.id) ||
        !this.canAct(world, defender.id) || attacker.id === defender.id ||
        Math.max(Math.abs(attacker.position.x - defender.position.x),
          Math.abs(attacker.position.y - defender.position.y)) !== 1) {
      return { success: false, message: 'No nearby eligible opponent' };
    }
    const last = this.attackTimes.get(attacker.id);
    if (last !== undefined && now - last < ATTACK_COOLDOWN_MS) {
      return { success: false, message: 'Attack cooldown' };
    }
    this.attackTimes.set(attacker.id, now);
    const attackerStats = computeEffectiveStats(attacker, now);
    const defenderStats = computeEffectiveStats(defender, now);
    const raw = 14 + attackerStats.attack * 0.65 - defenderStats.defense * 0.35;
    const amount = Math.max(6, Math.min(40, Math.round(raw)));
    damage(defender, amount);
    this.resolveIfNeeded(world);
    return { success: true, message: 'Hit ' + defender.displayName + ' for ' + amount + (defender.isAlive ? '' : ' — eliminated'), damage: amount };
  }

  public abilityAttack(world: GameWorld, attacker: Player, defender: Player, amount: number) {
    if (world.round?.status !== 'active' || !this.canAct(world, attacker.id) ||
        !this.canAct(world, defender.id) || attacker.id === defender.id ||
        Math.max(Math.abs(attacker.position.x - defender.position.x),
          Math.abs(attacker.position.y - defender.position.y)) !== 1) {
      return { success: false, message: 'No nearby eligible opponent' };
    }
    const dealt = Math.max(1, Math.round(amount));
    damage(defender, dealt);
    this.resolveIfNeeded(world);
    return { success: true, message: 'Hit ' + defender.displayName + ' for ' + dealt + (defender.isAlive ? '' : ' — eliminated'), damage: dealt };
  }

  public reopen(world: GameWorld): void {
    const previousResult = world.round?.previousResult ?? null;
    const occupied = new Set(world.npcs.filter(n => n.isAlive).map(n => n.position.x + ',' + n.position.y));
    for (const building of world.buildings) {
      for (let y = building.position.y; y < building.position.y + building.size.height; y++) {
        for (let x = building.position.x; x < building.position.x + building.size.width; x++) occupied.add(x + ',' + y);
      }
    }
    // A survivor may have walked onto a defeated player's tile. Assign
    // unique legal positions before bringing everyone back.
    for (const player of [...world.players].sort((a,b) => Number(b.isAlive) - Number(a.isAlive))) {
      const old = player.position;
      const spot = world.grid.flat().filter(t => t.type !== BiomeType.MOUNTAIN &&
        !occupied.has(t.position.x + ',' + t.position.y))
        .sort((a,b) => Math.hypot(a.position.x-old.x,a.position.y-old.y) -
          Math.hypot(b.position.x-old.x,b.position.y-old.y))[0]?.position;
      if (!spot) { damage(player, player.stats.hp); continue; }
      player.position = {...spot};
      occupied.add(spot.x + ',' + spot.y);
      setPlayerHp(player, player.stats.maxHp);
      player.isAlive = true;
    }
    this.open(world, previousResult);
  }
}
