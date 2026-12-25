import { createServer } from 'node:http';
import { AddressInfo } from 'node:net';
import { once } from 'node:events';
import { io, Socket } from 'socket.io-client';
import { applyGameStateDeltas, type GameStateDelta, type GameWorld } from '@chatterealm/shared';
import { WebSocketServer } from '../webSocketServer';
import { gameService } from '../GameService';
import { createMockPlayer } from '../../testUtils/mockGameWorld';

test('spectators receive a snapshot and live updates without occupying the player roster', async () => {
  const http = createServer();
  const server = new WebSocketServer(http);
  const clients: Socket[] = [];
  try {
    http.listen(0,'127.0.0.1'); await once(http,'listening');
    const url='http://127.0.0.1:'+(http.address() as AddressInfo).port+'/spectate';
    const watch=async()=>{
      const socket=io(url,{autoConnect:false,forceNew:true,reconnection:false,transports:['websocket']});
      clients.push(socket);
      const snapshot=new Promise<GameWorld>((resolve,reject)=>{
        socket.once('connect_error',reject);
        socket.once('world_snapshot',resolve);
      });
      socket.connect();
      return {socket, world:await snapshot};
    };
    const [a,b]=await Promise.all([watch(),watch()]);
    const room=gameService.getRoom('main_room')!;
    expect(a.world).toEqual(b.world);
    expect(room.getPlayers()).toHaveLength(0);
    expect(server.getPlayerCount()).toBe(0);
    const updates=[a,b].map(w=>new Promise<void>(resolve=>w.socket.once('game_state_delta',(d:GameStateDelta[])=>{
      w.world=applyGameStateDeltas(w.world,d);resolve();
    })));
    room.addPlayer(createMockPlayer('chat-viewer','Chat viewer',room.getGameState().cataclysmCircle.center));
    server.broadcastGameDeltas();
    await Promise.all(updates);
    expect(a.world.players.map(p=>p.id)).toEqual(['chat-viewer']);
    expect(b.world.players).toEqual(a.world.players);
    a.socket.disconnect();
    room.removePlayer('chat-viewer');
    server.broadcastGameDeltas();
    const c=await watch();
    expect(c.world.players).toHaveLength(0);
    expect(c.world.grid).toEqual(room.getGameState().grid);
    expect(server.getPlayerCount()).toBe(0);
  } finally {
    clients.forEach(s=>s.disconnect());
    server.shutdown();
    await new Promise<void>(resolve=>http.close(()=>resolve()));
  }
}, 10000);
