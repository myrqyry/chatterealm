import { COMPACT_PLAYER_AVATARS, STREAM_EVENT_CHANNEL, sanitizeAvatarPayload } from '@chatterealm/shared';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { Server as HTTPServer } from 'http';
import { Player as PlayerData, GameWorld, PlayerClass, JoinGameData, SocketEvents } from '@chatterealm/shared';
import { CharacterHandler } from '../handlers/CharacterHandler';
import { RateLimiter } from './RateLimiter';
import { executeBrowserAction } from './actionRegistry';

export interface ClientData {
  playerId: string;
  socketId: string;
  connectedAt: number;
}

export interface PlayerCommand {
  type: 'move' | 'move_to' | 'attack' | 'ability' | 'pickup' | 'use_item' | 'start_cataclysm' | 'loot_item' | 'inspect_item' | 'loot_nearby' | 'equip_best' | 'heal' | 'toggle_wander' | 'stop_wander' | 'search_nearby' | 'stop_search';
  playerId: string;
  data?: unknown;
}

// The QueuedCommand interface is no longer needed with the simplified authentication logic.

import { gameService } from './GameService';
import { GameStateManager } from './gameStateManager';
import { Player } from '../models/Player';
import type { GameRoom } from '../models/GameRoom';
import { PlayerAvatarDeltas } from './PlayerAvatarDeltas';

// Central socket room name used across this module
const SOCKET_MAIN_ROOM = 'main_room';
const COMPACT_AVATAR_ROOM = 'main_room:compact-avatars';

export class WebSocketServer {
  private io: SocketIOServer;
  private characterHandler: CharacterHandler;
  private connectedClients: Map<string, ClientData> = new Map();
  private playerSockets: Map<string, string> = new Map();
  private resumeTokens: Map<string, { token: string; expiresAt: number }> = new Map(); // playerId -> socketId
  private pendingJoins = new Set<string>();
  private avatarDeltas = new PlayerAvatarDeltas();
  private joiningSockets = new Set<string>();
  private gameLoopInterval: NodeJS.Timeout | null = null;
  private isGameLoopRunning: boolean = false;
  private cleanupInterval: NodeJS.Timeout | null = null; // Add cleanup interval for stale entries
  private rateLimiter: RateLimiter;
  private currentInterval: number = 1000; // Add this line
  private gameLoopStats = {
    totalUpdates: 0,
    lastUpdateTime: 0,
    averageUpdateTime: 0,
    errorCount: 0
  };
  private gameStateManager: GameStateManager | undefined;

  constructor(httpServer: HTTPServer, gameStateManager?: GameStateManager, localOrigin?: string) {
    this.gameStateManager = gameStateManager;
    // Initialize Socket.IO server with CORS configuration
    this.io = new SocketIOServer(httpServer, {
      cors: {
        origin: (origin, callback) => {
          const allowedOrigins = process.env.NODE_ENV === 'production'
            ? ['https://chatterrealm.com', 'https://www.chatterrealm.com']
            : ['http://localhost:3000', 'http://localhost:5173', 'http://127.0.0.1:3000', 'http://127.0.0.1:5173'];

          if (process.env.NODE_ENV !== 'production' && localOrigin && /^http:\/\/127\.0\.0\.1:[0-9]+$/.test(localOrigin)) allowedOrigins.push(localOrigin);
          if (!origin || allowedOrigins.includes(origin)) {
            callback(null, true);
          } else {
            callback(new Error('Not allowed by CORS'));
          }
        },
        methods: ["GET", "POST"],
        credentials: true
      },
      pingTimeout: 60000,
      pingInterval: 25000
    });

    this.characterHandler = new CharacterHandler(this.io);
    this.rateLimiter = new RateLimiter({ maxEvents: 20, windowMs: 1000 });
    this.setupEventHandlers();
    this.setupSpectatorNamespace();
    this.startGameLoop();
    this.startCleanupInterval(); // Start periodic stale client cleanup
  }

  public getIO(): SocketIOServer {
    return this.io;
  }

