import { describe, expect, it } from 'vitest';
import { applyGameStateDeltas, BiomeType, type GameStateDelta, type GameWorld } from '@chatterealm/shared';
import { initialSpectatorState, updateSpectatorState } from '../spectatorState';


describe('rebirth grid patches', () => {
  const tile = (x: number, y: number, type: BiomeType) => ({ position: { x, y }, type, movementCost: 1, defenseBonus: 0, visibilityModifier: 1 });
  const grid = [[tile(0, 0, BiomeType.FOREST), tile(1, 0, BiomeType.FOREST)],
    [tile(0, 1, BiomeType.FOREST), tile(1, 1, BiomeType.FOREST)]];
  const world = {grid} as GameWorld;
  const changed = tile(1, 0, BiomeType.RIVER);
  const patch: GameStateDelta = {type: 'grid_patch', data: [{x: 1, y: 0, tile: changed}]};

  it('replaces only affected rows and does not mutate a preceding snapshot', () => {
    const updated = applyGameStateDeltas(world, [patch]);
    expect(updated.grid).not.toBe(grid);
    expect(updated.grid[0]).not.toBe(grid[0]);
    expect(updated.grid[1]).toBe(grid[1]);
    expect(updated.grid[0][1]).toBe(changed);
    expect(grid[0][1].type).toBe(BiomeType.FOREST);
    const reset = [[tile(0, 0, BiomeType.RIVER)]];
    expect(applyGameStateDeltas(world, [patch, {type: 'grid', data: reset}]).grid).toBe(reset);
    expect(applyGameStateDeltas(world, [{type: 'grid', data: reset}, patch]).grid).toBe(reset);
  });

  it('requires a fresh spectator snapshot before applying terrain patches', () => {
    const event = {type: 'delta' as const, deltas: [patch]};
    expect(updateSpectatorState(initialSpectatorState, event)).toBe(initialSpectatorState);
    const live = updateSpectatorState(initialSpectatorState, {type: 'snapshot', world});
    expect(updateSpectatorState(live, event).world?.grid[0][1]).toBe(changed);
    const reconnecting = updateSpectatorState(live, {type: 'disconnected'});
    expect(updateSpectatorState(reconnecting, event)).toBe(reconnecting);
  });
});
