import { create } from 'zustand';
import { devtools, persist } from 'zustand/middleware';

// Import types from shared package
import type { UnifiedSettings } from '@chatterealm/shared';
import { MovementStyle, Theme, NotificationType } from '@chatterealm/shared';

// Import notification types
import type { NotificationData } from '../types/notification';
import { DEFAULT_ANIMATION_ROUGH_SETTINGS } from '../services/roughSettings';

interface ClientState {
  // UI state
  selectedTab: string;
  gameMessage: string;
  showDevPanel: boolean;
  isLoading: boolean;
  error: string | null;
  lastUpdate: number;

  // Notifications state
  notifications: NotificationData[];

  // Performance and caching
  cache: Map<string, any>;
  performanceMetrics: {
    renderTime: number;
    updateFrequency: number;
    memoryUsage: number;
  };

  // Unified settings state
  unifiedSettings: UnifiedSettings;

  // Sidebar UI state
  sidebarCollapsed: boolean;
  mapGuideDismissed: boolean;

  // Actions
  setSelectedTab: (tab: string) => void;
  setGameMessage: (message: string) => void;
  setShowDevPanel: (show: boolean) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  updateGameSettings: (settings: Partial<UnifiedSettings['game']>) => void;
  updateAudioSettings: (settings: Partial<UnifiedSettings['audio']>) => void;
  updateNotificationSettings: (settings: Partial<UnifiedSettings['notifications']>) => void;
  updateVisualSettings: (settings: Partial<UnifiedSettings['visual']>) => void;
  updateWorldSettings: (settings: Partial<UnifiedSettings['world']>) => void;
  updateAnimationSettings: (settings: Partial<UnifiedSettings['animations']>) => void;
  updateUnifiedSettings: (settings: Partial<UnifiedSettings>) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  dismissMapGuide: () => void;

  // Notification actions
  addNotification: (notification: Omit<NotificationData, 'id'>) => void;
  removeNotification: (id: string) => void;
  clearNotifications: () => void;

  // Settings resets
  resetGameSettings: () => void;
  resetAudioSettings: () => void;
  resetNotificationSettings: () => void;
  resetVisualSettings: () => void;
  resetWorldSettings: () => void;
  resetAnimationSettings: () => void;
  resetAllSettings: () => void;
  exportSettings: () => string;
  importSettings: (settingsJson: string) => boolean;

  clearMessage: () => void;

  // Utility functions
  validateSettings: (settings: Partial<UnifiedSettings>) => boolean;
  getSetting: <K extends keyof UnifiedSettings>(category: K) => UnifiedSettings[K];
  updatePerformanceMetrics: (metrics: Partial<ClientState['performanceMetrics']>) => void;
  clearCache: () => void;
}

