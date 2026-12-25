import React, { useRef, useEffect } from 'react';
import rough from 'roughjs';
import {
  Player,
  Item,
  BiomeType,
  GameWorld
} from '@chatterealm/shared';
import { GAME_CONFIG } from '@chatterealm/shared';
import { useGameStore } from '../../stores/gameStore';
import { useClientStateStore } from '../../stores/clientStateStore';
import { renderGame } from '../renderers/canvas/RenderCoordinator';
import { CanvasDrawEffectComponent } from '../animations/CanvasDrawEffect';
import { useContainerResize } from './hooks/useContainerResize';
import { useCanvasSetup } from './hooks/useCanvasSetup';
import { useParticleManager } from './managers/ParticleManager';
import { useEffectManager } from './managers/EffectManager';
import { getCanvasTileAction } from './canvasTileAction';
import { getCanvasShortcut } from './canvasShortcuts';
import { createFrameRateSampler } from './frameRateSampler';
import { webSocketClient } from '../../services/webSocketClient';
import { CataclysmVisualizer } from '../CataclysmVisualizer';
import { buildInkCells } from '../../services/cataclysmInk';

/**
 * Main game canvas component that renders the game world and handles user interactions.
 *
 * This component is responsible for:
 * - Rendering the game world using HTML5 Canvas and Rough.js for hand-drawn styling
 * - Managing particle effects, draw effects, and regeneration animations
 * - Handling user input (pointer clicks) for movement and item interactions
 * - Coordinating multiple rendering systems and animation loops
 *
 * The component uses several custom hooks and managers to handle different aspects:
 * - Container resizing and canvas setup
 * - Particle system management
 * - Draw effect animations
 * - Regeneration effect rendering
 *
 * @returns The rendered game canvas with interactive elements and animations
 *
 * @example
 * ```tsx
 * <GameCanvas />
 * ```
 */
