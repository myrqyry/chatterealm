// Read-only five-second 1080p local overlay sample after a warmup.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{}),args:['--disable-dev-shm-usage']});try{
const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1});const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto('http://127.0.0.1:3000/overlay');await page.getByTestId('spectator-connection').getByText('Live',{exact:true}).waitFor();await page.waitForTimeout(3500);
const result=await page.evaluate(async()=>{
 const counts={stroke:0,fill:0,drawImage:0},times=[],durations=[];
 const proto=CanvasRenderingContext2D.prototype;
 for(const k of Object.keys(counts)){const orig=proto[k];proto[k]=function(...args){counts[k]++;return orig.apply(this,args)}}
 const origRAF=window.requestAnimationFrame;
 window.requestAnimationFrame=function(fn){return origRAF.call(window,t=>{const before=performance.now();fn(t);durations.push(performance.now()-before)})};
 return new Promise(resolve=>{const start=performance.now();let last=start;
 const tick=t=>{times.push(t-last);last=t;if(performance.now()-start<5000)origRAF(tick);else{
 const stats=values=>{values.sort((a,b)=>a-b);return {n:values.length,median:+values[Math.floor(values.length*.5)].toFixed(2),p95:+values[Math.floor(values.length*.95)].toFixed(2),max:+values.at(-1).toFixed(2)}};
 resolve({frameIntervalMs:stats(times.slice(1)),callbackMs:stats(durations),counts,elapsedMs:performance.now()-start});}};origRAF(tick)});
});
console.log(JSON.stringify({resolution:'1920x1080',...result,errors}));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
