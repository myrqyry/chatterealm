import { useGameStore } from './stores/gameStore';
import { useClientStateStore } from './stores/clientStateStore';
import { useTheme } from './hooks/useTheme';
import { lazy, Suspense, useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { webSocketClient } from './services/webSocketClient';
import { GameNotificationService } from './services/notification/GameNotificationService';
import NotificationContainer from './components/notifications/NotificationContainer';

// Import new layout components
import BaseLayout from './components/layout/BaseLayout';
import ModeNavigation from './components/layout/ModeNavigation';

import PlayerProfileWrapper from './components/player/PlayerProfile/PlayerProfileWrapper';

// Import mode-specific layouts
import PlayLayout from './components/layouts/PlayLayout';
import LiveSpectatorPage from './components/layouts/LiveSpectatorPage';
import { isStaticPreviewMode } from './utils/staticPreview';

const AnimationDemo = lazy(() => import('./components/AnimationDemo').then(m => ({ default: m.AnimationDemo })));
const DrawingEffectsDemo = lazy(() => import('./components/DrawingEffectsDemo').then(m => ({ default: m.DrawingEffectsDemo })));
const CataclysmDemo = lazy(() => import('./components/CataclysmDemo').then(m => ({ default: m.CataclysmDemo })));
const DevLayout = lazy(() => import('./components/layouts/DevLayout'));

function App() {
  const {gameWorld, currentPlayer} = useGameStore();

  const { notifications, removeNotification } = useClientStateStore();

  const [notificationService] = useState(() => new GameNotificationService(playerId => {
    const player = useGameStore.getState().currentPlayer;
    if (player?.id === playerId && player.isAlive) webSocketClient.sendPlayerCommand({ type: 'heal' });
  }));

  useEffect(() => {
    if (gameWorld && currentPlayer) {
      notificationService.processGameStateUpdate(gameWorld, currentPlayer);
    }
  }, [gameWorld, currentPlayer, notificationService]);

  // Apply theme globally
  useTheme();
  const staticPreview = isStaticPreviewMode();

  return (
    <Router basename={import.meta.env.BASE_URL}>
      <div className="flex gap-0 min-h-screen p-0 bg-background font-inter text-text-primary box-border w-full max-w-none overflow-hidden app-container">
        <NotificationContainer
          notifications={notifications}
          onDismiss={removeNotification}
        />
        <Routes>
          {/* Default route redirects to character creation for new users */}
          <Route path="/" element={<Navigate to="/play" replace />} />

          {/* Old entry point uses the one authoritative join flow. */}
          <Route path="/create-character" element={<Navigate to="/play" replace />} />

          {/* Player Profile */}
          <Route
            path="/profile/:playerId"
            element={
              <BaseLayout mode="play" headerContent={<ModeNavigation compact />}>
                <PlayerProfileWrapper />
              </BaseLayout>
            }
          />

          {/* Play mode */}
          <Route
            path="/play"
            element={
              <BaseLayout
                mode="play"
                showLegend={!staticPreview}
                showSidebar={!staticPreview}
                headerContent={<ModeNavigation compact />}
              >
                <PlayLayout />
              </BaseLayout>
            }
          />

          {/* Spectate mode */}
          <Route
            path="/spectate"
            element={
              <LiveSpectatorPage />
            }
          />

          {/* Developer mode */}
          <Route
            path="/dev"
            element={
              <BaseLayout mode="dev" headerContent={<ModeNavigation compact />}>
                <Suspense fallback={<p role="status">Loading page…</p>}>
                  <DevLayout />
                </Suspense>
              </BaseLayout>
            }
          />

          {/* Animation demo - GSAP and Rough animation showcase */}
          <Route
            path="/animations"
            element={
              <BaseLayout mode="dev" headerContent={<ModeNavigation compact />}>
                <Suspense fallback={<p role="status">Loading page…</p>}>
                  <AnimationDemo />
                </Suspense>
              </BaseLayout>
            }
          />

          {/* Drawing effects demo - Canvas and SVG drawing animations */}
          <Route
            path="/drawing-effects"
            element={
              <BaseLayout mode="dev" headerContent={<ModeNavigation compact />}>
                <Suspense fallback={<p role="status">Loading page…</p>}>
                  <DrawingEffectsDemo />
                </Suspense>
              </BaseLayout>
            }
          />

          {/* Cataclysm effects demo - Roughness modulation and regeneration */}
          <Route
            path="/cataclysm-demo"
            element={
              <BaseLayout mode="dev" headerContent={<ModeNavigation compact />}>
                <Suspense fallback={<p role="status">Loading page…</p>}>
                  <CataclysmDemo />
                </Suspense>
              </BaseLayout>
            }
          />

          <Route path="/game" element={<Navigate to="/play" replace />} />
        </Routes>
      </div>
    </Router>
  );
}

export default App;