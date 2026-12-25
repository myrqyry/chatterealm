import { WebSocketServer } from '../services/webSocketServer';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { io } from 'socket.io-client';
import { AddressInfo } from 'node:net';
import { PlayerClass } from '@chatterealm/shared';

test('an immediate command after game_joined is processed by the registered session',async()=>{
 const http=createServer(), server=new WebSocketServer(http);
 http.listen(0,'127.0.0.1');await once(http,'listening');
 const socket=io('http://127.0.0.1:'+(http.address() as AddressInfo).port,{autoConnect:false,reconnection:false,transports:['websocket']});
 try{
  const result=await new Promise<{success:boolean;message:string}>((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Expected a command result immediately after joining')),4000);
   socket.once('connect_error',error=>{clearTimeout(timer);reject(error);});
   socket.once('error',error=>{clearTimeout(timer);reject(Error(error.message));});
   socket.once('command_result',response=>{clearTimeout(timer);resolve(response);});
   socket.once('connect',()=>socket.emit('join_game',{id:'auth-fixture',displayName:'TestPlayer',class:PlayerClass.MOCHI}));
   socket.once('game_joined',data=>socket.emit('player_command',{
    type:'move',playerId:data.player.id,data:{position:{x:0,y:-1}}
   }));
   socket.connect();
  });
  // An out-of-bounds move must fail validation, not authentication or timeout.
  expect(result).toMatchObject({success:false,message:'Invalid position'});
 }finally{socket.disconnect();server.shutdown();await new Promise<void>(resolve=>http.close(()=>resolve()));}
},10000);
