import { LiveChatSession } from '../liveChatSession';
import { GameRoom } from '../../models/GameRoom';
import { GAME_CONFIG } from '@chatterealm/shared';
import { roomParticipant } from '../roomParticipant';

test('local session reports provider readiness, ignores retired callbacks and closes on disconnect',async()=>{
 const calls:any[]=[];
 const close=jest.fn();
 const start=jest.fn(async (_env,observer)=>{calls.push(observer);return {close};});
 const session=new LiveChatSession('/tmp/chatbus.mjs',start);
 expect(session.status().state).toBe('disconnected');
 await expect(session.connect('twitch','bad/name')).rejects.toThrow();
 expect(start).not.toHaveBeenCalled();
 await session.connect('twitch','RealmRoom');
 expect(session.status()).toMatchObject({platform:'twitch',channel:'realmroom',state:'connecting'});
 calls[0].onStateChange({platform:'twitch',channel:'realmroom'},'connected');
 expect(session.status().state).toBe('connected');
 calls[0].onCommand();
 expect(session.status().acceptedCommands).toBe(1);
 await session.connect('kick','other');
 expect(close).toHaveBeenCalledTimes(1);
 expect(calls[0].accepting()).toBe(false);
 calls[0].onStateChange({platform:'twitch',channel:'realmroom'},'connected');
 expect(session.status()).toMatchObject({platform:'kick',channel:'other',state:'connecting',acceptedCommands:0});
 session.disconnect();
 calls[1].onCommand();
 expect(session.status().state).toBe('disconnected');
 expect(session.status().acceptedCommands).toBe(0);
});
test('a disconnect during async startup closes the late connection',async()=>{
 let finish!:(value:{close:()=>void})=>void;const close=jest.fn();
 const session=new LiveChatSession('/tmp/chatbus.mjs',()=>new Promise(resolve=>{finish=resolve;}));
 const starting=session.connect('twitch','room');
 session.disconnect();finish({close});await starting;
 expect(close).toHaveBeenCalledTimes(1);
 expect(session.status().state).toBe('disconnected');
});
test('first live participant receives a full exploration period even after idle waiting',async()=>{
 let now=1000000;
 const clock=jest.spyOn(Date,'now').mockImplementation(()=>now);
 try{
  const room=await GameRoom.create('waiting');const world=room.getGameState();
  now+=GAME_CONFIG.cataclysmDuration*2;room.update();
  roomParticipant(room,'chat:fixture','Viewer').action('join');
  expect(world.lastResetTime).toBe(now);
  room.update();expect(world.phase).toBe('exploration');
  expect(world.worldAge).toBe(0);
  now+=GAME_CONFIG.cataclysmDuration;room.update();expect(world.phase).toBe('cataclysm');
 }finally{clock.mockRestore();}
});
