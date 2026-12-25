import { lazy, Suspense, useState, useEffect } from 'react';
import type { PlayerClass } from '@chatterealm/shared';
import GameCanvas from '../GameCanvas';
import CharacterBuilder from '../CharacterBuilder';
import { MaterialButton } from '../index';
import { useGameStore } from '../../stores/gameStore';
import { useClientStateStore } from '../../stores/clientStateStore';
import { webSocketClient } from '../../services/webSocketClient';
import { isStaticPreviewMode } from '../../utils/staticPreview';

const StaticShowcase = lazy(() => import('./StaticShowcase'));

export default function PlayLayout(){
 const staticPreview = isStaticPreviewMode();
 const {gameWorld,currentPlayer,handleJoinGame}=useGameStore();
 const message=useClientStateStore(s=>s.gameMessage);
 const showMapGuide=useClientStateStore(s=>s.unifiedSettings.game.tutorialEnabled&&!s.mapGuideDismissed);
 const dismissMapGuide=useClientStateStore(s=>s.dismissMapGuide);
 const [builder,setBuilder]=useState(false);
 const [connection,setConnection]=useState<'connecting'|'ready'|'failed'>('connecting');
 const [attempt,setAttempt]=useState(0);
 const [joining,setJoining]=useState(false);
 useEffect(()=>{
  if(staticPreview)return;
  let active=true;setConnection('connecting');
  webSocketClient.ensureConnected().then(()=>{if(active)setConnection('ready');},()=>{if(active)setConnection('failed');});
  return ()=>{active=false;};
 },[attempt,staticPreview]);
 useEffect(()=>{
  if(!joining)return;
  if(currentPlayer&&gameWorld){setJoining(false);return;}
  const timer=setTimeout(()=>setJoining(false),5000);
  return ()=>clearTimeout(timer);
 },[joining,currentPlayer,gameWorld]);
 if(staticPreview){
  return <Suspense fallback={<div className="p-6 text-sm text-text-secondary">Loading preview…</div>}><StaticShowcase/></Suspense>;
 }
 const join=(data:{displayName:string;class:PlayerClass;avatar:string})=>{
  setBuilder(false);setJoining(true);handleJoinGame(data);
 };
 if(currentPlayer&&gameWorld)return <div className="flex h-full min-h-0 w-full min-w-0 flex-col">
  {showMapGuide&&<aside aria-label="Map controls" className="flex shrink-0 items-center justify-between gap-3 border-b border-outline bg-surface px-3 py-1 text-sm">
   <p>Click to move or search. Focus the map to move with WASD or arrow keys.</p>
   <button type="button" onClick={dismissMapGuide} className="shrink-0 rounded-full px-3 py-1 text-primary hover:bg-primary/10">Got it</button>
  </aside>}
  <div className="min-h-0 flex-1"><GameCanvas/></div>
 </div>;
 return <div className="min-h-full flex flex-col items-center justify-center gap-5 p-6 text-center">
   <h1 className="text-3xl font-bold title-font">Chatter Realm</h1>
   <p className="max-w-md text-text-secondary">Explore a hand-drawn world, gather equipment, and survive the changing realm.</p>
   {connection==='connecting'?<p role="status">Connecting to the realm…</p>:connection==='failed'?<><p role="alert">Could not connect to the realm.</p><MaterialButton onClick={()=>setAttempt(n=>n+1)}>Retry connection</MaterialButton></>:<MaterialButton size="lg" disabled={joining} onClick={()=>setBuilder(true)}>{joining?'Joining the realm…':'Create Your Character'}</MaterialButton>}
   {message&&<p role="status" className="text-sm text-text-primary">{message}</p>}
   {builder&&<CharacterBuilder isOpen onClose={()=>setBuilder(false)} onJoinGame={join}/>}
 </div>;
}
