import { useEffect,useState } from 'react';
import { Link,useParams } from 'react-router-dom';
import type { PlayerProfile } from '@chatterealm/shared';
import { webSocketClient } from '../../../services/webSocketClient';
import { isStaticPreviewMode } from '../../../utils/staticPreview';
import PlayerProfileComponent from './PlayerProfile';

export default function PlayerProfileWrapper(){
 const {playerId}=useParams<{playerId:string}>();
 const [profile,setProfile]=useState<PlayerProfile|null>(null);
 const [state,setState]=useState<'loading'|'missing'|'ready'>('loading');
 useEffect(()=>{
  if(isStaticPreviewMode()){
   setProfile(null);setState('missing');
   return;
  }
  let active=true;
  let socket:ReturnType<typeof webSocketClient.getSocket>;
  let timer:ReturnType<typeof setTimeout>;
  const receive=(data:PlayerProfile|null)=>{
    if(!active||data&&data.id!==playerId)return;
    clearTimeout(timer);setProfile(data);setState(data?'ready':'missing');
  };
  setProfile(null);setState('loading');
  timer=setTimeout(()=>{active=false;setState('missing');socket?.off('player_profile',receive);},4500);
  webSocketClient.ensureConnected().then(()=>{
   if(!active)return;
   socket=webSocketClient.getSocket();
   if(!socket){receive(null);return;}
   socket.on('player_profile',receive);socket.emit('get_player_profile',playerId);
  },()=>receive(null));
  return ()=>{active=false;clearTimeout(timer);socket?.off('player_profile',receive);};
 },[playerId]);
 return <div className="p-4 space-y-4">
  <Link to="/spectate" className="underline">Back to realm</Link>
  {state==='loading'?<p role="status">Loading player profile…</p>:state==='missing'?<p role="status">Player profile not found or no longer in the realm.</p>:profile&&<PlayerProfileComponent profile={profile}/>}
 </div>;
}
