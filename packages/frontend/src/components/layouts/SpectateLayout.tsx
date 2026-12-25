import React, { useEffect, useState } from 'react';
import { GAME_CONFIG } from '@chatterealm/shared';
import GameCanvas from '../GameCanvas';
import StreamEventTicker from './StreamEventTicker';
import { MaterialChip, MaterialPaper } from '../index'; // Removed MaterialAppBar
import { DEFAULT_OVERLAY_HUD, type OverlayHudOptions } from './overlayHud';
import type { SpectatorState } from '../../services/spectatorState';
import { TYPOGRAPHY, SPACING, COMMON_STYLES } from '../../utils/designSystem'; // Import design system tokens

const SpectateLayout: React.FC<{
  state: SpectatorState;
  overlay?: boolean;
  overlayHud?: OverlayHudOptions;
}> = ({state, overlay = false, overlayHud}) => {
  const hud = (overlay && overlayHud) || DEFAULT_OVERLAY_HUD;
  const inset = `min(${hud.inset}px, 5vmin)`;
  const vertical = hud.corner.startsWith('bottom') ? 'bottom' : 'top';
  const horizontal = hud.corner.endsWith('right') ? 'right' : 'left';
  const gameWorld = state.world;
  const round = gameWorld?.round;
  const result = round?.previousResult;
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (hud.corner === 'off') return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hud.corner]);

  const countdownLabel = (() => {
    if (!gameWorld) return null;
    let remainingMs = 0;
    if (gameWorld.phase === 'exploration') {
      remainingMs = Math.max(0, GAME_CONFIG.cataclysmDuration - (gameWorld.worldAge ?? 0));
    } else if (gameWorld.phase === 'cataclysm' && gameWorld.cataclysmCircle?.nextShrinkTime) {
      remainingMs = Math.max(0, gameWorld.cataclysmCircle.nextShrinkTime - nowMs);
    } else if (gameWorld.phase === 'rebirth' && gameWorld.rebirth?.endsAt) {
      remainingMs = Math.max(0, gameWorld.rebirth.endsAt - nowMs);
    } else {
      return null;
    }
    const totalSec = Math.ceil(remainingMs / 1000);
    const mins = Math.floor(totalSec / 60);
    const secs = String(totalSec % 60).padStart(2, '0');
    return `${mins}:${secs}`;
  })();

  return (
    <>
      {/* Main Content Area */}
      <div style={{
        display: 'flex',
        flex: 1,
        width: '100%', height: '100%', minWidth: 0, minHeight: 0,
        overflow: 'hidden'
      }}>
        {/* Game Canvas */}
        <div style={{
          flex: 1,
          background: 'var(--color-surface)',
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative'
        }}>
          <div style={{
            width: '100%',
            height: '100%',
            maxWidth: '100%', // Adjusted for BaseLayout
            maxHeight: '100%', // Adjusted for BaseLayout
            aspectRatio: '16/9',
            overflow: 'hidden'
          }}>
            <GameCanvas world={gameWorld} readOnly />
          </div>

          {/* Game Legend */}
          {!overlay && <MaterialPaper
            sx={{
              position: 'absolute',
              bottom: SPACING.md,
              left: '50%',
              transform: 'translateX(-50%)',
              display: 'flex',
              gap: SPACING.xs,
              p: SPACING.xs,
              zIndex: 1000,
              ...COMMON_STYLES.glass,
            }}
          >
            <MaterialChip
              label="Mochi Mech"
              size="small"
              sx={{
                backgroundColor: 'var(--color-legend-mochi)',
                color: 'white',
                fontSize: TYPOGRAPHY.fontSize.xs,
                height: '20px'
              }}
            />
            <MaterialChip
              label="Bao Beat"
              size="small"
              sx={{
                backgroundColor: 'var(--color-legend-bao)',
                color: 'white',
                fontSize: TYPOGRAPHY.fontSize.xs,
                height: '20px'
              }}
            />
            <MaterialChip
              label="Kiko Kettle"
              size="small"
              sx={{
                backgroundColor: 'var(--color-legend-kiko)',
                color: 'white',
                fontSize: TYPOGRAPHY.fontSize.xs,
                height: '20px'
              }}
            />
            <MaterialChip
              label="NPC"
              size="small"
              sx={{
                backgroundColor: 'var(--color-legend-npc)',
                color: 'white',
                fontSize: TYPOGRAPHY.fontSize.xs,
                height: '20px'
              }}
            />
            <MaterialChip
              label="Item"
              size="small"
              sx={{
                backgroundColor: 'var(--color-legend-item)',
                color: 'white',
                fontSize: TYPOGRAPHY.fontSize.xs,
                height: '20px'
              }}
            />
          </MaterialPaper>}

          {/* Round HUD: opaque enough for the scribbled playfield, kept at its edge. */}
          {hud.corner !== 'off' && <div style={{
            position: 'absolute', [vertical]: inset, [horizontal]: inset, zIndex: 1000,
            maxWidth: `min(${220 * hud.scale}px, calc(100% - ${inset} * 2))`,
            maxHeight: `calc(100% - ${inset} * 2)`, overflow: 'hidden', display: 'flex',
            flexDirection: vertical === 'bottom' ? 'column-reverse' : 'column',
            fontFamily: 'system-ui, sans-serif', fontSize: `${12 * hud.scale}px`, lineHeight: 1.45,
            pointerEvents: 'none'
          }}>
          <section
            aria-label="Round status"
            style={{
              flexShrink: 0, padding: '0.75em 1em', boxSizing: 'border-box', overflowWrap: 'anywhere',
              color: '#f4ebd8', background: '#27231f', border: '1px solid #b5a17e',
              borderRadius: '9px', boxShadow: '0 2px 8px #0004',

            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5em', color: '#d7c5a0', textTransform: 'uppercase', letterSpacing: '0.09em', fontSize: '0.8333em', fontWeight: 650 }}>
              <span>{round ? `Round ${round.number}` : 'Realm'}</span>
              {countdownLabel && <span data-testid="phase-countdown" style={{ fontVariantNumeric: 'tabular-nums', color: '#fff8e8' }}>{countdownLabel}</span>}
            </div>
            <div data-testid="spectator-connection" role="status" style={{color: state.status==='live'?'#a9c49a':'#e6ba7d',fontSize:'0.9167em'}}>
              {state.status==='live'?'Live':state.status==='connecting'?'Connecting to realm…':gameWorld?'Reconnecting · last known world':'Reconnecting…'}
            </div>
            {round ? (
              <div data-testid="battle-round-status">
                <strong style={{ fontSize: '1.25em', color: '#fff8e8', overflowWrap: 'anywhere' }}>{round.status === 'open' ? 'Join · !join' : round.status === 'active' ? 'Survive the ink' : round.winner ? `Winner: ${round.winner.displayName}` : 'Round drawn'}</strong>
                <div>{round.aliveCount} / {round.entrantCount} alive</div>
                {round.status === 'open' && result && <div style={{ color: '#d7c5a0' }}>Last round: {result.winner?.displayName ?? 'Draw'}</div>}
                {round.status === 'active' && <div style={{ color: '#d7c5a0', marginTop: 3 }}>!up !down !left !right · !attack</div>}
              </div>
            ) : (
              <div>{gameWorld?.players?.filter(p => p.isAlive).length ?? 0} alive</div>
            )}
          </section>
          <StreamEventTicker events={state.feed} />
          </div>}
          {hud.corner === 'off' && <span role="status" className="sr-only">
            {state.status === 'live' ? 'Live' : state.status === 'connecting' ? 'Connecting to realm…' : 'Reconnecting…'}
          </span>}
        </div>

  {/* Sidebar is rendered by BaseLayout */}
      </div>
    </>
  );
};

export default SpectateLayout;