  private async joinWorldStream(socket: Socket): Promise<void> {
    await socket.join(SOCKET_MAIN_ROOM);
    if (socket.connected && socket.handshake.auth[COMPACT_PLAYER_AVATARS] === true) {
      await socket.join(COMPACT_AVATAR_ROOM);
    }
  }

  // Dedicated read-only namespace. Never registers a character or player
  // command handler. Joining an empty realm must not start a survival round.
  private setupSpectatorNamespace(): void {
    const spectators = this.io.of('/spectate');
    spectators.on('connection', async socket => {
      try {
        const room = await gameService.createRoom(SOCKET_MAIN_ROOM);
        if (!socket.connected) return;
        await this.joinWorldStream(socket);
        if (socket.connected) {socket.emit('world_snapshot', room.getGameState());this.wakeGameLoop();}
      } catch {
        socket.emit('spectator_error', { message: 'Realm unavailable' });
        socket.disconnect();
      }
    });
  }

  private setupEventHandlers(): void {
    this.io.on('connection', (socket: Socket) => {
      console.log(`[CONNECTION] Client connected: ${socket.id}`);
      console.log(`[CONNECTION] Current connectedClients count: ${this.connectedClients.size}`);
      console.log(`[CONNECTION] Current playerSockets count: ${this.playerSockets.size}`);
      console.log(`[CONNECTION] ConnectedClients keys: [${Array.from(this.connectedClients.keys()).join(', ')}]`);

      // Handle player join
      socket.on(SocketEvents.JOIN_GAME, (playerData: JoinGameData) => {
        console.log(`[JOIN_GAME_RECEIVED] Socket ${socket.id} attempting to join with data:`, playerData);
        this.handlePlayerJoin(socket, playerData);
      });

      // Handle character creation
      socket.on('create_character', (data: any) => {
        this.characterHandler.handleCreateCharacter(socket, data);
      });

      // Handle explicit leave requests from clients
      socket.on('leave_game', (data: { playerId?: string } | undefined) => {
        try {
          const pid = this.connectedClients.get(socket.id)?.playerId;
          if (!pid) {
            console.warn(`[LEAVE_GAME] No playerId provided and no mapping found for socket ${socket.id}`);
            return;
          }

          console.log(`[LEAVE_GAME] Received leave request for player ${pid} from socket ${socket.id}`);
          const roomId = 'main_room';
          const room = gameService.getRoom(roomId);
          if(room) {
            room.removePlayer(pid);
          }

          this.io.to(roomId).emit('player_left', { playerId: pid });
          socket.data.isAuthenticated = false;
          this.broadcastGameDeltas();


          // Clean up client tracking maps
          this.connectedClients.delete(socket.id);
          if (this.playerSockets.get(pid) === socket.id) this.playerSockets.delete(pid);
        } catch (err) {
          console.error('[LEAVE_GAME] Error handling leave_game:', err);
        }
      });

      // Handle player commands
      socket.on(SocketEvents.PLAYER_COMMAND, (command: PlayerCommand) => {
        console.log(`[COMMAND_RECEIVED] Socket ${socket.id} sent command:`, command.type);
        console.log(`[COMMAND_RECEIVED] Socket in connectedClients: ${this.connectedClients.has(socket.id)}`);
        this.handlePlayerCommand(socket, command);
      });

      // Tarkov-style looting commands
      socket.on('inspect_item', (itemId: string) => {
        const clientData = this.connectedClients.get(socket.id);
        if (clientData) {
          this.handlePlayerCommand(socket, {
            type: 'inspect_item',
            playerId: clientData.playerId,
            data: { itemId },
          });
        }
      });

      socket.on('loot_item', (itemId: string) => {
        const clientData = this.connectedClients.get(socket.id);
        if (clientData) {
          this.handlePlayerCommand(socket, {
            type: 'loot_item',
            playerId: clientData.playerId,
            data: { itemId },
          });
        }
      });

      // Handle client disconnect
      socket.on('disconnect', () => {
        this.handlePlayerDisconnect(socket);
      });

      // Handle connection errors
      socket.on('error', (error) => {
        console.error(`Socket error for ${socket.id}:`, error);
        this.handlePlayerDisconnect(socket);
      });

      socket.on('resume_game', (payload: { playerId?: string; resumeToken?: string }) => {
        const playerId = typeof payload?.playerId === 'string' ? payload.playerId : '';
        const token = typeof payload?.resumeToken === 'string' ? payload.resumeToken : '';
        const entry = this.resumeTokens.get(playerId);
        if (!entry || entry.token !== token || entry.expiresAt < Date.now()) {
          socket.emit('error', { message: 'Resume token expired or invalid' });
          return;
        }
        const room = gameService.getRoom(SOCKET_MAIN_ROOM);
        const player = room?.getPlayers().find(p => p.id === playerId);
        if (!room || !player) {
          this.resumeTokens.delete(playerId);
          socket.emit('error', { message: 'Player session no longer available' });
          return;
        }
        this.resumeTokens.delete(playerId);
        player.connected = true;
        player.lastActive = Date.now();
        socket.data.playerId = playerId;
        socket.data.isAuthenticated = true;
        socket.join(SOCKET_MAIN_ROOM);
        this.connectedClients.set(socket.id, { socketId: socket.id, playerId, connectedAt: Date.now() });
        this.playerSockets.set(playerId, socket.id);
        socket.emit('game_joined', { playerId, player, gameState: room.getGameState(), resumeToken: token });
      });

      socket.on('get_player_profile', (playerId: string) => {
        const room = gameService.getRoom('main_room');
        if (room) {
          const profile = room.getPlayerProfile(playerId);
          socket.emit('player_profile', profile);
        } else socket.emit('player_profile',null);
      });
    });
  }

