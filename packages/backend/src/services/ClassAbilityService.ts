import {
  CLASS_ABILITIES,
  Buff,
  ClassAbilityId,
  type AbilityTarget,
  type GameWorld,
  type Item,
  type NPC,
  type Player,
  type Position,
} from '@chatterealm/shared';
import { getBuffStrength } from './BuffService';

export interface AbilityHit {
  target: string;
  damage: number;
  stillAlive: boolean;
}

export interface AbilityResult {
  success: boolean;
  message: string;
  abilityId?: ClassAbilityId;
  damage?: number;
  hits?: AbilityHit[];
  lootDropped?: Item[];
  readyAt?: number;
}

interface CombatOutcome {
  success: boolean;
  message: string;
  damage?: number;
  lootDropped?: Item[];
}

type Enemy =
  | { kind: 'player'; value: Player }
  | { kind: 'npc'; value: NPC };

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const adjacent = (from: Position, to: Position) =>
  Math.max(Math.abs(from.x - to.x), Math.abs(from.y - to.y)) === 1;
const withinArea = (from: Position, to: Position) =>
  Math.max(Math.abs(from.x - to.x), Math.abs(from.y - to.y)) <= 1;

export class ClassAbilityService {
  constructor(
    private attackNpc: (actor: Player, target: NPC, damage: number) => CombatOutcome,
    private attackPlayer: (world: GameWorld, actor: Player, target: Player, damage: number, now: number) => CombatOutcome,
  ) {}

  public update(world: GameWorld, now: number): boolean {
    let changed = false;
    for (const player of world.players) {
      const cooldowns = player.abilityCooldowns ?? [];
      const remaining = cooldowns.filter(cooldown => cooldown.readyAt > now);
      if (remaining.length !== cooldowns.length) {
        player.abilityCooldowns = remaining;
        changed = true;
      }
    }
    return changed;
  }

  public shiftClock(world: GameWorld, deltaMs: number): void {
    if (!Number.isFinite(deltaMs) || deltaMs <= 0) return;
    for (const player of world.players) {
      for (const cooldown of player.abilityCooldowns ?? []) cooldown.readyAt += deltaMs;
    }
  }

  public use(
    world: GameWorld,
    actor: Player,
    abilityId: ClassAbilityId,
    target: AbilityTarget | undefined,
    now: number,
  ): AbilityResult {
    const definition = CLASS_ABILITIES[actor.class];
    if (!definition || definition.id !== abilityId) {
      return { success: false, message: 'Ability does not match class', abilityId };
    }
    const readyAt = actor.abilityCooldowns?.find(cooldown => cooldown.id === abilityId)?.readyAt ?? 0;
    if (now < readyAt) {
      return { success: false, message: definition.name + ' cooldown', abilityId, readyAt };
    }

    const players = world.round?.status === 'active'
      ? world.players.filter(player => player.id !== actor.id && player.isAlive)
      : [];
    const npcs = world.npcs.filter(npc => npc.isAlive);
    const enemies: Enemy[] = [
      ...players.map(value => ({ kind: 'player' as const, value })),
      ...npcs.map(value => ({ kind: 'npc' as const, value })),
    ];
    let targets: Enemy[];
    if (definition.target === 'area') {
      targets = enemies.filter(enemy => withinArea(actor.position, enemy.value.position));
    } else {
      let selected: Enemy | undefined;
      if (target?.targetId !== undefined) {
        selected = enemies.find(enemy => enemy.value.id === target.targetId);
      } else if (target?.targetPosition !== undefined) {
        const position = target.targetPosition;
        selected = enemies.find(enemy =>
          enemy.value.position.x === position.x && enemy.value.position.y === position.y);
      } else {
        selected = enemies
          .filter(enemy => adjacent(actor.position, enemy.value.position))
          .sort((a, b) => {
            const distance = (enemy: Enemy) =>
              Math.max(Math.abs(actor.position.x - enemy.value.position.x),
                Math.abs(actor.position.y - enemy.value.position.y));
            return distance(a) - distance(b) || a.value.id.localeCompare(b.value.id);
          })[0];
      }
      if (!selected) return { success: false, message: 'No nearby target', abilityId };
      if (!adjacent(actor.position, selected.value.position)) {
        return { success: false, message: 'Target is not adjacent', abilityId };
      }
      targets = [selected];
    }
    if (!targets.length) return { success: false, message: 'No nearby targets', abilityId };

    const damageFor = (enemy: Enemy): number => {
      const buff = getBuffStrength(actor, Buff.DamageBoost, now);
      switch (abilityId) {
        case ClassAbilityId.PlushBash:
          return clamp(Math.round(10 + actor.stats.attack * 0.5 + actor.stats.defense * 0.5 -
            enemy.value.stats.defense * 0.25 + buff), 8, 28);
        case ClassAbilityId.DrumRoll:
          return clamp(Math.round(16 + actor.stats.attack * 0.75 + buff), 12, 32);
        case ClassAbilityId.SteamBurst:
          return clamp(Math.round(12 + actor.stats.attack * 0.6 -
            enemy.value.stats.defense * 0.5 + buff), 10, 26);
        default:
          return 1;
      }
    };

    const hits: AbilityHit[] = [];
    const lootDropped: Item[] = [];
    let totalDamage = 0;
    let lastOutcome: CombatOutcome | undefined;
    for (const enemy of targets) {
      const damage = damageFor(enemy);
      const outcome = enemy.kind === 'player'
        ? this.attackPlayer(world, actor, enemy.value, damage, now)
        : this.attackNpc(actor, enemy.value, damage);
      if (!outcome.success) {
        lastOutcome = outcome;
        continue;
      }
      const dealt = outcome.damage ?? damage;
      totalDamage += dealt;
      hits.push({
        target: enemy.kind === 'player' ? enemy.value.displayName : enemy.value.name,
        damage: dealt,
        stillAlive: enemy.value.isAlive,
      });
      if (outcome.lootDropped) lootDropped.push(...outcome.lootDropped);
      lastOutcome = outcome;
    }
    if (!hits.length) {
      return {
        success: false,
        message: lastOutcome?.message ?? definition.name + ' failed',
        abilityId,
      };
    }
    const cooldownReadyAt = now + definition.cooldownMs;
    actor.abilityCooldowns = [
      ...(actor.abilityCooldowns ?? []).filter(cooldown => cooldown.id !== abilityId),
      { id: abilityId, readyAt: cooldownReadyAt },
    ];
    return {
      success: true,
      message: definition.target === 'area'
        ? definition.name + ' hit ' + hits.length + ' target' + (hits.length === 1 ? '' : 's') + ' for ' + totalDamage + ' damage'
        : definition.name + ' hit ' + hits[0].target + ' for ' + totalDamage + ' damage',
      abilityId,
      damage: totalDamage,
      hits,
      lootDropped,
      readyAt: cooldownReadyAt,
    };
  }
}
