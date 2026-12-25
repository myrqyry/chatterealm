import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ANIMATION_ROUGH_SETTINGS,
  optionsEqual,
  roughOverridesFromSettings,
  seededRandom,
  stableRoughSeed,
  withRoughSettings,
} from '../roughSettings';

describe('rough settings helpers', () => {
  it('treats the stored defaults as no override', () => {
    expect(roughOverridesFromSettings(DEFAULT_ANIMATION_ROUGH_SETTINGS)).toEqual({});
  });

  it('applies only changed drawing settings over base options', () => {
    const options = withRoughSettings(
      { ...DEFAULT_ANIMATION_ROUGH_SETTINGS, roughness: 2.5, fillStyle: 'hachure', seed: 7 },
      'test-shape',
      { roughness: 1, fillStyle: 'solid', stroke: '#000' }
    );
    expect(options.roughness).toBe(2.5);
    expect(options.fillStyle).toBe('hachure');
    expect(options.stroke).toBe('#000');
    expect(options.seed).toBe(stableRoughSeed('test-shape', 7));
    expect(options.seed).toBeGreaterThan(0);
  });

  it('derives stable positive seeds and deterministic seeded sequences', () => {
    const a = stableRoughSeed('same-key', 1);
    const b = stableRoughSeed('same-key', 1);
    const c = stableRoughSeed('other-key', 1);
    expect(a).toBe(b);
    expect(a).toBeGreaterThan(0);
    expect(a).not.toBe(c);

    const first = seededRandom('sequence');
    const second = seededRandom('sequence');
    const values = Array.from({ length: 4 }, () => first());
    expect(Array.from({ length: 4 }, () => second())).toEqual(values);
    expect(values.every(value => value >= 0 && value < 1)).toBe(true);
  });

  it('compares option objects by value', () => {
    expect(optionsEqual({ roughness: 1, seed: 4 }, { roughness: 1, seed: 4 })).toBe(true);
    expect(optionsEqual({ roughness: 1, seed: 4 }, { roughness: 2, seed: 4 })).toBe(false);
  });
});