  private sanitizeJoinData(playerData: unknown): JoinGameData | null {
    if (!playerData || typeof playerData !== 'object') return null;
    const raw = playerData as Record<string, unknown>;
    if (typeof raw.id !== 'string' || !raw.id || raw.id.length > 128) return null;
    const position = raw.position && typeof raw.position === 'object'
      ? raw.position as Record<string, unknown> : null;
    const displayName = typeof raw.displayName === 'string' && raw.displayName.trim()
      ? raw.displayName.trim().slice(0, 64) : 'Anonymous';
    const playerClass = Object.values(PlayerClass).includes(raw.class as PlayerClass)
      ? raw.class as PlayerClass : PlayerClass.MOCHI;
    return {
      id: raw.id,
      displayName,
      class: playerClass,
      ...(typeof raw.avatar === 'string' && raw.avatar.length <= 512000
        ? { avatar: sanitizeAvatarPayload(raw.avatar) } : {}),
      ...(position && typeof position.x === 'number' && Number.isInteger(position.x) &&
        typeof position.y === 'number' && Number.isInteger(position.y)
        ? { position: { x: position.x, y: position.y } } : {})
    };
  }

  private async handlePlayerJoin(socket: Socket, playerData: JoinGameData): Promise<void> {
    const sanitized = this.sanitizeJoinData(playerData);
    if (!sanitized) {
      socket.emit('error', { message: 'Invalid join data' });
      return;
    }
    if (!socket.connected) return;
    if (this.connectedClients.has(socket.id)) {
      socket.emit('error', { message: 'Socket has already joined a player' });
      return;
    }
    if (this.joiningSockets.has(socket.id) || this.pendingJoins.has(sanitized.id)) {
      socket.emit('error', { message: 'Join already in progress' });
      return;
    }
    this.joiningSockets.add(socket.id);
    this.pendingJoins.add(sanitized.id);
    try {
      // Step 1: Validate - prevent duplicate joins atomically
      const existingSocketId = this.playerSockets.get(sanitized.id);
      if (existingSocketId) {
        const existingSocket = this.io.sockets.sockets.get(existingSocketId);
        if (existingSocket && existingSocket.connected) {
          socket.emit('error', { message: 'Player already connected from another session' });
          return;
        }
        // Clean up stale mapping if socket is disconnected
        this.cleanupPlayerSession(sanitized.id, existingSocketId);
      }

      console.log(`[JOIN_START] Processing join for socket ${socket.id} with player data:`, sanitized);

      // Step 2: Create player and join room
      const room = await gameService.createRoom(SOCKET_MAIN_ROOM);
      if (!room) {
        socket.emit('error', { message: 'Failed to join room' });
        return;
      }
      if (!socket.connected) return;
      const existingPlayer = room.getPlayers().find(p => p.id === sanitized.id);
      if (existingPlayer && existingPlayer.connected) {
        socket.emit('error', { message: 'Player is already in the realm' });
        return;
      }
      if (existingPlayer && !existingPlayer.connected) {
        existingPlayer.connected = true;
        existingPlayer.lastActive = Date.now();
        this.resumeTokens.delete(sanitized.id);
        socket.data.playerId = sanitized.id;
        socket.data.isAuthenticated = true;
        socket.join(SOCKET_MAIN_ROOM);
        this.connectedClients.set(socket.id, { socketId: socket.id, playerId: sanitized.id, connectedAt: Date.now() });
        this.playerSockets.set(sanitized.id, socket.id);
        socket.emit('game_joined', { playerId: sanitized.id, player: existingPlayer, gameState: room.getGameState() });
        return;
      }
      const player = new Player(sanitized);
      const joinedRoom = await gameService.joinRoom(SOCKET_MAIN_ROOM, player.getData());

      // Step 3: Get authoritative player instance from room
      const addedPlayer = joinedRoom.getPlayers().find(p => p.id === sanitized.id);
      if (!addedPlayer) {
        joinedRoom.removePlayer(sanitized.id);
        socket.emit('error', { message: 'Failed to join room - internal error' });
        return;
      }
      if (!socket.connected) {
        joinedRoom.removePlayer(addedPlayer.id);
        return;
      }

      // Step 4: Join socket rooms and register session atomically
      await socket.join(`player_${addedPlayer.id}`);
      await this.joinWorldStream(socket);
      if (!socket.connected) {
        joinedRoom.removePlayer(addedPlayer.id);
        return;
      }
      this.registerPlayerSession(socket.id, addedPlayer.id);

      // Set socket data for command handling
      socket.data.isAuthenticated = true;
      delete socket.data.isAuthenticating;

      // Process any queued commands
      if (socket.data.commandQueue && socket.data.commandQueue.length > 0) {
        socket.data.commandQueue.forEach((queuedCommand: PlayerCommand) => {
          this.handlePlayerCommand(socket, queuedCommand);
        });
        socket.data.commandQueue = [];
      }

      // Send success response with initial game state using authoritative player
      socket.emit(SocketEvents.GAME_JOINED, {
        player: addedPlayer,
        gameWorld: joinedRoom.getGameState(),
      });

      socket.emit('join_acknowledged', { status: 'success' });

      this.io.to(SOCKET_MAIN_ROOM).emit(SocketEvents.PLAYER_JOINED, { player: addedPlayer });
      this.broadcastGameDeltas();

      console.log(`✅ Player ${addedPlayer.displayName} joined successfully (socket: ${socket.id})`);
    } catch (error) {
      console.error('Join error:', error);
      socket.emit('error', { message: 'Failed to join game' });
    } finally {
      this.joiningSockets.delete(socket.id);
      this.pendingJoins.delete(sanitized.id);
    }
  }