interface GameCanvasProps { world?: GameWorld | null; readOnly?: boolean; onFrameRate?: (fps: number) => void }
const GameCanvas: React.FC<GameCanvasProps> = ({ world, readOnly = false, onFrameRate }) => {
  const storedWorld = useGameStore(state => state.gameWorld);
  const gameWorld = world === undefined ? storedWorld : world;
  const unifiedSettings = useClientStateStore(state => state.unifiedSettings);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Use the new hooks and managers
  const containerSize = useContainerResize(containerRef);
  const canvasSetup = useCanvasSetup(
    canvasRef, 
    containerSize, 
    gameWorld?.grid, 
    8,
    unifiedSettings.visual.renderScale || 1.0 // Use setting or default to full resolution
  );
  const { particles, addParticles, updateParticles } = useParticleManager({ 
    animationSettings: unifiedSettings.animations, 
    onAddParticles: undefined 
  });
  const { drawEffects, triggerDrawEffect } = useEffectManager({ canvasRef });
  const grid = gameWorld?.grid || [];
  const players = gameWorld?.players || [];
  const npcs = gameWorld?.npcs || [];
  const buildings = gameWorld?.buildings || [];
  const items = gameWorld?.items || [];
  const showGrid = unifiedSettings.visual.showGrid;
  const animationSettings = unifiedSettings.animations;

  // Use refs to avoid restarting the animation loop
  const gameWorldRef = useRef(gameWorld);
  const gridRef = useRef(grid);
  const playersRef = useRef(players);
  const npcsRef = useRef(npcs);
  const itemsRef = useRef(items);
  const buildingsRef = useRef(buildings);
  const showGridRef = useRef(showGrid);
  const animationSettingsRef = useRef(animationSettings);
  const particlesRef = useRef(particles);
  const addParticlesRef = useRef(addParticles);
  const tileSizePxRef = useRef(canvasSetup.tileSizePx);
  const nightModeRef = useRef(unifiedSettings.world.nightMode);

  // Update refs when values change
  useEffect(() => {
    gameWorldRef.current = gameWorld;
  }, [gameWorld]);

  useEffect(() => {
    gridRef.current = grid;
  }, [grid]);

  useEffect(() => {
    playersRef.current = players;
  }, [players]);

  useEffect(() => {
    npcsRef.current = npcs;
  }, [npcs]);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    buildingsRef.current = buildings;
  }, [buildings]);

  useEffect(() => {
    showGridRef.current = showGrid;
  }, [showGrid]);

  useEffect(() => {
    animationSettingsRef.current = animationSettings;
  }, [animationSettings]);

  useEffect(() => {
    particlesRef.current = particles;
  }, [particles]);

  useEffect(() => {
    addParticlesRef.current = addParticles;
  }, [addParticles]);

  useEffect(() => {
    tileSizePxRef.current = canvasSetup.tileSizePx;
  }, [canvasSetup.tileSizePx]);

  useEffect(() => {
    nightModeRef.current = unifiedSettings.world.nightMode;
  }, [unifiedSettings.world.nightMode]);

  // Render the game when setup is ready
  useEffect(() => {
    if (!canvasSetup.isReady || !canvasSetup.ctx) return;

    const rc = rough.canvas(canvasSetup.canvas!);
    let animationId: number;
    const startTime = performance.now();
    const sample = onFrameRate ? createFrameRateSampler(onFrameRate) : undefined;

    const animate = (currentTime: number) => {
      const time = (currentTime - startTime) / 1000; // Convert to seconds

      // Update particles in the main render loop
      updateParticles();

      // Only render if we have a game world
      if (gameWorldRef.current) {
        const concealedCells = gameWorldRef.current.phase === 'rebirth'
          ? new Set(buildInkCells(gameWorldRef.current).map(cell => `${cell.x},${cell.y}`))
          : undefined;
        renderGame(
          rc,
          canvasSetup.ctx!,
          gridRef.current as { type: BiomeType }[][],
          playersRef.current,
          npcsRef.current,
          itemsRef.current,
          buildingsRef.current,
          showGridRef.current,
          time,
          animationSettingsRef.current,
          particlesRef.current,
          addParticlesRef.current,
          tileSizePxRef.current,
          nightModeRef.current,
          concealedCells,
          gameWorldRef.current.regionTheme
        );
        sample?.(currentTime);
      }

      animationId = requestAnimationFrame(animate);
    };

    // Start the animation loop
    animationId = requestAnimationFrame(animate);

    // Cleanup
    return () => {
      if (animationId) {
        cancelAnimationFrame(animationId);
      }
    };
  }, [canvasSetup, updateParticles, onFrameRate]);

  const handlePointerDown = (ev: React.PointerEvent) => {
    if (ev.button !== 0 || !canvasRef.current || !canvasSetup.isReady || !gameWorld) return;

    const rect = canvasRef.current.getBoundingClientRect();
    const clientX = ev.clientX;
    const clientY = ev.clientY;

    const cssX = clientX - rect.left - canvasRef.current.clientLeft;
    const cssY = clientY - rect.top - canvasRef.current.clientTop;

    const localX = cssX - canvasSetup.offset.x;
    const localY = cssY - canvasSetup.offset.y;

    const tx = Math.floor(localX / canvasSetup.tileSizePx);
    const ty = Math.floor(localY / canvasSetup.tileSizePx);

    if (tx < 0 || ty < 0 || ty >= gameWorld.grid.length || tx >= (gameWorld.grid[0]?.length || 0)) return;

    const currentPlayer = useGameStore.getState().currentPlayer;
    if (!currentPlayer) return;

    const action = getCanvasTileAction(gameWorld, currentPlayer, { x: tx, y: ty });
    if (action.type === 'attack') {
      webSocketClient.attackPlayer(action.id);
      return;
    }
    if (action.type === 'search') {
      webSocketClient.sendPlayerCommand({ type: 'search_nearby', data: { buildingId: action.id } });
      return;
    }
    if (action.type === 'item') {
      handleItemInteraction(action.item, currentPlayer);
      return;
    }

    // Default: move to clicked location
    useGameStore.getState().moveTo({ x: tx, y: ty });

    const pixelX = tx * canvasSetup.tileSizePx + canvasSetup.tileSizePx / 2;
    const pixelY = ty * canvasSetup.tileSizePx + canvasSetup.tileSizePx / 2;
    triggerDrawEffect(pixelX, pixelY, 'circle');
  };

  const handleItemInteraction = (item: Item, player: Player) => {
    // Check distance to item
    const distance = Math.max(
      Math.abs(item.position!.x - player.position.x),
      Math.abs(item.position!.y - player.position.y)
    );

    if (distance > GAME_CONFIG.lootInteractionRadius) {
      useGameStore.getState().setGameMessage('Item is too far away');
      return;
    }

    if (item.isHidden) {
      // Inspect hidden item
      webSocketClient.inspectItem(item.id);
    } else if (item.revealProgress >= 1.0 && item.canBeLooted) {
      // Loot revealed item
      webSocketClient.lootItem(item.id);
    } else if (item.revealProgress < 1.0) {
      // Item is still revealing
      useGameStore.getState().setGameMessage('Item is still being revealed...');
    } else {
      // Item not lootable
      useGameStore.getState().setGameMessage('Cannot loot this item right now');
    }
  };

  return (
    <div ref={containerRef} className="w-full h-full overflow-hidden p-2 box-border relative min-w-0 min-h-0" style={{ position: 'relative', width: '100%', height: '100%', boxSizing: 'border-box', overflow: 'hidden', padding: 8, minWidth: 0, minHeight: 0 }}>
      <canvas
        ref={canvasRef}
        className="border border-outline rounded-md block w-full h-full max-w-full max-h-full"
        onPointerDown={readOnly ? undefined : handlePointerDown}
        tabIndex={readOnly ? -1 : 0}
        aria-label={readOnly ? 'Realm map' : 'Realm map. Use arrow keys or WASD to move.'}
        aria-keyshortcuts={readOnly ? undefined : 'ArrowUp ArrowDown ArrowLeft ArrowRight W A S D E F R H Space'}
        onKeyDown={readOnly ? undefined : ev => {
          if (ev.defaultPrevented) return;
          const { currentPlayer, movePlayer } = useGameStore.getState();
          if (!currentPlayer) return;
          const shortcut = getCanvasShortcut(ev.nativeEvent, currentPlayer.buildingSearch?.status === 'searching');
          if (!shortcut) return;
          ev.preventDefault();
          if (ev.repeat) return;
          if ('direction' in shortcut) movePlayer(shortcut.direction);
          else webSocketClient.sendPlayerCommand({ type: shortcut.command });
        }}
        style={{ display: 'block', boxSizing: 'border-box', maxHeight: '100%', maxWidth: '100%', visibility: canvasSetup.isReady ? 'visible' : 'hidden' }}
      />
      {canvasSetup.isContextLost && (
        <p role="status" className="absolute inset-x-0 top-2 text-center pointer-events-none">
          Restoring the realm map…
        </p>
      )}
      {gameWorld && canvasSetup.isReady && (
        <CataclysmVisualizer gameWorld={gameWorld} setup={canvasSetup} />
      )}
      {drawEffects.map(effect => (
        <CanvasDrawEffectComponent
          key={effect.id}
          canvasRef={canvasRef}
          path={effect.path}
          active={effect.active}
          duration={effect.duration}
          strokeColor={effect.strokeColor}
          strokeWidth={effect.strokeWidth}
          clearBeforeDraw={false}
        />
      ))}
    </div>
  );
};

export default GameCanvas;
