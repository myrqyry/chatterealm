import { io, Socket } from 'socket.io-client';
import type { Player, GameWorld, GameStateDelta } from '@chatterealm/shared';
import { applyGameStateDeltas, COMPACT_PLAYER_AVATARS } from '@chatterealm/shared';
import { useGameStore } from '../stores/gameStore';
import { throttledLog, throttledError, throttledWarn } from '../utils/loggingUtils';
import { soundService } from './soundService';
import { isStaticPreviewMode } from '../utils/staticPreview';

export interface PlayerCommand {
  type: 'move' | 'move_to' | 'attack' | 'ability' | 'pickup' | 'use_item' | 'start_cataclysm' | 'loot_nearby' | 'equip_best' | 'heal' | 'toggle_wander' | 'stop_wander' | 'search_nearby' | 'stop_search';
  playerId: string;
  data?: any;
}

export interface CommandResult {
  command: string;
  success: boolean;
  message: string;
  data?: any;
}

export class WebSocketClient {
  private socket: Socket | null = null;
  private isConnected = false;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private hasJoinedGame = false; // Add flag to prevent duplicate joins
  private messageTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    // The OBS entry point and artwork lab do not need the player transport.
    const basePath = import.meta.env.BASE_URL.replace(/\/+$/, '');
    const routePath = typeof window === 'undefined'
      ? '/'
      : (basePath && window.location.pathname.startsWith(basePath)
          ? window.location.pathname.slice(basePath.length)
          : window.location.pathname
        ).replace(/\/+$/, '') || '/';
    if (
      typeof window === 'undefined' ||
      (!['/overlay', '/artwork'].includes(routePath) && !isStaticPreviewMode())
    ) {
      this.connect();
    }
  }

  /**
   * Public connection helper for UI bootstrapping.
   * Keeps transport internals private while letting callers await a connection attempt.
   */
  public async ensureConnected(): Promise<void> {
    if (isStaticPreviewMode()) {
      throw new Error('Live backend unavailable in static preview');
    }

    if (this.socket?.connected || this.isConnected) {
      return;
    }

    if (!this.socket) {
      this.connect();
    }

    await new Promise<void>((resolve, reject) => {
      if (!this.socket) {
        reject(new Error('WebSocket client unavailable'));
        return;
      }

      const timeout = window.setTimeout(() => {
        cleanup();
        reject(new Error('Timed out connecting to WebSocket server'));
      }, 5000);

      const onConnect = () => {
        cleanup();
        resolve();
      };

      const onError = (error: unknown) => {
        cleanup();
        reject(error instanceof Error ? error : new Error(String(error)));
      };

      const cleanup = () => {
        window.clearTimeout(timeout);
        this.socket?.off('connect', onConnect);
        this.socket?.off('connect_error', onError);
      };

      this.socket.once('connect', onConnect);
      this.socket.once('connect_error', onError);
      this.socket.connect();
    });
  }

  // Connection management
  private connect(): void {
    if (isStaticPreviewMode()) {
      return;
    }
    try {
      // Use environment variable for the backend URL
      // Prefer an explicit WebSocket URL if provided, otherwise use the backend URL or connect to same-origin
      const backendUrl = import.meta.env.VITE_WS_URL || import.meta.env.VITE_BACKEND_URL || undefined;
      // Log resolved URL so runtime mismatches (e.g., localhost:3001) are visible in console
      console.debug('[WS] Resolved backend URL:', backendUrl);

      this.socket = io(backendUrl, {
        auth: { [COMPACT_PLAYER_AVATARS]: true },
        autoConnect: true,
        reconnection: true,
        reconnectionDelay: 1000,
        reconnectionAttempts: this.maxReconnectAttempts,
        transports: ['websocket', 'polling'],
        timeout: 5000,
      });

      this.setupEventHandlers();
    } catch (error) {
      throttledError('WS_CONNECT', `Failed to create WebSocket connection: ${error}`);
    }
  }

  private setupEventHandlers(): void {
    if (!this.socket) return;

    // Connection events
    this.socket.on('connect', () => {
      throttledLog('WS_CONNECTED', `Connected to game server - Socket ID: ${this.socket?.id}`);
      this.isConnected = true;
      this.reconnectAttempts = 0;

    });

    this.socket.on('disconnect', (reason) => {
      throttledWarn('WS_DISCONNECTED', `Disconnected from game server: ${reason}`);
      this.isConnected = false;
      this.hasJoinedGame = false;
      useGameStore.getState().setCurrentPlayer(null);
      useGameStore.getState().setGameWorld(null);
      if (reason === 'io server disconnect') {
        // The server intentionally disconnected the socket.
        // It will not automatically reconnect.
        this.socket?.connect();
      }
    });

    this.socket.on('connect_error', (error) => {
      // The error object may be a plain Error or a string; normalize for logging
      const msg = (error && (error.message || error.toString())) || String(error);
      throttledError('WS_CONNECT_ERROR', `Connection error: ${msg}`);
      this.reconnectAttempts++;
      if (this.reconnectAttempts >= this.maxReconnectAttempts) {
        throttledError('WS_MAX_ATTEMPTS', 'Max reconnection attempts reached - giving up');
        useGameStore.getState().setGameMessage('Failed to connect to game server. Please refresh the page.');
      }
    });

    // Game events
  this.socket.on('game_joined', (data: { player: Player; gameWorld: GameWorld }) => {
    throttledLog('GAME_JOINED', `Successfully joined game: ${data.player.displayName}`, true);
    useGameStore.getState().setCurrentPlayer(data.player);
    useGameStore.getState().setGameWorld(data.gameWorld);
    useGameStore.getState().setGameMessage(`Welcome to the game, ${data.player.displayName}!`);
    this.hasJoinedGame = true;
  });    this.socket.on('game_state_delta', (deltas: GameStateDelta[]) => {
      // Handle delta updates by applying them to the current game world
      const gameStore = useGameStore.getState();
      const currentWorld = gameStore.gameWorld;
      if (!currentWorld) return;

      const newWorld = applyGameStateDeltas(currentWorld, deltas);

      // Update the store with the modified world
      gameStore.setGameWorld(newWorld);

      // Update current player if it was affected
      const currentPlayerId = gameStore.currentPlayer?.id;
      if (currentPlayerId) {
        const updatedPlayer = newWorld.players.find(p => p.id === currentPlayerId);
        gameStore.setCurrentPlayer(updatedPlayer ?? null);
      }
    });

    this.socket.on('player_joined', (data: { player: Player }) => {
      throttledLog('PLAYER_JOINED', `${data.player.displayName} joined the game`);
      // The game state update will handle adding the player to the world
    });

    this.socket.on('player_left', (data: { playerId: string; player: Player }) => {
      throttledLog('PLAYER_LEFT', `${data.player?.displayName ?? data.playerId} left the game`);
      // The game state update will handle removing the player from the world
    });

    this.socket.on('command_result', (result: CommandResult) => {
      this.showFeedback(result.success?result.message:'Error: '+result.message);
      try{
        if(!result.success)soundService.playError();
        else if(result.command==='move'||result.command==='move_to')soundService.playMove();
        else if(result.command==='attack')soundService.playAttack();
        else if(['loot_nearby','loot_item','pickup'].includes(result.command))soundService.playPickup();
        else if(result.command==='heal'||result.command==='use_item')soundService.playHeal();
        else soundService.playClick();
      }catch{/* Audio must never interrupt authoritative updates. */}
    });
    this.socket.on('action_failed', (data:{message?:string})=>this.showFeedback(data.message||'Action failed'));
    this.socket.on('rate_limit', (data:{message?:string})=>this.showFeedback(data.message||'Too many commands. Slow down.'));
    this.socket.on('error', (error: { message: string }) => {
      throttledError('SERVER_ERROR', `Server error: ${error.message}`);
      this.showFeedback('Server error: '+error.message);
    });

    // Tarkov-style looting events
    this.socket.on('item_reveal_update', (data: { itemId: string; revealProgress: number }) => {
      throttledLog('ITEM_REVEAL_UPDATE', `Item ${data.itemId} reveal progress: ${data.revealProgress}`);
      // Update item reveal progress in the game world
      const currentWorld = useGameStore.getState().gameWorld;
      if (currentWorld) {
        const item = currentWorld.items.find(i => i.id === data.itemId);
        if (item) {
          item.revealProgress = data.revealProgress;
          useGameStore.getState().setGameWorld({ ...currentWorld });
        }
      }
    });

    this.socket.on('loot_success', (data: { item: any }) => {
      throttledLog('LOOT_SUCCESS', `Successfully looted ${data.item.name}`);
      useGameStore.getState().setGameMessage(`Successfully looted ${data.item.name}!`);
    });

    this.socket.on('loot_failure', (data: { reason: string }) => {
      throttledWarn('LOOT_FAILURE', `Loot failed: ${data.reason}`);
      useGameStore.getState().setGameMessage(`Loot failed: ${data.reason}`);
    });
  }

  private showFeedback(message:string){
    if(this.messageTimer)clearTimeout(this.messageTimer);
    const store=useGameStore.getState();
    store.setGameMessage(message);
    this.messageTimer=setTimeout(()=>store.clearMessage(),3500);
  }

  // Public methods for game actions
  public joinGame(playerData: Partial<Player>): void {
    if (!this.socket || !this.isConnected) {
      throttledError('CLIENT_ERROR', `Cannot join game - socket: ${!!this.socket}, connected: ${this.isConnected}`);
      useGameStore.getState().setGameMessage('Not connected to game server');
      return;
    }

    this.joinGameInternal(playerData);
  }

  // Allow client to explicitly leave the game (remove player from server world)
  public leaveGame(playerId?: string): void {
    if (!this.socket || !this.isConnected) {
      throttledWarn('CLIENT_LEAVE', 'Cannot leave game - not connected');
      return;
    }

    try {
      const pid = playerId || useGameStore.getState().currentPlayer?.id;
      if (!pid) {
        throttledWarn('CLIENT_LEAVE', 'No player id available to leave');
        return;
      }
      this.socket.emit('leave_game', { playerId: pid });
      this.hasJoinedGame=false;
      useGameStore.getState().setCurrentPlayer(null);
      useGameStore.getState().setGameWorld(null);
      // Optionally disconnect socket to fully clear client state
      // this.disconnect();
      throttledLog('CLIENT_LEAVE', `Requested leave for player ${pid}`);
    } catch (err) {
      throttledError('CLIENT_LEAVE_ERROR', `Failed to send leave_game: ${err}`);
    }
  }

  private joinGameInternal(playerData: Partial<Player>): void {
    if (!this.socket) return;

    throttledLog('CLIENT_JOIN', `Joining game with player data`, true);
    this.socket.emit('join_game', playerData);
    this.hasJoinedGame = true;
  }

  public sendPlayerCommand(command: Omit<PlayerCommand, 'playerId'>): void {
    if (isStaticPreviewMode()) {
      useGameStore.getState().setGameMessage('Live commands require running the Chatter Realm backend.');
      return;
    }
    if (!this.socket || !this.isConnected) {
      throttledError('CLIENT_ERROR', `Cannot send command - socket: ${!!this.socket}, connected: ${this.isConnected}`);
      useGameStore.getState().setGameMessage('Not connected to game server');
      return;
    }

    const currentPlayer = useGameStore.getState().currentPlayer;
    if (!currentPlayer) {
      throttledError('CLIENT_ERROR', `No current player found when sending command: ${JSON.stringify(command)}`);
      useGameStore.getState().setGameMessage('No current player found');
      return;
    }

    const fullCommand: PlayerCommand = {
      ...command,
      playerId: currentPlayer.id
    };

    this.socket.emit('player_command', fullCommand);
  }

  // Specific command methods for easier use
  public movePlayer(direction: 'up' | 'down' | 'left' | 'right'): void {
    this.sendPlayerCommand({
      type: 'move',
      data: { direction }
    });
  }

  public moveTo(target: { x: number; y: number }): void {
    this.sendPlayerCommand({
      type: 'move_to',
      data: { target }
    });
  }

  public attackPlayer(targetId: string): void {
    this.sendPlayerCommand({
      type: 'attack',
      data: { targetId }
    });
  }

  public pickupItem(itemId: string): void {
    this.sendPlayerCommand({
      type: 'pickup',
      data: { itemId }
    });
  }

  public useItem(itemId: string): void {
    this.sendPlayerCommand({
      type: 'use_item',
      data: { itemId }
    });
  }

  public startCataclysm(): void {
    this.sendPlayerCommand({
      type: 'start_cataclysm'
    });
  }

  // Tarkov-style looting commands
  public inspectItem(itemId: string): void {
    if (!this.socket || !this.isConnected) {
      throttledError('CLIENT_ERROR', 'Cannot inspect item - not connected');
      useGameStore.getState().setGameMessage('Not connected to game server');
      return;
    }

    const currentPlayer = useGameStore.getState().currentPlayer;
    if (!currentPlayer) {
      throttledError('CLIENT_ERROR', 'No current player found when inspecting item');
      useGameStore.getState().setGameMessage('No current player found');
      return;
    }

    this.socket.emit('inspect_item', itemId);
  }

  public lootItem(itemId: string): void {
    if (!this.socket || !this.isConnected) {
      throttledError('CLIENT_ERROR', 'Cannot loot item - not connected');
      useGameStore.getState().setGameMessage('Not connected to game server');
      return;
    }

    const currentPlayer = useGameStore.getState().currentPlayer;
    if (!currentPlayer) {
      throttledError('CLIENT_ERROR', 'No current player found when looting item');
      useGameStore.getState().setGameMessage('No current player found');
      return;
    }

    this.socket.emit('loot_item', itemId);
  }

  public createNewCharacter(characterData: any): Promise<Player> {
    return new Promise((resolve, reject) => {
      if (!this.socket) {
        return reject(new Error('WebSocket is not connected.'));
      }

      this.socket.emit('create_character', {
        characterData,
        timestamp: Date.now()
      });

      const onCharacterCreated = (response: { success: boolean; player: Player; error?: string }) => {
        cleanup();
        if (response.success) {
          resolve(response.player);
        } else {
          reject(new Error(response.error || 'Failed to create character.'));
        }
      };

      const onError = (error: { message: string }) => {
        cleanup();
        reject(new Error(error.message));
      };

      const cleanup = () => {
        this.socket?.off('character_created', onCharacterCreated);
        this.socket?.off('error', onError);
      }

      this.socket.once('character_created', onCharacterCreated);
      this.socket.once('error', onError);
    });
  }

  // Connection status
  public getConnectionStatus(): boolean {
    return this.isConnected;
  }

  public getReconnectAttempts(): number {
    return this.reconnectAttempts;
  }

  public getSocket(): Socket | null {
    return this.socket;
  }

  // Cleanup
  public disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }

    this.isConnected = false;
  }

  // Singleton pattern
  private static instance: WebSocketClient | null = null;

  public static getInstance(): WebSocketClient {
    if (!WebSocketClient.instance) {
      WebSocketClient.instance = new WebSocketClient();
    }
    return WebSocketClient.instance;
  }
}

// Export singleton instance
export const webSocketClient = WebSocketClient.getInstance();