  // Helper: Atomic session registration
  private registerPlayerSession(socketId: string, playerId: string): void {
    const clientData: ClientData = {
      playerId,
      socketId,
      connectedAt: Date.now()
    };

    this.connectedClients.set(socketId, clientData);
    this.playerSockets.set(playerId, socketId);
  }

  // Helper: Clean up stale session
  private cleanupPlayerSession(playerId: string, socketId: string): void {
    this.connectedClients.delete(socketId);
    // Only delete from playerSockets if it matches the socketId being cleaned up
    if (this.playerSockets.get(playerId) === socketId) {
      this.playerSockets.delete(playerId);
    }
    console.log(`🧹 Cleaned up session for player ${playerId}`);
  }

  private handlePlayerCommand(socket: Socket, command: PlayerCommand): void {
    if (this.rateLimiter.isRateLimited(socket.id)) {
      socket.emit('rate_limit', { message: 'Too many commands. Please slow down.' });
      return;
    }
    if (socket.data.isAuthenticated) {
      // Proceed to process the command
    } else if (socket.data.isAuthenticating) {
      if (!socket.data.commandQueue) socket.data.commandQueue = [];
      socket.data.commandQueue.push(command);
      return;
    } else {
      socket.emit('error', { message: 'Not authenticated' });
      return;
    }

    try {
      const clientData = this.connectedClients.get(socket.id);
      if (!clientData) {
        console.error(`[AUTH_ERROR] Not authenticated - socket ${socket.id} not found in connectedClients`);
        console.error(`[AUTH_ERROR] Connected clients: ${Array.from(this.connectedClients.keys()).join(', ')}`);
        console.error(`[AUTH_ERROR] Player sockets: ${Array.from(this.playerSockets.entries()).map(([pid, sid]) => `${pid}:${sid}`).join(', ')}`);
        // If connectedClients is missing the current socket, it's a critical authentication failure.
        // Aggressively clean up potential orphaned playerSockets mapping to prevent future errors for this state.
        let cleanedOrphanedPlayerSockets = false;
        for (const [playerId, storedSocketId] of this.playerSockets.entries()) {
          if (storedSocketId === socket.id) {
            console.warn(`[AUTH_CLEANUP] Found and removing orphaned playerSockets entry for playerId: ${playerId}, socketId: ${socket.id}.`);
            this.playerSockets.delete(playerId);
            cleanedOrphanedPlayerSockets = true;
          }
        }

        if (cleanedOrphanedPlayerSockets) {
            console.log(`[AUTH_CLEANUP_SUCCESS] Inconsistent playerSockets entry(ies) found and cleaned up for socket ${socket.id}.`);
        } else {
            console.warn(`[AUTH_CLEANUP_NONE] No orphaned playerSockets entries found for socket ${socket.id}, but clientData was missing.`);
        }

        socket.emit('error', { message: 'Not authenticated' });
        return;
      }

      const room = gameService.getRoom('main_room');
      if (!room) {
        socket.emit('error', { message: 'Game room not found.' });
        return;
      }

      const { type, data } = command;
      const playerId = clientData.playerId;
      const result = executeBrowserAction(room,playerId,type,data);

      if (result) {
        socket.emit(SocketEvents.COMMAND_RESULT,{command:type,success:Boolean(result?.success),message:result?.message||'Action completed'});
        this.broadcastGameDeltas();
      } else {
        socket.emit('error', { message: `Unknown command type: ${type}` });
      }

    } catch (error) {
      console.error('Error handling player command:', error);
      socket.emit('error', { message: 'Command execution failed' });
    }
  }


