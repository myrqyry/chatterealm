const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {once}=require('node:events');
const {resolve,extname}=require('node:path');
const fs=require('node:fs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {WebSocketServer}=require('../dist/backend/src/services/webSocketServer');
const {gameService}=require('../dist/backend/src/services/GameService');
const {roomParticipant}=require('../dist/backend/src/services/roomParticipant');
const {GAME_CONFIG,ItemRarity,ItemType}=require('@chatterealm/shared');
const root=resolve(process.env.REALM_BROWSER_TEST_DIST || resolve(__dirname,'../../frontend/dist'));
const port=Number(process.env.REALM_BROWSER_TEST_PORT || 3000);
const base='http://127.0.0.1:'+port;
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png'};
(async()=>{
 const http=createServer((req,res)=>{
  const pathname=new URL(req.url,'http://127.0.0.1').pathname;
  const file=resolve(root,'.'+pathname);
  const chosen=file.startsWith(root+'/')&&fs.existsSync(file)&&fs.statSync(file).isFile()?file:resolve(root,'index.html');
  res.setHeader('Content-Type',mime[extname(chosen)]||'application/octet-stream');
  fs.createReadStream(chosen).pipe(res);
 });
 process.env.NODE_ENV='development';
 const server=new WebSocketServer(http,undefined,base);
 let browser;
 const originalNow=Date.now;
 try {
  http.listen(port,'127.0.0.1');await once(http,'listening');
  browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{}),args:['--disable-dev-shm-usage']});
  const page=await browser.newPage({viewport:{width:1000,height:760}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/overlay',{waitUntil:'domcontentloaded'});
  const status=page.getByTestId('spectator-connection');
  await status.waitFor({timeout:12000});
  await page.waitForFunction(()=>document.querySelector('[data-testid=spectator-connection]')?.textContent==='Live');
  assert.equal(await page.getByTestId('obs-realm-overlay').count(),1);
  assert.equal(await page.getByRole('button',{name:'Enable sound'}).count(),0);
  assert.equal(server.getPlayerCount(),0);
  assert.equal(server.getIO().of('/').sockets.size,0);
  const room=gameService.getRoom('main_room');
  assert.equal(room.getPlayers().length,0);
  roomParticipant(room,'synthetic-chat','Chat Scout').action('join');
  server.broadcastGameDeltas();
  const hud=page.getByTestId('battle-round-status');
  await page.waitForFunction(()=>document.querySelector('[data-testid=battle-round-status]')?.textContent.includes('1 / 1 alive'));
  const scout=room.getPlayers()[0];
  room.getGameState().items.push({
   id:'fixture-rare',name:'Obsidian Compass',description:'Fixture',rarity:ItemRarity.RARE,type:ItemType.WEAPON,
   position:{...scout.position},isHidden:false,revealDuration:0,revealProgress:1,canBeLooted:true,
  });
  await page.getByRole('listitem').filter({hasText:'picked up Obsidian Compass'}).count()
    .then(count=>assert.equal(count,0));
  assert.equal(room.lootItem(scout.id,'fixture-rare').success,true);
  server.broadcastGameDeltas();
  const feedItem=page.getByTestId('stream-event-feed').getByText('Chat Scout picked up Obsidian Compass', {exact:true});
  await feedItem.waitFor();
  server.broadcastGameDeltas();
  assert.equal(await feedItem.count(),1);

  let now=room.getGameState().lastResetTime+GAME_CONFIG.cataclysmDuration;
  Date.now=()=>now;
  room.update();server.broadcastGameDeltas();
  await page.waitForFunction(()=>document.querySelector('[data-testid=battle-round-status]')?.textContent.includes('Survive the ink'));
  now+=GAME_CONFIG.cataclysmDuration;room.update();server.broadcastGameDeltas();
  now+=7500;room.update();server.broadcastGameDeltas();
  await page.waitForFunction(()=>{const c=document.querySelector('[data-testid=cataclysm-ink]');return c&&c.getContext('2d').getImageData(Math.floor(c.width/2),Math.floor(c.height/2),1,1).data[3]>0;});
  const inkCanvas=page.getByTestId('cataclysm-ink');
  const lossCancelled=await inkCanvas.evaluate(canvas=>{
   const event=new Event('contextlost',{cancelable:true});
   canvas.dispatchEvent(event);return event.defaultPrevented;
  });
  assert.equal(lossCancelled,false);
  await page.waitForTimeout(80);
  await inkCanvas.evaluate(canvas=>{
   canvas.getContext('2d').reset();
   canvas.dispatchEvent(new Event('contextrestored'));
  });
  await page.waitForFunction(()=>{
   const c=document.querySelector('[data-testid=cataclysm-ink]');
   return c?.getContext('2d').getImageData(Math.floor(c.width/2),Math.floor(c.height/2),1,1).data[3]>0;
  });
  const ns=server.getIO().of('/spectate');
  const oldId=[...ns.sockets.keys()][0];
  // A controlled transport disconnect, followed by a world change while away.
  ns.disconnectSockets(true);
  await page.waitForFunction(()=>document.querySelector('[data-testid=spectator-connection]')?.textContent.includes('Reconnecting'));
  now+=7500;room.update();server.broadcastGameDeltas();
  await page.waitForFunction(()=>document.querySelector('[data-testid=spectator-connection]')?.textContent==='Live',{},{timeout:15000});
  assert.ok([...ns.sockets.keys()].some(id=>id!==oldId));
  await page.waitForFunction(()=>document.querySelector('[data-testid=battle-round-status]')?.textContent.includes('Join'));
  assert.equal(await feedItem.count(),0);
  await page.waitForFunction(()=>{const c=document.querySelector('[data-testid=cataclysm-ink]');return c&&c.getContext('2d').getImageData(Math.floor(c.width/2),Math.floor(c.height/2),1,1).data[3]===0;});
  const spectator=await browser.newPage({viewport:{width:1100,height:760}});
  spectator.on('pageerror',e=>errors.push(e.message));
  await spectator.goto(base+'/spectate',{waitUntil:'domcontentloaded'});
  await spectator.waitForFunction(()=>document.querySelector('[data-testid=spectator-connection]')?.textContent==='Live');
  await spectator.getByText('Chat Scout',{exact:true}).waitFor();
  await spectator.getByText('Phase: exploration',{exact:true}).first().waitFor();
  await spectator.getByText('1 Players',{exact:true}).waitFor();
  assert.equal(room.getPlayers().length,1);
  assert.equal(server.getPlayerCount(),0);
  const roundHud=page.getByRole('region',{name:'Round status'});
  const originalMap=await page.locator('canvas').first().boundingBox();
  assert.ok(originalMap.width>0 && originalMap.height>0);
  await page.goto(base+'/overlay?hud=bottom-right&scale=1.2&inset=24');
  await page.waitForFunction(()=>document.querySelector('[data-testid=spectator-connection]')?.textContent==='Live');
  const configured=await roundHud.evaluate(el=>{
   const box=el.getBoundingClientRect();
   return {right:innerWidth-box.right,bottom:innerHeight-box.bottom,fontSize:getComputedStyle(el).fontSize};
  });
  assert.deepEqual(configured,{right:24,bottom:24,fontSize:'14.4px'});
  assert.deepEqual(await page.locator('canvas').first().boundingBox(),originalMap);
  await page.setViewportSize({width:320,height:180});
  await page.goto(base+'/overlay?hud=top-right&scale=100&inset=200');
  const small=await roundHud.evaluate(el=>{
   const box=el.getBoundingClientRect();
   return {x:box.x,top:box.top,right:innerWidth-box.right,fontSize:getComputedStyle(el).fontSize};
  });
  assert.equal(small.top,9);
  assert.equal(small.right,9);
  assert.equal(small.fontSize,'18px');
  assert.ok(small.x>=9);
  await page.goto(base+'/overlay?hud=off');
  await page.waitForFunction(()=>document.querySelector('[role=status]')?.textContent.trim()==='Live');
  assert.equal(await roundHud.count(),0);
  assert.ok(await page.locator('canvas').count()>0);
  await spectator.goto(base+'/spectate?hud=off&scale=100');
  await spectator.getByRole('region',{name:'Round status'}).waitFor();
  assert.deepEqual(errors,[]);
  console.log('LIVE_BROWSER_OK built /overlay and /spectate, actual room/deltas, rare loot event, round/rebirth, reconnect snapshot, sidebar, HUD presets/sizing/no map shift, restored ink pixels, no spectator characters, no page errors');
 }finally{Date.now=originalNow;await browser?.close();server.shutdown();await new Promise(resolve=>http.close(()=>resolve()));}
})().catch(e=>{console.error(e);process.exitCode=1});
