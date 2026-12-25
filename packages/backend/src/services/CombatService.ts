import { Player, NPC, Position, Stats, Item, COMBAT_CONSTANTS, Buff } from '@chatterealm/shared';
import { BuffService, absorbDamage, getBuffStrength } from './BuffService';
import { LootManager } from './LootManager';
import { computeEffectiveStats, setPlayerHp, syncEffectiveStats } from './playerStats';

export interface CombatResult {
  success: boolean;
  message: string;
  damage?: number;
  absorbed?: number;
  appliedEffect?: Buff;
  experienceGained?: number;
  levelUp?: boolean;
  lootDropped?: Item[];
}

export class CombatService {
  private lootManager: LootManager;

  constructor(lootManager: LootManager = new LootManager()) {
    this.lootManager = lootManager;
  }

  /**
   * Process an attack between a player and an enemy NPC
   */
  public processAttack(
    attacker: Player,
    defender: NPC,
    attackerPosition: Position,
    defenderPosition: Position,
    damageOverride?: number
  ): CombatResult {
    // Check if attacker and defender are adjacent
    if (!this.areAdjacent(attackerPosition, defenderPosition)) {
      return {
        success: false,
        message: 'Target is not adjacent. Move closer to attack.',
      };
    }

    // Check if defender is alive
    if (!defender.isAlive) {
      return {
        success: false,
        message: 'Target is already defeated.',
      };
    }

    // Calculate damage
    const damage = damageOverride ?? this.calculateDamage(attacker.stats, defender.stats, getBuffStrength(attacker, Buff.DamageBoost));
    
    // Apply damage
    defender.stats.hp = Math.max(0, defender.stats.hp - damage);
    
    // Check if defender is defeated
    const isDefeated = defender.stats.hp <= 0;
    if (isDefeated) {
      defender.isAlive = false;
      defender.intent = undefined;
    } else if (defender.behavior === 'defensive' || defender.behavior === 'aggressive') {
      defender.targetPlayerId = attacker.id;
      defender.aggroExpiresAt = Date.now() + 15000;
    }

    // Calculate experience gain
    const experienceGained = this.calculateExperienceGain(defender, isDefeated);
    attacker.experience += experienceGained;

    // Check for level up
    const levelUpResult = this.checkLevelUp(attacker);

    // Generate loot if enemy was defeated using shared LootManager.rollNpcLoot
    const lootDropped = isDefeated ? this.lootManager.rollNpcLoot(defender) : undefined;

    return {
      success: true,
      message: isDefeated 
        ? `Defeated ${defender.name} for ${experienceGained} experience!`
        : `Attacked ${defender.name} for ${damage} damage. ${defender.stats.hp}/${defender.stats.maxHp} HP remaining.`,
      damage,
      experienceGained,
      levelUp: levelUpResult.levelUp,
      lootDropped
    };
  }

  /**
   * Calculate damage dealt in combat
   */
  private calculateDamage(attackerStats: Stats, defenderStats: Stats, damageBonus = 0): number {
    const baseDamage = attackerStats.attack + damageBonus;
    const defense = defenderStats.defense;
    
    // Apply defense reduction
    let damage = Math.max(COMBAT_CONSTANTS.MIN_DAMAGE, baseDamage - defense);
    
    // Apply base damage multiplier
    damage *= COMBAT_CONSTANTS.BASE_DAMAGE_MULTIPLIER;
    
    // Random variance (±20%)
    const variance = 0.8 + Math.random() * 0.4;
    damage *= variance;
    
    // Check for critical hit
    if (Math.random() < COMBAT_CONSTANTS.CRITICAL_HIT_CHANCE) {
      damage *= COMBAT_CONSTANTS.CRITICAL_DAMAGE_MULTIPLIER;
    }
    
    // Cap damage
    damage = Math.min(damage, COMBAT_CONSTANTS.MAX_DAMAGE);
    
    return Math.floor(damage);
  }