  private handlePlayerDisconnect(socket: Socket): void {
    this.rateLimiter.cleanup(socket.id);

    const clientData = this.connectedClients.get(socket.id);
    if (!clientData) {
      console.log(`⚠️ Disconnect from unregistered socket ${socket.id}`);
      return;
    }

    try {
      // Remove player from game room
      const room = gameService.getRoom('main_room');
      if (room) {
        const existing = room.getPlayers().find(p => p.id === clientData.playerId);
        if (existing) {
          existing.connected = false;
          existing.lastActive = Date.now();
          this.resumeTokens.set(clientData.playerId, {
            token: `${clientData.playerId}:${Date.now().toString(36)}`,
            expiresAt: Date.now() + 15000,
          });
          this.io.to('main_room').emit(SocketEvents.PLAYER_DISCONNECTED, {
            playerId: clientData.playerId,
            player: existing,
          });
        }
      }

      // Clean up session
      this.cleanupPlayerSession(clientData.playerId, socket.id);

      console.log(`👋 Player ${clientData.playerId} disconnected cleanly`);
    } catch (error) {
      console.error('Error handling player disconnect:', error);
    }
  }

  // Broadcast only deltas (state changes)
  public broadcastGameDeltas(): void {
    try {
      const room = gameService.getRoom('main_room');
      if (room) {
        if(room.getPlayers().length>0)this.wakeGameLoop();
        const deltas = room.getGameStateDelta();
        // Only broadcast if there are actual changes
        if (Array.isArray(deltas) && deltas.length > 0) {
          const compact = this.avatarDeltas.compact(deltas);
          if (compact === deltas) {
            this.io.to(SOCKET_MAIN_ROOM).emit('game_state_delta', deltas);
            this.io.of('/spectate').to(SOCKET_MAIN_ROOM).emit('game_state_delta', deltas);
          } else {
            this.io.to(SOCKET_MAIN_ROOM).except(COMPACT_AVATAR_ROOM).emit('game_state_delta', deltas);
            this.io.of('/spectate').to(SOCKET_MAIN_ROOM).except(COMPACT_AVATAR_ROOM).emit('game_state_delta', deltas);
            this.io.to(COMPACT_AVATAR_ROOM).emit('game_state_delta', compact);
            this.io.of('/spectate').to(COMPACT_AVATAR_ROOM).emit('game_state_delta', compact);
          }
        }
        const feed = room.drainStreamEvents();
        if (feed.length > 0) this.io.of('/spectate').to(SOCKET_MAIN_ROOM).emit(STREAM_EVENT_CHANNEL, feed);
      }
    } catch (error) {
      console.error('Error broadcasting game deltas:', error);
    }
  }

