import { afterEach, describe, expect, it } from 'vitest';
import { useClientStateStore } from './clientStateStore';

afterEach(() => {
  useClientStateStore.getState().resetAllSettings();
  useClientStateStore.setState({ mapGuideDismissed: false });
  localStorage.removeItem('client-state-store');
});

describe('saved display settings', () => {
  it('preserves the grid state actually rendered by older releases', async () => {
    localStorage.setItem('client-state-store', JSON.stringify({ version: 0, state: {
      unifiedSettings: { visual: { showGrid: true }, animations: { showGrid: false, animationSpeed: 1.4 } },
      sidebarCollapsed: true,
    } }));
    await useClientStateStore.persist.rehydrate();
    const state = useClientStateStore.getState();
    expect(state.unifiedSettings.visual.showGrid).toBe(false);
    expect(state.unifiedSettings.animations).not.toHaveProperty('showGrid');
    expect(state.unifiedSettings.animations.animationSpeed).toBe(1.4);
    expect(state.unifiedSettings.audio.sfxVolume).toBe(70);
    expect(state.sidebarCollapsed).toBe(true);
    expect(JSON.parse(localStorage.getItem('client-state-store')!).version).toBe(1);
  });

  it('remembers dismissing the first-join map guide without changing tutorial settings', async () => {
    useClientStateStore.getState().dismissMapGuide();
    expect(useClientStateStore.getState().mapGuideDismissed).toBe(true);
    const saved = localStorage.getItem('client-state-store');
    useClientStateStore.setState({ mapGuideDismissed: false });
    localStorage.setItem('client-state-store', saved!);
    await useClientStateStore.persist.rehydrate();
    expect(useClientStateStore.getState().mapGuideDismissed).toBe(true);
    expect(useClientStateStore.getState().unifiedSettings.game.tutorialEnabled).toBe(true);
  });

  it('supports older exported settings and exports a single authoritative grid field', () => {
    const store = useClientStateStore.getState();
    expect(store.importSettings(JSON.stringify({ version: '2.0', settings: {
      visual: { theme: 'light' }, animations: { showGrid: false },
    } }))).toBe(true);
    const settings = JSON.parse(store.exportSettings());
    expect(settings.version).toBe('2.1');
    expect(settings.settings.visual).toMatchObject({ showGrid: false, theme: 'light', fontSize: 100 });
    expect(settings.settings.animations).not.toHaveProperty('showGrid');
    expect(store.importSettings(JSON.stringify(settings))).toBe(true);
  });
});
