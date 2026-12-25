import { createSeededRandom, type AnimationSettings } from '@chatterealm/shared';
import type { Options } from 'roughjs/bin/core';
import { inkSeed } from './cataclysmInk';

export type RoughSettingsInput = Partial<Pick<
  AnimationSettings,
  | 'roughness'
  | 'bowing'
  | 'fillWeight'
  | 'hachureAngle'
  | 'hachureGap'
  | 'fillStyle'
  | 'seed'
  | 'strokeWidth'
  | 'simplification'
  | 'dashOffset'
  | 'dashGap'
  | 'zigzagOffset'
  | 'curveFitting'
  | 'curveTightness'
  | 'curveStepCount'
  | 'fillShapeRoughnessGain'
  | 'disableMultiStroke'
  | 'disableMultiStrokeFill'
  | 'preserveVertices'
>>;

export const DEFAULT_ANIMATION_ROUGH_SETTINGS = {
  roughness: 0.8,
  bowing: 0.5,
  fillWeight: 1.5,
  hachureAngle: 45,
  hachureGap: 3,
  fillStyle: 'solid',
  seed: 1,
  strokeWidth: 4.0,
  simplification: 0.8,
  dashOffset: 0,
  dashGap: 0,
  zigzagOffset: 0,
  curveFitting: 0.95,
  curveTightness: 0,
  curveStepCount: 9,
  fillShapeRoughnessGain: 0.4,
  disableMultiStroke: false,
  disableMultiStrokeFill: false,
  preserveVertices: false,
} as const;

type RoughOptionKey =
  | 'roughness'
  | 'bowing'
  | 'fillWeight'
  | 'hachureAngle'
  | 'hachureGap'
  | 'fillStyle'
  | 'strokeWidth'
  | 'simplification'
  | 'dashOffset'
  | 'dashGap'
  | 'zigzagOffset'
  | 'curveFitting'
  | 'curveTightness'
  | 'curveStepCount'
  | 'fillShapeRoughnessGain'
  | 'disableMultiStroke'
  | 'disableMultiStrokeFill'
  | 'preserveVertices';

const ROUGH_OPTION_KEYS: readonly RoughOptionKey[] = [
  'roughness',
  'bowing',
  'fillWeight',
  'hachureAngle',
  'hachureGap',
  'fillStyle',
  'strokeWidth',
  'simplification',
  'dashOffset',
  'dashGap',
  'zigzagOffset',
  'curveFitting',
  'curveTightness',
  'curveStepCount',
  'fillShapeRoughnessGain',
  'disableMultiStroke',
  'disableMultiStrokeFill',
  'preserveVertices',
];

export function roughOverridesFromSettings(settings?: RoughSettingsInput): Partial<Options> {
  if (!settings) return {};
  const overrides: Record<string, unknown> = {};
  for (const key of ROUGH_OPTION_KEYS) {
    const value = settings[key];
    if (value !== undefined && value !== DEFAULT_ANIMATION_ROUGH_SETTINGS[key]) {
      overrides[key] = value;
    }
  }
  return overrides as Partial<Options>;
}

export function stableRoughSeed(identity: string, seed?: number): number {
  const settingsSeed = seed && seed > 0 ? seed : DEFAULT_ANIMATION_ROUGH_SETTINGS.seed;
  return inkSeed(`${identity}:${settingsSeed}`);
}

export function withRoughSettings(
  settings: RoughSettingsInput | undefined,
  identity: string,
  base: Options = {}
): Options {
  const { seed: baseSeed, ...rest } = base;
  return {
    ...rest,
    ...roughOverridesFromSettings(settings),
    seed: baseSeed && baseSeed > 0 ? baseSeed : stableRoughSeed(identity, settings?.seed),
  };
}

export function makeRoughOptions(
  settings?: RoughSettingsInput,
  seedOverride?: number
): (identity: string, base?: Options) => Options {
  const seed = settings?.seed && settings.seed > 0 ? settings.seed : seedOverride;
  const effectiveSettings = { ...settings, seed };
  return (identity, base) => withRoughSettings(effectiveSettings, identity, base);
}

export function seededRandom(key: string): () => number {
  return createSeededRandom(inkSeed(key));
}

export function optionsEqual(a: Options, b: Options): boolean {
  const aKeys = Object.keys(a) as (keyof Options)[];
  const bKeys = Object.keys(b) as (keyof Options)[];
  if (aKeys.length !== bKeys.length) return false;
  return aKeys.every(key => a[key] === b[key]) && bKeys.every(key => a[key] === b[key]);
}

export function roughSettingsKey(settings?: RoughSettingsInput): string {
  return JSON.stringify({
    overrides: roughOverridesFromSettings(settings),
    seed: settings?.seed && settings.seed > 0 ? settings.seed : DEFAULT_ANIMATION_ROUGH_SETTINGS.seed,
  });
}
