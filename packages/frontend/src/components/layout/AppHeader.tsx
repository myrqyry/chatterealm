import React from 'react';
import RealmSettings from '../settings/RealmSettings';
import { MaterialChip } from '../index';
import { useGameStore } from '../../stores/gameStore';
import type { GameWorld } from '@chatterealm/shared';
import { MODE_STYLES, SPACING, TYPOGRAPHY, COMMON_STYLES, Z_INDEX } from '../../utils/designSystem';

interface AppHeaderProps {
  mode: 'play' | 'spectate' | 'dev';
  children?: React.ReactNode;
  world?: GameWorld | null;
}

const AppHeader: React.FC<AppHeaderProps> = ({ mode, children, world }) => {
  const storedWorld = useGameStore(state => state.gameWorld);
  const gameWorld = world === undefined ? storedWorld : world;
  const modeConfig = MODE_STYLES[mode];

  return (
    <header
      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b backdrop-blur-sm"
      style={{
        background: 'var(--color-background-secondary)',
        borderColor: 'var(--color-outline)',
        minHeight: 'var(--header-height)',
        flexShrink: 0,
        zIndex: Z_INDEX.sticky,
      }}
    >
      {/* Left Section - Logo and Mode Info */}
      <div className="flex flex-wrap items-center gap-2">
        <h1
          className="m-0 font-extrabold text-2xl"
          style={{
            ...COMMON_STYLES.titleGradient,
            textShadow: '0 0 10px rgba(196, 167, 231, 0.5)',
          }}
        >
          Chatter Realm
        </h1>

        <span
          className="text-sm font-medium hidden sm:inline"
          style={{ color: 'var(--color-text-secondary)' }}
        >
          {modeConfig.headerIcon} {mode.charAt(0).toUpperCase() + mode.slice(1)} Mode
        </span>

        <MaterialChip
          label={`Phase: ${gameWorld?.phase || 'lobby'}`}
          size="small"
          sx={{
            backgroundColor: 'rgba(76, 175, 80, 0.2)',
            color: 'var(--color-text-primary)',
            fontSize: TYPOGRAPHY.fontSize.xs,
          }}
        />
      </div>

      {/* Center Section - Custom Content */}
      {children && (
        <div className="flex items-center">
          {children}
        </div>
      )}

      {/* Right Section - Game Stats and Navigation */}
      <div className="flex items-center gap-2">
        <MaterialChip
          label={`${gameWorld?.players?.length || 0} Players`}
          size="small"
          sx={{
            backgroundColor: 'rgba(33, 150, 243, 0.2)',
            color: 'var(--color-text-primary)',
            fontSize: TYPOGRAPHY.fontSize.xs,
          }}
        />

        <MaterialChip
          label={`${gameWorld?.npcs?.length || 0} NPCs`}
          size="small"
          sx={{
            backgroundColor: 'rgba(156, 39, 176, 0.2)',
            color: 'var(--color-text-primary)',
            fontSize: TYPOGRAPHY.fontSize.xs,
          }}
        />

        {/* Mode-specific additional chips */}
        {mode === 'spectate' && (
          <MaterialChip
            label={`${gameWorld?.items?.length || 0} Items`}
            size="small"
            sx={{
              backgroundColor: 'rgba(255, 152, 0, 0.2)',
              color: 'var(--color-text-primary)',
              fontSize: TYPOGRAPHY.fontSize.xs,
            }}
          />
        )}

        {mode === 'dev' && (
          <>
            <MaterialChip
              label={`${gameWorld?.items?.length || 0} Items`}
              size="small"
              sx={{
                backgroundColor: 'rgba(255, 152, 0, 0.2)',
                color: 'var(--color-text-primary)',
                fontSize: TYPOGRAPHY.fontSize.xs,
              }}
            />
            <MaterialChip
              label="DEV"
              size="small"
              sx={{
                backgroundColor: 'rgba(244, 67, 54, 0.2)',
                color: 'var(--color-text-primary)',
                fontWeight: TYPOGRAPHY.fontWeight.bold,
                fontSize: TYPOGRAPHY.fontSize.xs,
              }}
            />
          </>
        )}
        <RealmSettings/>
      </div>
    </header>
  );
};

export default AppHeader;