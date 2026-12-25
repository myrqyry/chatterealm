import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { AnimationSettings } from '@chatterealm/shared';
import { useParticleManager } from './ParticleManager';

describe('useParticleManager', () => {
  it('keeps the particle buffer handed to the canvas loop live between frames', () => {
    const animationSettings = { showParticles: true } as AnimationSettings;
    const { result } = renderHook(() => useParticleManager({ animationSettings }));
    const buffer = result.current.particles;
    expect(buffer).toHaveLength(0);

    act(() => result.current.addParticles(10, 20, '#fff', 2));
    expect(result.current.particles).toBe(buffer);
    expect(buffer).toHaveLength(2);

    const life = buffer[0].life;
    act(() => result.current.updateParticles());
    expect(result.current.particles[0].life).toBe(life - 1);
  });
});
