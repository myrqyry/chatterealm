import { create } from 'zustand';
import { devtools } from 'zustand/middleware';

import { CLASS_INFO, PlayerClass, type GameWorld, type Player } from '@chatterealm/shared';

import { webSocketClient } from '../services/webSocketClient';
import { createMockGameWorld } from '../services/worldGeneration/WorldGenerator';
import { useClientStateStore } from './clientStateStore';

export interface CharacterJoinData {
  displayName: string;
  class: Player['class'];
  avatar: string;
}

export interface CharacterCreatePayload {
  id: string;
  name: string;
  emoji: string;
  characterClass: unknown;
  visual: unknown;
  stats: Record<string, number>;
  level: number;
  experience: number;
  resources: Record<string, number>;
  abilities: unknown[];
  inventory: unknown[];
  equipment: Record<string, unknown>;
  position: { x: number; y: number };
  isAlive: boolean;
  spawnTime: number;
  lastActive: number;
}

interface GameState {
  // Realtime/server-authoritative snapshot driven by WebSocket events.
  gameWorld: GameWorld | null;
  currentPlayer: Player | null;
  selectedPlayerId: string | null;

  // Actions
  setGameWorld: (world: GameWorld) => void;
  setCurrentPlayer: (player: Player | null) => void;
  setSelectedPlayerId: (playerId: string | null) => void;
  setGameMessage: (message: string) => void;
  clearMessage: () => void;

  // Realtime command actions
  joinGame: (playerData: Partial<Player>) => void;
  handleJoinGame: (characterData?: CharacterJoinData) => void;
  handleCreateCharacter: (characterData: CharacterCreatePayload) => Promise<void>;
  handleRegenerateWorld: () => void;
  movePlayer: (direction: 'up' | 'down' | 'left' | 'right') => void;
  moveTo: (target: { x: number; y: number }) => void;
  attackPlayer: (targetId: string) => void;
  pickupItem: (itemId: string) => void;
  useItem: (itemId: string) => void;
  startCataclysm: () => void;
  handleStartCataclysm: () => void;

  // Selectors
  getPlayerById: (id: string) => Player | undefined;
  getNearbyPlayers: (radius?: number) => Player[];
  getGameStats: () => { totalPlayers: number; activePlayers: number; worldAge: number };
}

export const useGameStore = create<GameState>()(
  devtools(
    (set, get) => {
      return {
        gameWorld: null,
        currentPlayer: null,
        selectedPlayerId: null,

        joinGame: (playerData) => {
          webSocketClient.joinGame(playerData);
        },

        handleRegenerateWorld: () => {
          // Dev/diagnostic-only world replacement. Real gameplay state stays server authoritative.
          const newWorld = createMockGameWorld();
          set({
            gameWorld: newWorld,
            currentPlayer: newWorld.players[0] ?? null,
          });
          const message = 'Generated a local debug world snapshot.';
          useClientStateStore.getState().setGameMessage(message);
        },

        handleCreateCharacter: async (characterData) => {
          try {
            const newPlayer = await webSocketClient.createNewCharacter(characterData);
            set({ currentPlayer: newPlayer });
          } catch (error) {
            console.error('Failed to create character:', error);
            throw error;
          }
        },

        handleJoinGame: (characterData) => {
          const playerData: Partial<Player> = characterData
            ? {
                id: `player_${Date.now()}`,
                displayName: characterData.displayName,
                class: characterData.class,
                avatar: characterData.avatar,
              }
            : {
                id: `player_${Date.now()}`,
                displayName: 'TestPlayer',
                class: PlayerClass.MOCHI,
                avatar: CLASS_INFO[PlayerClass.MOCHI].emoji,
              };

          webSocketClient.joinGame(playerData);
        },

        handleStartCataclysm: () => {
          get().startCataclysm();
        },

        movePlayer: (direction) => {
          webSocketClient.movePlayer(direction);
        },

        moveTo: (target) => {
          webSocketClient.moveTo(target);
        },

        attackPlayer: (targetId) => {
          webSocketClient.attackPlayer(targetId);
        },

        pickupItem: (itemId) => {
          webSocketClient.pickupItem(itemId);
        },

        useItem: (itemId) => {
          webSocketClient.useItem(itemId);
        },

        startCataclysm: () => {
          webSocketClient.startCataclysm();
        },

        setGameWorld: (world) => set({ gameWorld: world }),
        setCurrentPlayer: (player) => set({ currentPlayer: player }),
        setSelectedPlayerId: (playerId) => set({ selectedPlayerId: playerId }),
        setGameMessage: (message) => {
          useClientStateStore.getState().setGameMessage(message);
        },
        clearMessage: () => {
          useClientStateStore.getState().setGameMessage('');
        },

        getPlayerById: (id) => {
          const state = get();
          return state.gameWorld?.players.find((player) => player.id === id);
        },

        getNearbyPlayers: (radius = 5) => {
          const state = get();
          if (!state.currentPlayer || !state.gameWorld) return [];

          const { x, y } = state.currentPlayer.position;
          return state.gameWorld.players.filter((player) => {
            if (player.id === state.currentPlayer?.id) return false;
            const distance = Math.sqrt(
              Math.pow(player.position.x - x, 2) + Math.pow(player.position.y - y, 2),
            );
            return distance <= radius;
          });
        },

        getGameStats: () => {
          const state = get();
          const totalPlayers = state.gameWorld?.players.length || 0;
          const activePlayers = state.gameWorld?.players.filter((p) => p.connected).length || 0;
          const worldAge = state.gameWorld?.worldAge || 0;
          return { totalPlayers, activePlayers, worldAge };
        },
      };
    },
    {
      name: 'game-store',
    },
  ),
);