  private wakeGameLoop():void {
    if(this.isGameLoopRunning && this.currentInterval===10000)this.adjustGameLoopInterval(2000);
  }

  private startGameLoop(): void {
    console.log('🎮 Starting game loop...');
    this.isGameLoopRunning = true;
    this.gameLoopInterval = setInterval(() => this.executeGameLoop(), this.currentInterval);
    console.log(`✅ Game loop started successfully with interval: ${this.currentInterval}ms`);
  }

  private adjustGameLoopInterval(newInterval: number): void {
    if (this.currentInterval !== newInterval) {
      console.log(`🔄 Adjusting game loop interval: ${this.currentInterval}ms → ${newInterval}ms`);
      this.currentInterval = newInterval;
      this.restartGameLoop();
    }
  }

  private restartGameLoop(): void {
    if (this.gameLoopInterval) {
      clearInterval(this.gameLoopInterval);
    }

    this.gameLoopInterval = setInterval(() => {
      this.executeGameLoop();
    }, this.currentInterval);
  }

  private executeGameLoop(): void {
    const startTime = Date.now();

    try {
      const room = gameService.getRoom('main_room');
      const playerCount = Math.max(this.getPlayerCount(), room?.getPlayers().length ?? 0);

      // 🔥 KEY FIX: Dynamic interval adjustment
      if (playerCount === 0 && this.io.of('/spectate').sockets.size === 0 && (!room || room.getGameState().phase === 'exploration')) {
        this.adjustGameLoopInterval(10000); // 10 seconds when empty
        this.cleanupGameState();
        const updateTime = Date.now() - startTime;
        this.updateGameLoopStats(updateTime);
        return;
      } else if (playerCount < 10) {
        this.adjustGameLoopInterval(2000); // 2 seconds for small groups
      } else {
        this.adjustGameLoopInterval(1000); // 1 second for active games
      }

      if (room) {
        room.update();
      }

      this.broadcastGameDeltas();

      const updateTime = Date.now() - startTime;
      this.updateGameLoopStats(updateTime);

      // Performance monitoring
      if (this.gameLoopStats.totalUpdates % 60 === 0) {
        this.logGameLoopStats();

        // Proactive memory cleanup
        this.performMemoryCleanup();
      }
    } catch (error) {
      this.handleGameLoopError(error as Error);
    }
  }

  private performMemoryCleanup(): void {
    // Force garbage collection in development
    if (process.env.NODE_ENV === 'development' && global.gc) {
      global.gc();
    }

    // Clean up stale game state
    const room = gameService.getRoom('main_room');
    if (room && typeof room.cleanup === 'function') {
      room.cleanup();
    }
  }

  private handleGameLoopError(error: Error): void {
    this.gameLoopStats.errorCount++;
    console.error('❌ Error in game loop execution:', error);

    // Exponential backoff for error recovery
    const errorBackoff = Math.min(this.gameLoopStats.errorCount * 1000, 10000);
    this.adjustGameLoopInterval(this.currentInterval + errorBackoff);
  }

