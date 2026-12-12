/* Optional browser checks: install playwright separately, then node --test tests/leap-browser.test.cjs.
   Requests and WebSockets use local fixtures. No camera data or network access is required. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.resolve(__dirname, '..');
const HAND = { id: 1, type: 'right', palmPosition: [0, 260, 0], pinchStrength: 0, grabStrength: 0 };
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };

async function setup(options = {}) {
 const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
  args: ['--no-sandbox']
 });
 const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce', ...options });
 const errors = [];
 page.on('pageerror', error => errors.push(error.message));
 await page.route('http://127.0.0.1:8080/**', async route => {
  const pathname = decodeURIComponent(new URL(route.request().url()).pathname);
  const file = path.resolve(ROOT, '.' + (pathname === '/' ? '/index.html' : pathname));
  try {
   if (!file.startsWith(ROOT + path.sep) && file !== ROOT) throw Error('outside');
   await route.fulfill({ status: 200, contentType: MIME[path.extname(file)] || 'application/octet-stream', body: await fs.readFile(file) });
  } catch { await route.fulfill({ status: 404, body: 'Unavailable fixture' }); }
 });
 return { browser, page, errors };
}

function tilted(roll=0,pitch=0,grab=0){
 const r=roll*Math.PI/180,p=pitch*Math.PI/180;
 return {...HAND,palmNormal:[Math.sin(r)*Math.cos(p),-Math.cos(r)*Math.cos(p),Math.sin(p)],grabStrength:grab};
}
async function wire(page){
 const data={hands:[tilted()],active:true,seq:0,stale:false};const timers=[];
 await page.routeWebSocket('ws://127.0.0.1:6437/**',route=>{
  const timer=setInterval(()=>{try{route.send(JSON.stringify({id:data.stale?data.seq:++data.seq,hands:data.hands,trackingActive:data.active}));}catch{}},20);
  timers.push(timer);route.onClose(()=>clearInterval(timer));
 });
 return {data,stop:()=>timers.forEach(clearInterval)};
}
test('small tilts rotate; grip pauses; opening resumes; double-grip opens detail directly',async()=>{
 const {browser,page,errors}=await setup();const {data,stop}=await wire(page);
 try{
  await page.goto('http://127.0.0.1:8080/sphere/index.html');
  await page.waitForFunction(()=>window.DRCSphere?.getState().ready);
  await page.getByRole('button',{name:'连接手势',exact:true}).click();
  await page.waitForFunction(()=>DRCLeap.getState().armed);
  const start=await page.evaluate(()=>DRCSphere.getState().yaw);
  data.hands=[tilted(11)];
  await page.waitForFunction(yaw=>Math.abs(DRCSphere.getState().yaw-yaw)>.025,start);
  data.hands=[tilted(11,0,1)];
  await page.waitForFunction(()=>DRCLeap.getState().phase==='paused');
  const paused=await page.evaluate(()=>DRCSphere.getState().yaw);
  await page.waitForTimeout(250);
  assert.equal(await page.evaluate(()=>DRCSphere.getState().yaw),paused);
  assert.equal(await page.evaluate(()=>DRCSphere.getState().mode),'sphere');
  data.hands=[tilted(11)];
  await page.waitForFunction(()=>DRCLeap.getState().phase==='tilting');
  await page.waitForFunction(yaw=>Math.abs(DRCSphere.getState().yaw-yaw)>.02,paused);
  data.hands=[tilted()];
  await page.waitForTimeout(1100);
  await page.waitForFunction(()=>DRCLeap.getState().target);
  data.hands=[tilted(0,0,1)];await page.waitForTimeout(180);
  data.hands=[tilted()];await page.waitForTimeout(160);
  data.hands=[tilted(0,0,1)];
  await page.waitForFunction(()=>DRCSphere.getState().mode==='detail');
  assert.equal(await page.evaluate(()=>document.querySelector('#detail').open),true);
  const detailYaw=await page.evaluate(()=>DRCSphere.getState().yaw);
  data.hands=[tilted(18,12)];await page.waitForTimeout(300);
  assert.equal(await page.evaluate(()=>DRCSphere.getState().yaw),detailYaw);
  assert.deepEqual(errors,[]);
 }finally{stop();await browser.close();}
});
test('tracking loss and stalled frames stop the ball; reacquisition recalibrates; direction can reverse in the UI',async()=>{
 const {browser,page,errors}=await setup();const {data,stop}=await wire(page);
 try{
  await page.goto('http://127.0.0.1:8080/sphere/index.html');
  await page.waitForFunction(()=>window.DRCSphere?.getState().ready);
  await page.getByRole('button',{name:'连接手势',exact:true}).click();
  await page.waitForFunction(()=>DRCLeap.getState().armed);
  data.hands=[tilted(12)];
  await page.waitForFunction(()=>DRCLeap.getState().yawRate>.1);
  data.hands=[];
  await page.waitForFunction(()=>!DRCLeap.getState().handPresent);
  const lost=await page.evaluate(()=>DRCSphere.getState().yaw);
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(()=>DRCSphere.getState().yaw),lost);
  data.hands=[tilted(12)];
  await page.waitForFunction(()=>DRCLeap.getState().armed);
  assert.equal(await page.evaluate(()=>DRCLeap.getState().yawRate),0);
  data.hands=[tilted(23)];
  await page.waitForFunction(()=>DRCLeap.getState().yawRate>.1);
  await page.locator('[data-flip="roll"]').check();
  const before=await page.evaluate(()=>DRCSphere.getState().yaw);
  await page.waitForTimeout(220);
  assert.ok((await page.evaluate(()=>DRCSphere.getState().yaw))<before);
  data.stale=true;await page.waitForTimeout(350);
  assert.equal(await page.evaluate(()=>DRCLeap.getState().handPresent),false);
  const stalled=await page.evaluate(()=>DRCSphere.getState().yaw);
  await page.waitForTimeout(250);
  assert.equal(await page.evaluate(()=>DRCSphere.getState().yaw),stalled);
  assert.deepEqual(errors,[]);
 }finally{stop();await browser.close();}
});
test('simulator labels its source and the authored opening blocks hand input',async()=>{
 const {browser,page,errors}=await setup({reducedMotion:'no-preference'});
 try{
  await page.goto('http://127.0.0.1:8080/sphere/index.html');
  await page.waitForFunction(()=>window.DRCSphere);
  assert.equal(await page.evaluate(()=>DRCSphere.rotate(.1,.1)),false);
  await page.waitForFunction(()=>DRCSphere.getState().ready,null,{timeout:15000});
  await page.getByRole('button',{name:'模拟体验',exact:true}).click();
  await page.waitForFunction(()=>DRCLeap.getState().armed);
  assert.equal(await page.evaluate(()=>DRCLeap.getState().simulation),true);
  await page.waitForFunction(()=>DRCLeap.getState().target);
  await page.getByRole('button',{name:'连续双抓',exact:true}).click();
  await page.waitForFunction(()=>DRCSphere.getState().mode==='detail');
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});

test('monitor receives website heartbeat and one SSE controller owns the sphere iframe',async()=>{
 const {browser,page,errors}=await setup();let telemetry=null;
 try{
  await page.addInitScript(()=>{
   window.__eventSourceCount=0;
   window.EventSource=class extends EventTarget{
    constructor(){super();window.__eventSourceCount++;let id=0;setTimeout(()=>this.dispatchEvent(new Event('open')),10);this.timer=setInterval(()=>this.dispatchEvent(new MessageEvent('message',{data:JSON.stringify({id:++id,trackingActive:true,hands:[{id:1,type:'right',palmPosition:[0,260,0],palmNormal:[0,-1,0],pinchStrength:0,grabStrength:0}]})})),20);}
    close(){clearInterval(this.timer);}
   };
  });
  await page.route('http://127.0.0.1:8080/**',async route=>{
   const url=new URL(route.request().url());
   if(url.pathname==='/__leap/telemetry'){
    telemetry=route.request().postDataJSON();await route.fulfill({status:200,contentType:'application/json',body:'{"ok":true}'});return;
   }
   if(url.pathname==='/__leap/status'){
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({device:{connected:true,tracking:true,fps:117,hands:1},frame:{age_ms:3,hands:[]},browser:{...telemetry,online:Boolean(telemetry)},site:{ok:true,status:200,ms:35},events:[]})});return;
   }
   const aliases={'/__leap/dashboard':'leap-portal-bridge/monitor.html','/__leap/bridge.js':'leap-portal-bridge/bridge.js','/__leap/hand.js':'sphere/hand.js','/__leap/hand-input.js':'sphere/hand-input.js','/__leap/hand.css':'sphere/hand.css'};
   const relative=aliases[url.pathname]||(url.pathname==='/'?'index.html':url.pathname.slice(1));const filename=path.join(ROOT,relative);
   try{
    let body=await fs.readFile(filename);
    if(filename.endsWith('.html')&&!url.pathname.startsWith('/__leap/'))body=Buffer.from(body.toString().replace('</head>','<script>window.DRCLeapConfig={stream:"/__leap/stream",telemetry:"/__leap/telemetry",autoConnect:true};</script><script defer src="/__leap/bridge.js"></script></head>'));
    await route.fulfill({status:200,contentType:MIME[path.extname(filename)]||'application/octet-stream',body});
   }catch{await route.fulfill({status:404,body:'Not in fixture'});}
  });
  await page.goto('http://127.0.0.1:8080/__leap/dashboard');
  await page.waitForFunction(()=>document.querySelector('#browser-state').textContent==='网页心跳正常');
  const sphereFrame=page.frames().find(frame=>frame.url().includes('/sphere/index.html'));
  assert.ok(sphereFrame);
  await sphereFrame.waitForFunction(()=>DRCLeap.getState().armed);
  assert.equal(await sphereFrame.evaluate(()=>window.__eventSourceCount),1);
  assert.equal(await sphereFrame.locator('.leap-dock').count(),1);
  assert.equal(telemetry.scope,'sphere-only');
  await page.waitForTimeout(1200);
  await page.screenshot({path:path.join(ROOT,'../.leap2-work/leap2-monitor-preview.png'),fullPage:true});
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
