import { GameRoom } from '../../models/GameRoom';
import { createChatbusGame } from '../chatbusGame';
import { twitchAvatarAssetUrl } from '@chatterealm/shared';

test('join chooses a single Unicode emoji or actual native emote metadata, never chat-supplied URLs',async()=>{
 const room=await GameRoom.create('join-emote');
 const now=Date.now();
 const chat=createChatbusGame(room,{platform:'twitch',channel:'room',clock:()=>now});
 const join=(id:string,text:string,fragments:unknown[]=[])=>
  chat.handle({type:'message',origin:'live',platform:'twitch',channelName:'room',timestamp:now,
    message:{id,platform:'twitch',channelName:'room',timestamp:now,text,fragments,user:{id,platform:'twitch',username:id}}});
 const native={type:'emote',text:'Kappa',emote:{id:'25',provider:'twitch',code:'Kappa',url:'https://static-cdn.jtvnw.net/emoticons/v2/25/static/light/2.0'}};
 expect(join('cat','!join 😺')?.player).not.toBeNull();
 expect(join('kappa','!join Kappa',[{type:'text',text:'!join '},native])?.player).not.toBeNull();
 expect(join('plain','!join')?.player).not.toBeNull();
 expect(join('text','!join Unknown')?.player).not.toBeNull();
 expect(join('url','!join https://example.invalid/image.png')?.player).not.toBeNull();
 expect(join('wrong','!join PogChamp',[native])?.player).not.toBeNull();
 expect(join('many','!join 😺 🐸')?.player).not.toBeNull();
 expect(room.getPlayers().map(p=>p.avatar)).toEqual(['😺','emote:twitch:25','🧸','🧸','🧸','🧸','🧸']);
 expect(twitchAvatarAssetUrl('emote:twitch:25')).toBe('https://static-cdn.jtvnw.net/emoticons/v2/25/static/light/3.0');
 expect(twitchAvatarAssetUrl('emote:twitch:emotesv2_abcd1234')).toContain('/emotesv2_abcd1234/');
 expect(twitchAvatarAssetUrl('emote:twitch:../x')).toBeUndefined();
 expect(twitchAvatarAssetUrl('https://example.invalid/image')).toBeUndefined();
});