  /**
   * Calculate experience gained from combat
   */
  private calculateExperienceGain(enemy: NPC, wasDefeated: boolean): number {
    const baseExp = enemy.stats.maxHp + enemy.stats.attack + enemy.stats.defense;
    const multiplier = wasDefeated ? 1.0 : 0.1; // Full XP for defeat, small amount for damage
    return Math.floor(baseExp * multiplier);
  }

  /**
   * Check if player should level up and apply level benefits
   */
  private checkLevelUp(player: Player): { levelUp: boolean; newLevel?: number } {
    const requiredExp = COMBAT_CONSTANTS.EXPERIENCE_PER_LEVEL * Math.pow(COMBAT_CONSTANTS.LEVEL_SCALING_FACTOR, player.level - 1);
    
    if (player.experience >= requiredExp) {
      const oldLevel = player.level;
      player.level++;
      player.experience -= requiredExp;
      
      // Apply level up benefits
      this.applyLevelUpBenefits(player);
      
      return { levelUp: true, newLevel: player.level };
    }
    
    return { levelUp: false };
  }

  /**
   * Apply stat increases when player levels up
   */
  private applyLevelUpBenefits(player: Player): void {
    const statIncrease = Math.floor(2 + player.level * 0.5);
    const base = player.baseStats ?? (player.baseStats = { ...player.stats });

    base.attack += statIncrease;
    base.defense += statIncrease;
    base.maxHp += statIncrease * 5;
    base.speed += Math.floor(statIncrease * 0.5);

    const nextHp = player.stats.hp + statIncrease * 5;
    syncEffectiveStats(player);
    setPlayerHp(player, nextHp);
  }

  /**
   * Process an NPC-to-player attack using Wave 1 derived stats, Wave 2 shield
   * absorption, unified HP sync, and optional on-hit status effects.
   */
  public processNpcAttack(
    npc: NPC,
    player: Player,
    now = Date.now(),
    buffService?: BuffService
  ): CombatResult {
    if (!npc.isAlive || !player.isAlive) {
      return { success: false, message: 'Invalid combatant state.' };
    }
    if (!this.areAdjacent(npc.position, player.position)) {
      return { success: false, message: 'Target is not adjacent.' };
    }

    const playerStats = computeEffectiveStats(player, now);
    const raw = 10 + npc.stats.attack * 0.7 - playerStats.defense * 0.35;
    const damage = Math.max(2, Math.min(28, Math.round(raw)));
    const unabsorbed = absorbDamage(player, damage, now);
    const absorbed = damage - unabsorbed;
    const nextHp = setPlayerHp(player, player.stats.hp - unabsorbed);
    if (nextHp <= 0) {
      player.isAlive = false;
    }

    let appliedEffect: Buff | undefined;
    if (unabsorbed > 0 && player.isAlive && npc.onHitEffect) {
      const service = buffService ?? new BuffService();
      service.apply(player, npc.onHitEffect, now);
      appliedEffect = npc.onHitEffect;
    }

    return {
      success: true,
      message: !player.isAlive
        ? `${npc.name} defeated ${player.displayName}!`
        : absorbed > 0
          ? `${npc.name} hit ${player.displayName} for ${unabsorbed} (${absorbed} absorbed).`
          : `${npc.name} hit ${player.displayName} for ${unabsorbed} damage.`,
      damage: unabsorbed,
      absorbed,
      appliedEffect,
    };
  }

  /**
   * Check if two positions are adjacent (including diagonals)
   */
  private areAdjacent(pos1: Position, pos2: Position): boolean {
    const dx = Math.abs(pos1.x - pos2.x);
    const dy = Math.abs(pos1.y - pos2.y);
    return dx <= 1 && dy <= 1 && (dx + dy > 0);
  }

  /**
   * Get the enemy NPC at a specific position
   */
  public getEnemyAtPosition(npcs: NPC[], position: Position): NPC | null {
    return npcs.find(npc => 
      npc.isAlive && 
      npc.position.x === position.x && 
      npc.position.y === position.y
    ) || null;
  }
}