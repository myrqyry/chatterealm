// Local-only launcher for the real GameRoom and built spectator UI.
// Simulated chat uses the same normalized-event command adapter as live chat.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes, randomUUID, timingSafeEqual } = require('node:crypto');
const { WebSocketServer } = require('../dist/backend/src/services/webSocketServer');
const { gameService } = require('../dist/backend/src/services/GameService');
const { createChatbusGame } = require('../dist/backend/src/services/chatbusGame');
const { LiveChatSession } = require('../dist/backend/src/services/liveChatSession');
const { startPlayalongLocal } = require('../dist/backend/src/services/playalongLocal');
const { MatchHistoryStore } = require('../dist/backend/src/services/MatchHistoryStore');
const { ROOM_ACTIONS } = require('../dist/backend/src/services/roomParticipant');
const root = path.resolve(__dirname, '../../frontend/dist');
const port = Number(process.env.REALM_PLAYTEST_PORT || 3000);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid local playtest port');
const origin = 'http://127.0.0.1:'+port;
const hostToken = process.env.REALM_HOST_CONTROLS === '1' ? randomBytes(24).toString('hex') : null;
const names = ['Scout', 'Scribe', 'Rook'];
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.wasm':'application/wasm','.json':'application/json'};
const page = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Chatter Realm · Local playtest</title><style>
*{box-sizing:border-box}body{margin:0;background:#26231e;color:#f4ead7;font:15px system-ui,sans-serif}main{display:grid;grid-template-columns:minmax(0,1fr) 290px;height:100dvh}iframe{border:0;width:100%;height:100%;background:#e9dec5}aside{padding:16px;overflow:auto;border-left:1px solid #655948}h1{font-size:21px;margin:0 0 6px}p{line-height:1.4;color:#c9baa2}label{display:block;margin-top:14px}button,select,input{background:#3a342c;color:inherit;border:1px solid #76644d;border-radius:7px;padding:9px;font:inherit}select,input{width:100%;margin-top:6px}button{cursor:pointer}button:hover{background:#524635}button:disabled{opacity:.5}#actions{display:grid;grid-template-columns:repeat(2,1fr);gap:6px;margin:12px 0}#roster{white-space:pre-wrap;font:13px/1.5 system-ui;color:#d6c9b3}#message{min-height:42px;color:#f1d49e}a{color:#ebd4a8}small{color:#c9baa2}@media(max-width:650px){main{grid-template-columns:1fr;grid-template-rows:55dvh auto;height:auto}aside{border-left:0}}
</style><main><iframe src="/overlay" title="Live realm map"></iframe><aside><h1>Chatter Realm</h1><small>Local playtest · simulated chat viewers</small><p>Choose a character, join, then issue commands. Try !join 😺 or a native Twitch emote in live chat. All three characters share the real game room.</p><label>Chat participant<select id="viewer"><option>Scout</option><option>Scribe</option><option>Rook</option></select></label><div id="actions"></div><label>Chat command<input id="command" value="!join" maxlength="80"></label><button id="send" style="width:100%;margin-top:6px">Send command</button><p id="message" role="status"></p><h2 style="font-size:15px">Players</h2><div id="roster">Connecting…</div><section id="host-controls" hidden><h2 style="font-size:15px">Host match pacing</h2><label>Host token from launcher<input id="host-token" type="password" autocomplete="off" maxlength="48"></label><button id="advance-phase" style="width:100%;margin-top:6px" disabled>Start cataclysm now</button><p id="host-status" role="status"></p></section><section id="match-history" hidden><h2 style="font-size:15px">Top winners · saved matches</h2><ol id="top-winners"></ol><p id="history-status"></p></section><p><a href="/overlay" target="_blank">OBS overlay</a> · <a href="/spectate" target="_blank">Monitor</a> · <a href="/artwork" target="_blank">Artwork lab</a></p><section style="border-top:1px solid #655948;margin-top:18px;padding-top:12px"><h2 style="font-size:15px;margin:0">Live chat connection</h2><small>Receive-only · uses installed Chatbus · no chat messages sent</small><label>Platform<select id="platform"><option value="twitch">Twitch</option><option value="kick">Kick</option></select></label><label>Channel<input id="channel" placeholder="Your channel name" maxlength="50" autocomplete="off" spellcheck="false"></label><div style="display:flex;gap:6px;margin-top:8px"><button id="connect-chat" style="flex:1">Connect</button><button id="disconnect-chat">Disconnect</button></div><p id="chat-status" role="status">Checking Chatbus…</p><small>Live participants share this realm. The world resets on restart.</small></section></aside></main><script>
const actions=${JSON.stringify(ROOM_ACTIONS)},viewer=document.querySelector('#viewer'),command=document.querySelector('#command'),message=document.querySelector('#message'),roster=document.querySelector('#roster');
let busy=false;
const hostControls=document.querySelector('#host-controls'),hostKey=document.querySelector('#host-token'),
  advancePhase=document.querySelector('#advance-phase'),hostStatus=document.querySelector('#host-status');
let hostMatch=null,hostBusy=false;
function renderHost(match){
  hostMatch=match;
  hostControls.hidden=!match;
  advancePhase.disabled=hostBusy||!match?.canStart||hostKey.value.length!==48;
}
hostKey.oninput=()=>renderHost(hostMatch);
advancePhase.onclick=async()=>{
  if(hostBusy||!hostMatch?.canStart)return;
  hostBusy=true;renderHost(hostMatch);
  try{
    const response=await fetch('/_local/control',{method:'POST',
      headers:{'Content-Type':'application/json','X-Realm-Host-Token':hostKey.value},
      body:JSON.stringify({action:'start_cataclysm',expectedRound:hostMatch.round})});
    const data=await response.json();
    hostStatus.textContent=data.message;
    await refresh();
  }catch{hostStatus.textContent='Local server unavailable';}
  finally{hostBusy=false;renderHost(hostMatch);}
};
const historySection=document.querySelector('#match-history'),winnerList=document.querySelector('#top-winners'),historyStatus=document.querySelector('#history-status');
function renderHistory(history){
  historySection.hidden=!history;
  if(!history)return;
  winnerList.replaceChildren(...history.topWinners.map(entry=>{
    const li=document.createElement('li');
    li.textContent=entry.displayName+' · '+entry.wins+(entry.wins===1?' win':' wins');
    return li;
  }));
  historyStatus.textContent=history.saveError?'Could not save the recent result. Retrying…':history.topWinners.length?'':'No saved winners yet';
}
const chatStatus=document.querySelector('#chat-status'),connectChat=document.querySelector('#connect-chat'),disconnectChat=document.querySelector('#disconnect-chat');
let connecting=false;
function renderChat(status){
  connectChat.disabled=connecting||!status.available;
  disconnectChat.disabled=connecting||!status.channel;
  chatStatus.textContent=!status.available?'Chatbus module not configured':status.channel?(status.platform+':'+status.channel+' · '+status.state+' · '+status.acceptedCommands+' recognized commands'):'Not connected';
}
async function changeChat(action){
  if(connecting)return;connecting=true;connectChat.disabled=disconnectChat.disabled=true;
  try{
    const response=await fetch('/_local/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,platform:document.querySelector('#platform').value,channel:document.querySelector('#channel').value})});
    const data=await response.json();connecting=false;renderChat(data.status);
    if(!response.ok)chatStatus.textContent=data.message;
  }catch{connecting=false;chatStatus.textContent='Local server unavailable';connectChat.disabled=false;}
}
connectChat.onclick=()=>changeChat('connect');disconnectChat.onclick=()=>changeChat('disconnect');
async function send(text){if(busy)return;busy=true;try{const res=await fetch('/_local/command',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({viewer:viewer.value,text})});const data=await res.json();message.textContent=data.message||'Command accepted';await refresh()}catch{message.textContent='Local server unavailable'}finally{busy=false}}
for(const action of actions){const b=document.createElement('button');b.textContent='!'+action;b.onclick=()=>send('!'+action);document.querySelector('#actions').append(b)}
document.querySelector('#send').onclick=()=>send(command.value);command.onkeydown=e=>{if(e.key==='Enter')send(command.value)};
async function refresh(){try{const res=await fetch('/_local/state');const data=await res.json();if(!connecting)renderChat(data.chat);renderHistory(data.history);renderHost(data.hostMatch);roster.textContent='Round '+(data.round?.number??1)+' · '+data.phase+'\\n'+(data.players.map(p=>p.name+' · '+p.hp+' HP · '+p.x+','+p.y+(p.wandering?' · wandering':'')+' · '+p.items+' items').join('\\n')||'No participants yet')}catch{roster.textContent='Disconnected'}}
refresh();setInterval(refresh,1500);
</script></html>`;
const json = (res, code, value) => {res.writeHead(code, {'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
async function main(){
  if(!fs.existsSync(path.join(root,'index.html')))throw Error('Run the root build first.');
  process.env.NODE_ENV='development';
  const room=await gameService.createRoom('main_room');
  const history=process.env.REALM_HISTORY_PATH?await MatchHistoryStore.load(process.env.REALM_HISTORY_PATH):null;
  let savedRound=0,historyError=false,savePending;
  function captureResult(){
    const result=room.getGameState().round?.previousResult;
    if(!history||!result||result.number<=savedRound)return Promise.resolve();
    if(savePending)return savePending;
    savePending=history.record(result).then(()=>{
      savedRound=result.number;
      historyError=false;
    }).catch(()=>{
      if(!historyError)console.warn('Local match result could not be saved; retrying.');
      historyError=true;
    }).finally(()=>{savePending=undefined;});
    return savePending;
  }
  const chat=createChatbusGame(room,{platform:'twitch',channel:'local-playtest'});
  let server;
  const liveChat=new LiveChatSession(process.env.CHATBUS_MODULE,undefined,()=>server.broadcastGameDeltas());
  const listener=http.createServer(async(req,res)=>{
    if(req.headers.host!=='127.0.0.1:'+port&&req.headers.host!=='localhost:'+port){res.writeHead(403);return res.end();}
    const pathname=new URL(req.url,origin).pathname;
    if(pathname==='/_local/chat'){
      if(req.method!=='POST'||req.headers.origin!==origin||!String(req.headers['content-type']).startsWith('application/json'))return json(res,403,{message:'Local playtest only'});
      let body='';
      try{
        for await(const chunk of req){body+=chunk;if(body.length>1024)return json(res,413,{message:'Request too large'});}
        const data=JSON.parse(body);
        if(data.action==='disconnect')liveChat.disconnect();
        else if(data.action==='connect')await liveChat.connect(data.platform,data.channel);
        else return json(res,400,{message:'Invalid action',status:liveChat.status()});
        return json(res,200,{status:liveChat.status()});
      }catch{return json(res,400,{message:'Could not start chat connection; check the channel and installed Chatbus module',status:liveChat.status()});}
    }
    if(pathname==='/_local/command'){
      if(req.method!=='POST'||req.headers.origin!==origin||!String(req.headers['content-type']).startsWith('application/json'))return json(res,403,{message:'Local playtest only'});
      let body='';
      try{
        for await(const chunk of req){body+=chunk;if(body.length>1024){return json(res,413,{message:'Command too large'});}}
        const {viewer,text}=JSON.parse(body);
        if(!names.includes(viewer)||typeof text!=='string'||text.length>80)return json(res,400,{message:'Invalid test command'});
        const now=Date.now();
        const result=chat.handle({type:'message',origin:'live',platform:'twitch',channelName:'local-playtest',timestamp:now,message:{id:randomUUID(),platform:'twitch',channelName:'local-playtest',timestamp:now,text,user:{id:'local-'+viewer,platform:'twitch',username:viewer.toLowerCase(),displayName:viewer}}});
        server.broadcastGameDeltas();
        return json(res,result?200:429,result??{message:'Unknown command or cooldown; try again shortly'});
      }catch{return json(res,400,{message:'Invalid command'});}
    }
    if(pathname==='/_local/control'){
      if(!hostToken)return json(res,404,{message:'Host controls are disabled'});
      const key=req.headers['x-realm-host-token'];
      if(req.method!=='POST'||req.headers.origin!==origin||
         req.headers['sec-fetch-site']==='cross-site'||
         String(req.headers['content-type']).split(';',1)[0]!=='application/json'||
         typeof key!=='string'||!/^[0-9a-f]{48}$/.test(key)||
         !timingSafeEqual(Buffer.from(key,'hex'),Buffer.from(hostToken,'hex'))){
        return json(res,403,{message:'Local host token required'});
      }
      if(Number(req.headers['content-length'])>128)return json(res,413,{message:'Host action too large'});
      let bytes=0,body='';
      try{
        for await(const chunk of req){
          bytes+=chunk.length;
          if(bytes>128)return json(res,413,{message:'Host action too large'});
          body+=chunk;
        }
        const data=JSON.parse(body);
        if(!data||typeof data.action!=='string')return json(res,400,{message:'Invalid host action'});
        if(data.action==='toggle_pause'&&typeof room.togglePause==='function'){
          const result=room.togglePause();
          if(result.success)server.broadcastGameDeltas();
          return json(res,result.success?200:409,result);
        }
        if(data.action==='set_preset'&&typeof room.setPacingPreset==='function'){
          const result=room.setPacingPreset(data.preset);
          if(result.success)server.broadcastGameDeltas();
          return json(res,result.success?200:400,result);
        }
        if(Object.keys(data).length!==2||data.action!=='start_cataclysm'||
           !Number.isSafeInteger(data.expectedRound)||data.expectedRound<1){
          return json(res,400,{message:'Invalid host action'});
        }
        const result=room.startCataclysmEarly(data.expectedRound);
        if(result.success)server.broadcastGameDeltas();
        return json(res,result.success?200:409,result);
      }catch{return json(res,400,{message:'Invalid host action'});}
    }
    if(pathname==='/_local/state'&&req.method==='GET'){
      const world=room.getGameState();
      const hostMatch=hostToken?{round:world.round?.number,canStart:world.phase==='exploration'&&world.players.some(player=>player.isAlive)}:undefined;
      return json(res,200,{chat:liveChat.status(),hostMatch,history:history?{topWinners:history.topWinners(),saveError:historyError}:undefined,round:world.round,phase:world.phase,players:world.players.map(p=>({name:p.displayName,hp:p.stats.hp,x:p.position.x,y:p.position.y,wandering:room.isWandering(p.id),items:p.inventory.length}))});
    }
    if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);return res.end();}
    if(pathname==='/playtest'||pathname==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});return res.end(page);}
    const file=path.resolve(root,'.'+pathname);
    const chosen=file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile()?file:(['/overlay','/spectate','/play','/game','/dev','/create-character','/artwork'].includes(pathname)||pathname.startsWith('/profile/'))?path.join(root,'index.html'):null;
    if(!chosen){res.writeHead(404);return res.end();}
    res.writeHead(200,{'Content-Type':mime[path.extname(chosen)]||'application/octet-stream'});
    if(req.method==='HEAD')return res.end();
    fs.createReadStream(chosen).pipe(res);
  });
  server=new WebSocketServer(listener,undefined,origin);
  let extension;
  try {
    // Separate signed EBS listener. The host panel and OBS routes remain local-only.
    extension=await startPlayalongLocal(process.env,()=>server.broadcastGameDeltas());
  } catch (err) {
    liveChat.disconnect();
    server.shutdown();
    throw err;
  }
  let historyTimer;
  listener.on('error',err=>{console.error(err.message);liveChat.disconnect();extension?.close();server.shutdown();process.exit(1);});
  listener.listen(port,'127.0.0.1',()=>{
    console.log('PLAYTEST_READY '+origin+'/playtest');
    if(extension)console.log('PLAYALONG_READY separate loopback listener');
    if(hostToken)console.log('REALM_HOST_TOKEN '+hostToken);
    if(history)historyTimer=setInterval(captureResult,1000);
  });
  let stopping=false;
  function stop(){
    if(stopping)return;
    stopping=true;
    clearInterval(historyTimer);
    liveChat.disconnect();extension?.close();server.shutdown();
    listener.close(async()=>{
      await savePending;
      await captureResult();
      process.exit(historyError?1:0);
    });
  }
  process.on('SIGTERM',stop);process.on('SIGINT',stop);
}
main().catch(error=>{console.error(error);process.exit(1);});
