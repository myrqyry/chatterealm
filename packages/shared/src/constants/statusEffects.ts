import { Buff } from '../types/game';

export type StatusPolarity = 'positive' | 'negative';
export type StatusStackPolicy = 'refresh' | 'stack' | 'max';
export type StatusTickKind = 'hp_regen' | 'mana_regen' | 'hp_dot' | 'none';

export interface StatusEffectDescriptor {
  id: Buff;
  label: string;
  polarity: StatusPolarity;
  unit: string;
  defaultStrength: number;
  defaultDurationMs: number;
  stackPolicy: StatusStackPolicy;
  maxStacks: number;
  statMods: Partial<{ attack: number; defense: number; speed: number; maxHp: number }>;
  tickKind: StatusTickKind;
  color: string;
}

export const STATUS_EFFECT_REGISTRY: Record<Buff, StatusEffectDescriptor> = {
  [Buff.HealthRegen]: {
    id: Buff.HealthRegen,
    label: 'Health Regen',
    polarity: 'positive',
    unit: 'HP/s',
    defaultStrength: 2,
    defaultDurationMs: 30000,
    stackPolicy: 'refresh',
    maxStacks: 1,
    statMods: {},
    tickKind: 'hp_regen',
    color: '#2f855a',
  },
  [Buff.ManaRegen]: {
    id: Buff.ManaRegen,
    label: 'Mana Regen',
    polarity: 'positive',
    unit: 'mana/s',
    defaultStrength: 5,
    defaultDurationMs: 30000,
    stackPolicy: 'refresh',
    maxStacks: 1,
    statMods: {},
    tickKind: 'mana_regen',
    color: '#2b6cb0',
  },
  [Buff.DamageBoost]: {
    id: Buff.DamageBoost,
    label: 'Damage Boost',
    polarity: 'positive',
    unit: 'attack',
    defaultStrength: 4,
    defaultDurationMs: 30000,
    stackPolicy: 'refresh',
    maxStacks: 1,
    statMods: { attack: 1 },
    tickKind: 'none',
    color: '#c05621',
  },
  [Buff.SpeedBoost]: {
    id: Buff.SpeedBoost,
    label: 'Speed Boost',
    polarity: 'positive',
    unit: 'speed',
    defaultStrength: 2,
    defaultDurationMs: 30000,
    stackPolicy: 'refresh',
    maxStacks: 1,
    statMods: { speed: 1 },
    tickKind: 'none',
    color: '#0d9488',
  },
  [Buff.Shielded]: {
    id: Buff.Shielded,
    label: 'Shielded',
    polarity: 'positive',
    unit: 'shield',
    defaultStrength: 12,
    defaultDurationMs: 20000,
    stackPolicy: 'max',
    maxStacks: 1,
    statMods: {},
    tickKind: 'none',
    color: '#3b82f6',
  },
  [Buff.Inspired]: {
    id: Buff.Inspired,
    label: 'Inspired',
    polarity: 'positive',
    unit: 'attack',
    defaultStrength: 3,
    defaultDurationMs: 25000,
    stackPolicy: 'stack',
    maxStacks: 3,
    statMods: { attack: 1, speed: 0.5 },
    tickKind: 'none',
    color: '#d97706',
  },
  [Buff.Poison]: {
    id: Buff.Poison,
    label: 'Poison',
    polarity: 'negative',
    unit: 'HP/s',
    defaultStrength: 2,
    defaultDurationMs: 8000,
    stackPolicy: 'stack',
    maxStacks: 3,
    statMods: {},
    tickKind: 'hp_dot',
    color: '#65a30d',
  },
  [Buff.Burn]: {
    id: Buff.Burn,
    label: 'Burn',
    polarity: 'negative',
    unit: 'HP/s',
    defaultStrength: 3,
    defaultDurationMs: 6000,
    stackPolicy: 'refresh',
    maxStacks: 1,
    statMods: {},
    tickKind: 'hp_dot',
    color: '#dc2626',
  },
  [Buff.Chill]: {
    id: Buff.Chill,
    label: 'Chill',
    polarity: 'negative',
    unit: 'speed',
    defaultStrength: 2,
    defaultDurationMs: 10000,
    stackPolicy: 'max',
    maxStacks: 1,
    statMods: { speed: -1 },
    tickKind: 'none',
    color: '#0284c7',
  },
  [Buff.Irradiated]: {
    id: Buff.Irradiated,
    label: 'Irradiated',
    polarity: 'negative',
    unit: 'HP/s',
    defaultStrength: 2,
    defaultDurationMs: 12000,
    stackPolicy: 'stack',
    maxStacks: 2,
    statMods: { defense: -1 },
    tickKind: 'hp_dot',
    color: '#ca8a04',
  },
  [Buff.SporeSlow]: {
    id: Buff.SporeSlow,
    label: 'Spore Slow',
    polarity: 'negative',
    unit: 'speed',
    defaultStrength: 3,
    defaultDurationMs: 9000,
    stackPolicy: 'refresh',
    maxStacks: 1,
    statMods: { speed: -1 },
    tickKind: 'none',
    color: '#9333ea',
  },
};

export const STATUS_EFFECT_IDS = Object.keys(STATUS_EFFECT_REGISTRY) as Buff[];
export const MAX_ACTIVE_STATUS_EFFECTS = 16;
export const MAX_COMBINED_DOT_DPS = 6;
