import { useGameStore } from '../stores/gameStore';
import { useClientStateStore } from '../stores/clientStateStore';
import type { GameWorld, Player, UnifiedSettings } from '@chatterealm/shared';
import type { CharacterCreatePayload, CharacterJoinData } from '../stores/gameStore';

interface GameWorldHook {
  gameWorld: GameWorld | null;
  currentPlayer: Player | null;
  selectedTab: string;
  gameMessage: string;
  unifiedSettings: UnifiedSettings;
  setGameWorld: (world: GameWorld) => void;
  setCurrentPlayer: (player: Player | null) => void;
  setSelectedTab: (tab: string) => void;
  setGameMessage: (message: string) => void;
  updateUnifiedSettings: (settings: Partial<UnifiedSettings>) => void;
  movePlayer: (direction: 'up' | 'down' | 'left' | 'right') => void;
  handleRegenerateWorld: () => void;
  handleMove: (direction: 'up' | 'down' | 'left' | 'right') => void;
  handleJoinGame: (characterData?: CharacterJoinData) => void;
  handleCreateCharacter: (characterData: CharacterCreatePayload) => Promise<void>;
  handleStartCataclysm: () => void;
}

/**
 * Legacy compatibility hook that composes game (websocket-authoritative) and client UI stores.
 * Prefer reading from store slices directly in new components.
 */
export const useGameWorld = (): GameWorldHook => {
  const {
    gameWorld,
    currentPlayer,
    setGameWorld,
    setCurrentPlayer,
    movePlayer,
    handleRegenerateWorld,
    handleJoinGame,
    handleCreateCharacter,
    handleStartCataclysm,
  } = useGameStore();

  const {
    selectedTab,
    gameMessage,
    unifiedSettings,
    setSelectedTab,
    setGameMessage,
    updateUnifiedSettings,
  } = useClientStateStore();

  return {
    gameWorld,
    currentPlayer,
    selectedTab,
    gameMessage,
    unifiedSettings,
    setGameWorld,
    setCurrentPlayer,
    setSelectedTab,
    setGameMessage,
    updateUnifiedSettings,
    movePlayer,
    handleRegenerateWorld,
    handleMove: movePlayer,
    handleJoinGame,
    handleCreateCharacter,
    handleStartCataclysm,
  };
};
