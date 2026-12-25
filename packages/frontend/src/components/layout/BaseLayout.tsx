import React, { useEffect } from 'react';
import AppHeader from './AppHeader';
import type { GameWorld } from '@chatterealm/shared';
import GameLegend from './GameLegend';
import Sidebar from '../sidebar/Sidebar';
import { useClientStateStore } from '../../stores/clientStateStore';
import { LAYOUT, COMMON_STYLES, Z_INDEX, BREAKPOINTS } from '../../utils/designSystem';
import useResponsive from '../../hooks/useResponsive'; // Import the new hook

interface BaseLayoutProps {
  mode: 'play' | 'spectate' | 'dev';
  showLegend?: boolean;
  showSidebar?: boolean;
  legendPosition?: 'bottom' | 'top' | 'left' | 'right';
  headerContent?: React.ReactNode;
  sidebar?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  world?: GameWorld | null;
}

const BaseLayout: React.FC<BaseLayoutProps> = ({
  mode,
  showLegend = true,
  showSidebar = true,
  legendPosition = 'bottom',
  headerContent,
  sidebar,
  children,
  className = '',
  world,
}) => {
  const { isMobile, isTablet, isDesktop } = useResponsive();
  const sidebarCollapsed = useClientStateStore(state => state.sidebarCollapsed);
  const setSidebarCollapsed = useClientStateStore(state => state.setSidebarCollapsed);

  const getSidebarWidth = () => {
    if (isMobile) return LAYOUT.sidebarWidth.sm;
    if (isTablet) return LAYOUT.sidebarWidth.md;
    return LAYOUT.sidebarWidth.lg;
  };

  const getGameCanvasMaxWidth = () => {
    if (sidebar) {
      if (isMobile) return '100%';
      if (isTablet) return `calc(100vw - ${LAYOUT.sidebarWidth.md})`;
      return LAYOUT.gameCanvas.maxWidth; // Use default for desktop
    }
    return '100vw';
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Toggle sidebar with Ctrl+B (Windows/Linux) or Meta+B (Mac)
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        // avoid toggling when user is typing
        const active = document.activeElement as HTMLElement | null;
        if (active) {
          const tag = active.tagName?.toLowerCase();
          if (tag === 'input' || tag === 'textarea' || active.isContentEditable) return;
        }
        // toggle via the store setter
        setSidebarCollapsed(!useClientStateStore.getState().sidebarCollapsed);
        e.preventDefault();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setSidebarCollapsed]);

  return (
    <div
      className={`base-layout ${className}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100dvh',
        width: '100%',
        padding: 0,
        margin: 0,
        background: 'var(--color-background-primary)',
        fontFamily: 'var(--font-family-primary)',
        color: 'var(--color-text-primary)',
        overflow: 'hidden',
        boxSizing: 'border-box',
      }}
    >
      {/* Header */}
      <AppHeader mode={mode} world={world}>
        {headerContent}
      </AppHeader>

      {/* Main Content Area */}
      <div
        style={{
          display: 'flex',
          flex: 1,
          overflow: 'hidden',
          flexDirection: isMobile ? 'column' : 'row', // Stack vertically on mobile
        }}
      >
        {/* Primary Content */}
        <main
          style={{
            flex: 1,
            minWidth: 0,
            minHeight: 0,
            background: 'var(--color-surface)',
            overflow: 'hidden',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            position: 'relative',
          }}
        >
          {/* Game Content Container */}
          <div
            style={{
              width: '100%',
              height: '100%',
              maxWidth: getGameCanvasMaxWidth(),
              maxHeight: '100vh',
              overflow: 'auto',
              position: 'relative',
            }}
          >
            {children}
          </div>

          {/* Game Legend */}
          {showLegend && (
            <GameLegend position={isMobile ? 'bottom' : legendPosition} />
          )}
        </main>

        {/* Sidebar - use explicitly passed sidebar if provided; otherwise render the default Sidebar for the current mode */}
        {showSidebar && (
        <aside
          id="app-sidebar"
          role="complementary"
          aria-label="Main sidebar"
          style={{
            width: isMobile ? '100%' : sidebarCollapsed ? '2.5rem' : getSidebarWidth(), // Full width on mobile, dynamic on others
            height: isMobile ? (sidebarCollapsed ? 'auto' : LAYOUT.sidebarHeight.mobile) : 'auto',
            flexShrink: 0, // Fixed height on mobile
            background: 'var(--color-surface-variant)',
            borderLeft: isMobile ? 'none' : '1px solid var(--color-outline)',
            borderTop: isMobile ? '1px solid var(--color-outline)' : 'none', // Top border on mobile
            overflow: 'auto',
            order: isMobile ? 1 : 0, // Order sidebar below main content on mobile
          }}
        >
          {sidebarCollapsed ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '8px' }}>
              <button
                aria-label="Open sidebar (Ctrl+B)"
                aria-controls="app-sidebar"
                aria-expanded={false}
                aria-keyshortcuts="Ctrl+B"
                onClick={() => setSidebarCollapsed(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--color-text-primary)', fontSize: '1.1rem', cursor: 'pointer' }}
              >
                ▶
              </button>
            </div>
          ) : (
            <div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '6px 8px' }}>
                <button
                  aria-label="Collapse sidebar (Ctrl+B)"
                  aria-controls="app-sidebar"
                  aria-expanded={true}
                  aria-keyshortcuts="Ctrl+B"
                  onClick={() => setSidebarCollapsed(true)}
                  style={{ background: 'transparent', border: 'none', color: 'var(--color-text-secondary)', fontSize: '0.9rem', cursor: 'pointer' }}
                >
                  ⇤
                </button>
              </div>
              {sidebar || <Sidebar mode={mode} />}
            </div>
          )}
        </aside>
        )}
      </div>
    </div>
  );
};

export default BaseLayout;