  private cleanupGameState(): void {
    // Add game state cleanup logic here
    const room = gameService.getRoom('main_room');
    if (room) {
      room.cleanup(); // Implement this method in GameService
    }
  }

  private updateGameLoopStats(updateTime: number): void {
    this.gameLoopStats.totalUpdates++;
    this.gameLoopStats.lastUpdateTime = Date.now();

    // Calculate rolling average update time
    const alpha = 0.1; // Smoothing factor
    this.gameLoopStats.averageUpdateTime =
      this.gameLoopStats.averageUpdateTime * (1 - alpha) + updateTime * alpha;
  }

  private logGameLoopStats(): void {
    console.log('📊 Game Loop Performance Stats:', {
      totalUpdates: this.gameLoopStats.totalUpdates,
      averageUpdateTime: `${this.gameLoopStats.averageUpdateTime.toFixed(2)}ms`,
      errorCount: this.gameLoopStats.errorCount,
      activePlayers: this.getPlayerCount(),
      lastUpdate: new Date(this.gameLoopStats.lastUpdateTime).toISOString()
    });
  }

  private stopGameLoop(): void {
    if (this.gameLoopInterval) {
      clearInterval(this.gameLoopInterval);
      this.gameLoopInterval = null;
      this.isGameLoopRunning = false;
    }
  }

  // Periodic cleanup of stale ClientData entries to prevent memory leaks
  private startCleanupInterval(): void {
    if (this.cleanupInterval) return; // already started
    console.log('🧹 Starting stale client cleanup interval...');

    // Run cleanup every 30 seconds
    this.cleanupInterval = setInterval(() => {
      this.cleanupStaleClientData();
    }, 30000);

    console.log('✅ Stale client cleanup started successfully');
  }

  private stopCleanupInterval(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
  }

  private cleanupStaleClientData(): void {
    const staleSockets = new Set<string>();

    // First pass: identify stale sockets
    this.connectedClients.forEach((clientData, socketId) => {
      if (!this.io.sockets.sockets.has(socketId)) {
        staleSockets.add(socketId);
      }
    });

    // Second pass: batch cleanup
    if (staleSockets.size > 0) {
      staleSockets.forEach(socketId => {
        const clientData = this.connectedClients.get(socketId);
        if (clientData) {
          this.connectedClients.delete(socketId);
          // Use atomic operation to prevent race conditions
          if (this.playerSockets.get(clientData.playerId) === socketId) {
            this.playerSockets.delete(clientData.playerId);
          }
        }
      });

      console.log(`[CLEANUP] Removed ${staleSockets.size} stale connections`);
    }
  }

  // Periodic cleanup of stale ClientData entries to prevent memory leaks

  // Public methods for external access
  public getConnectedClients(): ClientData[] {
    return Array.from(this.connectedClients.values());
  }

  public getPlayerCount(): number {
    return this.connectedClients.size;
  }

  public getGameLoopStats() {
    return this.gameLoopStats;
  }

  public validateEnvironment() {
    if (!process.env.NODE_ENV) {
      throw new Error('NODE_ENV is not defined.');
    }
  }

  public isPlayerOnline(playerId: string): boolean {
    return this.playerSockets.has(playerId);
  }

  public sendToPlayer(playerId: string, event: string, data: any): void {
    const socketId = this.playerSockets.get(playerId);
    if (socketId) {
      this.io.to(socketId).emit(event, data);
    }
  }

  public broadcast(event: string, data: any): void {
    this.io.to(SOCKET_MAIN_ROOM).emit(event, data);
  }

  // Graceful shutdown
  public shutdown(): void {
    console.log('Shutting down WebSocket server...');

    // Stop the game loop first
    this.stopGameLoop();

    // Stop cleanup interval
    this.stopCleanupInterval();

    // Disconnect all clients
    this.io.of('/spectate').disconnectSockets(true);
    this.io.disconnectSockets(true);

    // Clear tracking maps
    this.connectedClients.clear();
    this.playerSockets.clear();

    console.log('✅ WebSocket server shutdown complete');
  }
}