// Default unified settings with all the default values
const createDefaultUnifiedSettings = (): UnifiedSettings => ({
  game: {
    // General Game Settings
    autoSaveEnabled: true,
    tutorialEnabled: true,
    minimapEnabled: true,
    showNPCNames: true,
    showItemNames: true,
    movementStyle: MovementStyle.GRID,

    // Combat Settings
    showDamageNumbers: true,
    autoCombatEnabled: false,
  },

  audio: {
    // Volume Controls
    audioMasterVolume: 80,
    sfxVolume: 70,
    musicVolume: 60,

    // Toggle Controls
    soundEnabled: true,
    musicEnabled: true,
  },

  notifications: {
    // General Notifications
    desktopNotifications: true,
    soundNotifications: true,
    battleNotifications: true,
    systemNotifications: true,

    // Event-specific Notification Types
    playerJoinNotifications: [NotificationType.DESKTOP, NotificationType.SOUND, NotificationType.INGAME],
    itemDropNotifications: [NotificationType.SOUND, NotificationType.INGAME],
    levelUpNotifications: [NotificationType.DESKTOP, NotificationType.SOUND, NotificationType.INGAME],
    cataclysmNotifications: [NotificationType.DESKTOP, NotificationType.INGAME],
  },

  visual: {
    // Theme & Appearance
    theme: Theme.DARK,
    language: 'en',
    fontSize: 100,

    // Accessibility
    highContrast: false,
    reduceMotion: false,

    // Visual Display
    showGrid: true,
    showParticles: true,
    showHealthBars: true,
    backgroundColor: '#191724',

    // Performance Settings
    renderScale: 1.0,  // Full resolution for crisp rendering
  },

  world: {
    // World Dimensions
    worldWidth: 40,
    worldHeight: 30,

    // Terrain Animation
    grassWaveSpeed: 0.1,
    treeSwaySpeed: 0.025,
    flowerSpawnRate: 0.01,
    windSpeed: 0.02,

    // World Rendering
    nightMode: false,
  },

  animations: {
    // Animation Controls
    animationSpeed: 1.0,
    breathingRate: 0.05,
    particleCount: 5,

    // Particle animation settings
    showParticles: true,

    // Terrain Animation (duplicated with world for backward compatibility)
    grassWaveSpeed: 0.1,
    treeSwaySpeed: 0.025,
    flowerSpawnRate: 0.01,
    windSpeed: 0.02,

    // Rough.js Settings
    ...DEFAULT_ANIMATION_ROUGH_SETTINGS,
  },
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function normalizeSettings(value: unknown, allowLegacyGrid: boolean): UnifiedSettings {
  const defaults = createDefaultUnifiedSettings();
  if (!isRecord(value)) return defaults;
  const group = <K extends keyof UnifiedSettings>(key: K): UnifiedSettings[K] => {
    const saved = value[key];
    return isRecord(saved) ? { ...defaults[key], ...saved } : defaults[key];
  };
  const visual = group('visual');
  const { showGrid: legacyGrid, ...animations } = group('animations') as
    UnifiedSettings['animations'] & { showGrid?: unknown };
  return {
    game: group('game'),
    audio: group('audio'),
    notifications: group('notifications'),
    visual: {
      ...visual,
      // Old renderers read animations.showGrid even when the visual copy
      // differed, so migrate the effective preference rather than the label.
      showGrid: allowLegacyGrid && typeof legacyGrid === 'boolean'
        ? legacyGrid
        : typeof visual.showGrid === 'boolean' ? visual.showGrid : defaults.visual.showGrid,
    },
    world: group('world'),
    animations,
  };
}

export const useClientStateStore = create<ClientState>()(
  devtools(
    persist(
      (set, get) => {
        return {
          // UI state
          selectedTab: 'status',
          gameMessage: '',
          showDevPanel: false,
          isLoading: false,
          error: null,
          lastUpdate: Date.now(),

          // Notifications state
          notifications: [],

          // Performance and caching
          cache: new Map(),
          performanceMetrics: {
            renderTime: 0,
            updateFrequency: 0,
            memoryUsage: 0,
          },

          // Unified settings state with defaults
          unifiedSettings: createDefaultUnifiedSettings(),
          // UI state: whether sidebar is collapsed (for responsive layouts)
          sidebarCollapsed: false,
          mapGuideDismissed: false,


          clearMessage: () => set({ gameMessage: '' }),

          // State setters
          setSelectedTab: (tab) => set({ selectedTab: tab }),
          setGameMessage: (message) => set({ gameMessage: message }),
          setShowDevPanel: (show) => set({ showDevPanel: show }),
          setLoading: (loading) => set({ isLoading: loading }),
          setError: (error) => set({ error, lastUpdate: Date.now() }),
          setSidebarCollapsed: (collapsed: boolean) => set({ sidebarCollapsed: collapsed }),
          dismissMapGuide: () => set({ mapGuideDismissed: true }),
          // Notification actions
          addNotification: (notification) => set((state) => ({
            notifications: [...state.notifications, {
              ...notification,
              id: `notification-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
            }]
          })),

          removeNotification: (id) => set((state) => ({
            notifications: state.notifications.filter(n => n.id !== id)
          })),

          clearNotifications: () => set({ notifications: [] }),

          // Utility functions

          validateSettings: (settings) => {
            // Basic validation for settings
            if (!settings || typeof settings !== 'object') return false;

            // Validate volume ranges
            if (settings.audio) {
              const { audioMasterVolume, sfxVolume, musicVolume } = settings.audio;
              if (audioMasterVolume < 0 || audioMasterVolume > 100) return false;
              if (sfxVolume < 0 || sfxVolume > 100) return false;
              if (musicVolume < 0 || musicVolume > 100) return false;
            }

            // Validate font size
            if (settings.visual && (settings.visual.fontSize < 50 || settings.visual.fontSize > 200)) {
              return false;
            }

            return true;
          },

          getSetting: (category) => {
            const state = get();
            return state.unifiedSettings[category];
          },

          updatePerformanceMetrics: (metrics) => set((state) => ({
            performanceMetrics: { ...state.performanceMetrics, ...metrics },
            lastUpdate: Date.now()
          })),

          clearCache: () => set({ cache: new Map() }),

          // Unified settings updates
          updateGameSettings: (settings) => get().updateUnifiedSettings({ game: { ...get().unifiedSettings.game, ...settings } }),
          updateAudioSettings: (settings) => get().updateUnifiedSettings({ audio: { ...get().unifiedSettings.audio, ...settings } }),
          updateNotificationSettings: (settings) => get().updateUnifiedSettings({ notifications: { ...get().unifiedSettings.notifications, ...settings } }),
          updateVisualSettings: (settings) => get().updateUnifiedSettings({ visual: { ...get().unifiedSettings.visual, ...settings } }),
          updateWorldSettings: (settings) => get().updateUnifiedSettings({ world: { ...get().unifiedSettings.world, ...settings } }),
          updateAnimationSettings: (settings) => get().updateUnifiedSettings({ animations: { ...get().unifiedSettings.animations, ...settings } }),

          // Simplified main update method
          updateUnifiedSettings: (settings) => set((state) => ({
            unifiedSettings: { ...state.unifiedSettings, ...settings }
          })),

          // Settings resets
          resetGameSettings: () => get().updateUnifiedSettings({ game: createDefaultUnifiedSettings().game }),
          resetAudioSettings: () => get().updateUnifiedSettings({ audio: createDefaultUnifiedSettings().audio }),
          resetNotificationSettings: () => get().updateUnifiedSettings({ notifications: createDefaultUnifiedSettings().notifications }),
          resetVisualSettings: () => get().updateUnifiedSettings({ visual: createDefaultUnifiedSettings().visual }),
          resetWorldSettings: () => get().updateUnifiedSettings({ world: createDefaultUnifiedSettings().world }),
          resetAnimationSettings: () => get().updateUnifiedSettings({ animations: createDefaultUnifiedSettings().animations }),

          resetAllSettings: () => set({ unifiedSettings: createDefaultUnifiedSettings() }),

          exportSettings: () => {
            const state = get();
            return JSON.stringify({
              version: '2.1',
              settings: state.unifiedSettings,
              exportedAt: Date.now()
            }, null, 2);
          },

          importSettings: (settingsJson: string) => {
            try {
              const data = JSON.parse(settingsJson);

              if (!data || typeof data !== 'object') {
                throw new Error('Invalid settings format');
              }

              // Keep previously exported 2.0 settings importable.
              if (data.version !== '2.0' && data.version !== '2.1') {
                console.error('Unsupported settings version. Please export settings again.');
                return false;
              }

              // Validate settings structure
              if (!isRecord(data.settings)) {
                throw new Error('Missing settings object');
              }

              set({ unifiedSettings: normalizeSettings(data.settings, data.version === '2.0') });

              return true;
            } catch (error) {
              console.error('Failed to import settings:', error);
              return false;
            }
          },
        }
      },
      {
        name: 'client-state-store',
        partialize: (state) => ({
          unifiedSettings: state.unifiedSettings,
          selectedTab: state.selectedTab,
          showDevPanel: state.showDevPanel,
          // Persist the sidebar collapsed state so user preference survives reloads
          sidebarCollapsed: state.sidebarCollapsed,
          mapGuideDismissed: state.mapGuideDismissed,
        }),
        version: 1,
        migrate: (saved, version) => {
          if (version !== 0) throw new Error('Unsupported local settings version');
          const state = isRecord(saved) ? saved : {};
          return { ...state, unifiedSettings: normalizeSettings(state.unifiedSettings, true) };
        },
        merge: (saved, current) => {
          const state = isRecord(saved) ? saved : {};
          return {
            ...current,
            unifiedSettings: normalizeSettings(state.unifiedSettings, false),
            selectedTab: typeof state.selectedTab === 'string' ? state.selectedTab : current.selectedTab,
            showDevPanel: typeof state.showDevPanel === 'boolean' ? state.showDevPanel : current.showDevPanel,
            sidebarCollapsed: typeof state.sidebarCollapsed === 'boolean' ? state.sidebarCollapsed : current.sidebarCollapsed,
            mapGuideDismissed: typeof state.mapGuideDismissed === 'boolean' ? state.mapGuideDismissed : current.mapGuideDismissed,
          };
        }
      }
    ),
    {
      name: 'client-state-store'
    }
  )
);
