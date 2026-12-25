const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {once}=require('node:events');
const {io}=require('socket.io-client');
const {resolve,isAbsolute}=require('node:path');
const dist=resolve(__dirname,'../dist/backend/src');
const modulePath=process.env.CHATBUS_MODULE;
if(!modulePath||!isAbsolute(modulePath))throw Error('Set CHATBUS_MODULE to the absolute installed Chatbus browser build.');
const {startChatbusLocal}=require(dist+'/services/chatbusLocal');
const {gameService}=require(dist+'/services/GameService');
const {WebSocketServer}=require(dist+'/services/webSocketServer');
const {BiomeType}=require('@chatterealm/shared');
let wire;
class ControlledSocket {
 constructor(url){assert.match(url,/^wss:\/\/irc-ws\.chat\.twitch\.tv/);wire=this;queueMicrotask(()=>this.onopen?.());}
 send(value){if(value.startsWith('JOIN #room'))queueMicrotask(()=>this.frame('@room-id=123 :tmi.twitch.tv ROOMSTATE #room'));}
 frame(line){this.onmessage?.({data:line+'\r\n'});}
 close(){this.closed=true;this.onclose?.();}
}
(async()=>{
 const original=global.WebSocket;
 global.WebSocket=ControlledSocket;
 const http=createServer();let server,chat,client;
 try{
  server=new WebSocketServer(http);http.listen(0,'127.0.0.1');await once(http,'listening');
  chat=await startChatbusLocal({CHATBUS_MODULE:modulePath,CHATBUS_CHANNELS:'twitch:room',NODE_ENV:'development'});
  const world=gameService.getRoom('main_room').getGameState();world.npcs=[];world.buildings=[];for(const row of world.grid)for(const tile of row)tile.type=BiomeType.PLAIN;
  client=io('http://127.0.0.1:'+http.address().port,{transports:['websocket'],reconnection:false});await once(client,'connect');
  const joined=once(client,'game_joined');client.emit('join_game',{id:'local-observer',displayName:'Observer',class:'mochi'});await joined;
  const frame=(id,cmd)=>wire.frame('@id='+id+';room-id=123;user-id=67890;display-name=FixtureViewer;tmi-sent-ts='+Date.now()+' :fixture!fixture@fixture.tmi.twitch.tv PRIVMSG #room :'+cmd);
  const delta=new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('chat viewer not broadcast')),12000);client.on('game_state_delta',ds=>{const p=ds.find(d=>d.type==='players')?.data.find(p=>p.displayName==='FixtureViewer');if(p){clearTimeout(timer);resolve(p);}})});
  frame('join-fixture','!join');const p=await delta;assert.equal(world.players.length,2);const before={...p.position};
  const participant=world.players.find(p=>p.displayName==='FixtureViewer');
  const directions=[['!up',0,-1],['!down',0,1],['!left',-1,0],['!right',1,0]];
  const [cmd,dx,dy]=directions.find(([,dx,dy])=>world.grid[before.y+dy]?.[before.x+dx]&&!world.players.some(p=>p.position.x===before.x+dx&&p.position.y===before.y+dy));
  await new Promise(r=>setTimeout(r,800));frame('move-fixture',cmd);
  assert.deepEqual(participant.position,{x:before.x+dx,y:before.y+dy});
  chat.close();assert.ok(wire.closed);const after={...participant.position};frame('late-fixture','!down');assert.deepEqual(participant.position,after);
  console.log('CHATBUS_WIRE_OK actual installed Chatbus parsed controlled IRC frames; room join, socket broadcast, movement, shutdown verified');
 }finally{chat?.close();client?.disconnect();server?.shutdown();http.close();global.WebSocket=original;}
})().catch(e=>{console.error(e);process.exitCode=1;});
