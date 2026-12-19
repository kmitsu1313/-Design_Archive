/* Browser acceptance tests use real site files and synthetic SDK packets.
   They verify DOM/rendering, not physical Leap tracking quality. */
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const ROOT=path.resolve(__dirname,'..'),BASE='http://127.0.0.1:8080';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml'};
const fingers={open:[true,true,true,true,true],fist:[false,false,false,false,false],index:[false,true,false,false,false]};
function hand(pose='open',x=0,y=260,id=1){return {id,type:'right',palmPosition:[x,y,0],palmNormal:[0,-1,0],grabStrength:pose==='fist'?1:0,pinchStrength:0,extendedFingers:fingers[pose]};}
async function setup(options={},origin=BASE){
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:960},reducedMotion:'reduce',...options}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route(origin+'/**',async route=>{
  const pathname=decodeURIComponent(new URL(route.request().url()).pathname),file=path.resolve(ROOT,'.'+(pathname==='/'?'/index.html':pathname));
  try{if(!file.startsWith(ROOT+path.sep))throw Error('outside');await route.fulfill({status:200,contentType:MIME[path.extname(file)]||'application/octet-stream',body:await fs.readFile(file)});}
  catch{await route.fulfill({status:404,body:'Unavailable fixture'});}
 });
 return {browser,page,errors};
}
const CLOUD='https://design-archive-ab5.pages.dev';
test('mobile sphere pinch zoom stays on the sphere, preserves rotation and releases cleanly',async()=>{
 const {browser,page,errors}=await setup({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 try{
  await page.goto(BASE+'/sphere/index.html');
  await page.waitForFunction(()=>window.DRCSphere?.getState().ready);
  const session=await page.context().newCDPSession(page);
  const touch=async(type,points=[])=>{
   await session.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,y],id)=>({id,x,y}))});
   // Chrome can coalesce the pointer events until the next animation frame.
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  };
  const state=()=>page.evaluate(()=>DRCSphere.getState());
  const start=await state();
  const tile=await page.evaluate(()=>DRCSphere.targets().find(t=>t.x>60&&t.x<330&&t.y>140&&t.y<620));
  const x=Math.round(tile.x),y=Math.round(tile.y);
  await touch('touchStart',[[x,y],[x,y+150]]);
  await touch('touchMove',[[x,y+65],[x,y+85]]);
  assert.equal((await state()).zoom,.65);
  await touch('touchMove',[[x,y-50],[x,y+220]]);
  assert.equal((await state()).zoom,1.45);
  await touch('touchEnd');
  const after=await state();
  assert.equal(after.mode,'sphere');
  assert.equal(after.yaw,start.yaw);
  assert.equal(after.pitch,start.pitch);
  assert.ok(after.ready);
  assert.equal(await page.evaluate(()=>visualViewport.scale),1);

  await touch('touchStart',[[100,400],[290,400]]);
  await touch('touchMove',[[135,400],[255,400]]);
  await touch('touchCancel');
  const cancelled=await state();
  assert.ok(cancelled.ready&&cancelled.zoom<after.zoom);
  await touch('touchStart',[[110,430]]);
  await touch('touchMove',[[135,435]]);
  await touch('touchMove',[[160,440]]);
  await page.waitForTimeout(160);
  await touch('touchEnd');
  assert.ok((await state()).yaw>start.yaw);
  assert.equal((await state()).zoom,cancelled.zoom);
  // A fresh tap after the pinch should still open a category.
  const point=await page.evaluate(()=>DRCSphere.targets().filter(t=>t.front).sort((a,b)=>b.size-a.size).find(t=>t.x>50&&t.x<340&&t.y>140&&t.y<760&&
    document.elementFromPoint(t.x,t.y)?.closest('.tile')));
  await page.touchscreen.tap(point.x,point.y);
  await page.waitForFunction(()=>DRCSphere.getState().mode==='category'&&DRCSphere.getState().ready);
  await touch('touchStart',[[110,410],[280,410]]);
  await touch('touchMove',[[165,410],[225,410]]);
  await touch('touchEnd');
  assert.equal((await state()).zoom,cancelled.zoom);
  await page.locator('#back').tap();
  await page.waitForFunction(()=>DRCSphere.getState().mode==='sphere'&&DRCSphere.getState().ready);
  assert.equal((await state()).zoom,cancelled.zoom);
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});

async function portal(page,query=''){
 await page.goto(CLOUD+'/'+query);
 const child=page.frame({url:/\/sphere\/index\.html/});
 assert.ok(child);
 await child.waitForFunction(()=>window.DRCSphere?.getState().ready);
 return child;
}
test('ordinary Cloudflare visits load no hand controls or local connections',async()=>{
 const {browser,page,errors}=await setup({},CLOUD),requests=[];
 try{
  page.on('request',r=>requests.push(r.url()));
  page.on('websocket',ws=>requests.push(ws.url()));
  for(const query of ['','?leap=0','?leap=demo']){
   const child=await portal(page,query);
   assert.equal(await child.locator('.leap-dock').count(),0);
   assert.equal(await child.evaluate(()=>!!window.DRCLeap),false);
  }
  assert.deepEqual(requests.filter(url=>/127\.0\.0\.1|localhost|\/hand[.-]/.test(url)),[]);
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
test('a missing or unrelated local service leaves controls available after bounded retries',async()=>{
 const {browser,page,errors}=await setup({},CLOUD);
 let probes=0,streams=0;
 try{
  await page.route('http://127.0.0.1:8766/**',route=>{
   if(route.request().url().endsWith('/stream'))streams++;
   if(++probes===1)return route.abort();
   return route.fulfill({json:{service:'unrelated'},headers:{'Access-Control-Allow-Origin':CLOUD}});
  });
  const child=await portal(page,'?leap=1');
  await child.getByText('打开本地演示').waitFor();
  await child.waitForFunction(()=>window.DRCLeap?.getState().message.includes('start-leap.cmd'),null,{timeout:12500});
  assert.equal(probes,4);assert.equal(streams,0);
  assert.equal(await child.locator('.leap-reticle').isVisible(),false);
  await child.getByText('模拟体验',{exact:true}).click();
  await child.waitForFunction(()=>DRCLeap.getState().armed);
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
test('Cloudflare portal uses the real loopback status and SSE endpoints, including hot-plug',
 {skip:!process.env.LEAP_TEST_PYTHON},async()=>{
 const {spawn}=require('node:child_process');
 const {once}=require('node:events');
 const {browser,page,errors}=await setup({},CLOUD);
 const bridge=spawn(process.env.LEAP_TEST_PYTHON,['-B',path.join(__dirname,'cloudflare_fixture.py')],{stdio:['pipe','pipe','inherit']});
 const send=hands=>bridge.stdin.write(JSON.stringify(hands)+'\n');
 try{
  await Promise.race([once(bridge.stdout,'data'),once(bridge,'exit').then(()=>{throw Error('fixture unavailable on 8766')})]);
  // Reproduce accepting the local-network prompt in this disposable test context.
  await page.context().grantPermissions(['local-network-access'],{origin:CLOUD});
  const requests=[];
  page.on('request',r=>{if(r.url().startsWith('http://127.0.0.1:8766/'))requests.push(new URL(r.url()).pathname);});
  const child=await portal(page,'?leap=1');
  await child.waitForFunction(()=>window.DRCLeap?.getState().message.includes('请检查设备'),null,{timeout:8000});
  send([]);
  await child.waitForFunction(()=>DRCLeap.getState().message.includes('未检测到手'));
  send([hand()]);
  await child.waitForFunction(()=>DRCLeap.getState().phase==='stationary');
  send([hand('open',40)]);
  await child.waitForFunction(()=>DRCLeap.getState().yawRate>0);
  send(null);
  await child.waitForFunction(()=>!DRCLeap.getState().armed&&DRCLeap.getState().yawRate===0);
  send([hand()]);
  await child.waitForFunction(()=>DRCLeap.getState().phase==='stationary');
  await child.getByText('停用手势',{exact:true}).click();
  assert.equal(await child.evaluate(()=>DRCLeap.getState().connection),'disconnected');
  assert.deepEqual(requests,['/__leap/status','/__leap/stream']);
  await page.goto('http://127.0.0.1:8766/');
  const local=page.frame({url:/\/sphere\/index\.html/});
  await local.waitForFunction(()=>window.DRCLeap?.getState().phase==='stationary',null,{timeout:10000});
  assert.equal(await local.locator('.leap-dock').count(),1);
  assert.deepEqual(errors,[]);
 }finally{bridge.stdin.end();await browser.close();}
});
async function wire(page){
 const data={hands:[hand()],seq:0,stale:false,active:true},timers=[];
 await page.routeWebSocket('ws://127.0.0.1:6437/**',route=>{
  const timer=setInterval(()=>{try{route.send(JSON.stringify({id:data.stale?data.seq:++data.seq,hands:data.hands,trackingActive:data.active}));}catch{}},20);
  timers.push(timer);route.onClose(()=>clearInterval(timer));
 });
 return {data,stop:()=>timers.forEach(clearInterval)};
}
async function start(page){
 await page.goto(BASE+'/sphere/index.html?leap=demo');await page.waitForFunction(()=>window.DRCLeap&&window.DRCSphere?.getState().ready);
 await page.getByRole('button',{name:'连接设备',exact:true}).click();await page.waitForFunction(()=>DRCLeap.getState().phase==='stationary');
}
async function pose(page,data,value){const current=data.hands[0]||hand();data.hands=[{...current,grabStrength:value==='fist'?1:0,extendedFingers:fingers[value]}];await page.waitForTimeout(330);}
async function unfold(page,data){
 await page.waitForFunction(()=>DRCLeap.getState().target);
 const type=await page.evaluate(()=>DRCLeap.getState().target.type);
 await pose(page,data,'fist');await page.waitForFunction(()=>DRCSphere.getState().mode==='category'&&DRCSphere.getState().ready);
 assert.equal(await page.evaluate(()=>DRCSphere.getState().category),type);
 await page.waitForFunction(()=>DRCLeap.getState().lensVisible);
}
async function pointAtBook(page,data){
 const goal=await page.evaluate(()=>{
  const v=DRCSphere.viewport(),c=DRCLeap.getState().cursor;
  const t=DRCSphere.targets().filter(t=>t.x>v.width*.2&&t.x<v.width*.8&&t.y>v.height*.2&&t.y<v.height*.8).sort((a,b)=>Math.hypot(a.x-v.width/2,a.y-v.height/2)-Math.hypot(b.x-v.width/2,b.y-v.height/2))[0];
  return {id:t.id,cursor:[t.x/v.width,t.y/v.height],dx:(t.x/v.width-c[0])*260,dy:-(t.y/v.height-c[1])*220};
 });
 const p=data.hands[0].palmPosition;data.hands[0]={...data.hands[0],palmPosition:[p[0]+goal.dx,p[1]+goal.dy,0]};
 await page.waitForFunction(goal=>{
  const state=DRCLeap.getState();
  return state.target?.id===goal.id&&state.cursor.every((v,i)=>Math.abs(v-goal.cursor[i])<.00001);
 },goal);
 return goal.id;
}

test('a held offset drives the actual sphere until centered, followed by category, lens, index detail and both returns',async()=>{
 const {browser,page,errors}=await setup(),{data,stop}=await wire(page);
 try{
  await start(page);
  data.hands=[hand('open',20,270)];
  await page.waitForFunction(()=>DRCLeap.getState().yawRate>.08&&DRCLeap.getState().velocity.every(v=>v===0));
  const moving=await page.evaluate(()=>DRCSphere.getState());
  await page.waitForFunction(s=>DRCSphere.getState().yaw>s.yaw+.03&&DRCSphere.getState().pitch>s.pitch+.015,moving,{timeout:3000});
  data.hands=[hand()];
  await page.waitForFunction(()=>DRCLeap.getState().phase==='stationary'&&DRCLeap.getState().yawRate===0);
  const stopped=await page.evaluate(()=>DRCSphere.getState());await page.waitForTimeout(300);
  assert.equal(await page.evaluate(()=>DRCSphere.getState().yaw),stopped.yaw);
  assert.equal(await page.evaluate(()=>DRCSphere.getState().pitch),stopped.pitch);
  await unfold(page,data);
  assert.ok(await page.locator('.leap-lens .tile').count()>0);
  const stable=await page.evaluate(()=>DRCSphere.getState());await page.waitForTimeout(300);
  assert.equal(await page.evaluate(()=>DRCSphere.getState().scrollX),stable.scrollX);
  assert.equal(await page.evaluate(()=>DRCSphere.getState().yaw),stable.yaw);
  data.hands[0].palmPosition[0]+=12;await page.waitForTimeout(180);
  assert.equal(await page.evaluate(()=>DRCSphere.getState().scrollX),stable.scrollX);
  const chosen=await pointAtBook(page,data);
  const saved=await page.evaluate(()=>({world:DRCSphere.getState(),cursor:DRCLeap.getState().cursor}));
  await pose(page,data,'index');await page.waitForFunction(()=>DRCSphere.getState().mode==='detail');
  assert.equal(await page.evaluate(()=>DRCLeap.getState().lensVisible),false);
  data.hands[0].palmPosition[0]+=45;await page.waitForTimeout(200);
  await pose(page,data,'fist');await page.waitForFunction(()=>DRCSphere.getState().mode==='category');
  await page.waitForFunction(()=>DRCLeap.getState().lensVisible);
  const restored=await page.evaluate(()=>({world:DRCSphere.getState(),cursor:DRCLeap.getState().cursor}));
  assert.deepEqual(restored.cursor,saved.cursor);assert.equal(restored.world.scrollX,saved.world.scrollX);assert.equal(restored.world.scrollY,saved.world.scrollY);
  assert.equal(await page.evaluate(()=>DRCLeap.getState().target?.id),chosen);
  await pose(page,data,'open');await page.waitForFunction(()=>DRCSphere.getState().mode==='sphere'&&DRCSphere.getState().ready);
  assert.equal(await page.evaluate(()=>DRCLeap.getState().lensVisible),false);
  await page.waitForFunction(()=>DRCLeap.getState().phase==='stationary');
  assert.deepEqual(await page.evaluate(()=>DRCLeap.getState().offset),[0,0]);
  assert.deepEqual(errors,[]);
 }finally{stop();await browser.close();}
});

test('the steering indicator and center button change the neutral position without resetting the sphere',async()=>{
 const {browser,page,errors}=await setup(),{data,stop}=await wire(page);
 try{
  await start(page);
  data.hands=[hand('open',20)];
  await page.waitForFunction(()=>document.querySelector('.leap-readout').textContent.includes('2.0 cm')&&DRCLeap.getState().yawRate>.08);
  const slow=await page.evaluate(()=>DRCLeap.getState().yawRate);
  data.hands=[hand('open',60)];await page.waitForFunction(s=>DRCLeap.getState().yawRate>4*s,slow);
  await page.getByRole('button',{name:'设为中心',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('.leap-readout').textContent.includes('中心区'));
  const rest=await page.evaluate(()=>DRCSphere.getState().yaw);
  await page.waitForTimeout(270);
  assert.equal(await page.evaluate(()=>DRCSphere.getState().yaw),rest);
  assert.deepEqual(await page.evaluate(()=>DRCLeap.getState().offset),[0,0]);
  data.hands=[hand('open',35)];await page.waitForFunction(()=>DRCLeap.getState().yawRate<-.1);
  data.stale=true;await page.waitForFunction(()=>!DRCLeap.getState().handPresent);
  const frozen=await page.evaluate(()=>DRCSphere.getState().yaw);await page.waitForTimeout(250);
  assert.equal(await page.evaluate(()=>DRCSphere.getState().yaw),frozen);
  assert.deepEqual(errors,[]);
 }finally{stop();await browser.close();}
});

test('guided vertical calibration keeps the dot and sphere in sync through a reversal, center, and reload',async()=>{
 const {browser,page,errors}=await setup(),{data,stop}=await wire(page);
 try{
  await start(page);
  const sample=(y,z)=>{data.hands=[{...hand(),palmPosition:[0,y,z]}];};
  const waitStep=step=>page.waitForFunction(value=>DRCLeap.getState().calibration===value,step,{timeout:5000});
  const waitDirection=direction=>page.waitForFunction(sign=>{
   const dot=document.querySelector('.leap-axis i'),r=dot.getBoundingClientRect(),c=dot.parentElement.getBoundingClientRect();
   const delta=(c.top+c.bottom-r.top-r.bottom)/2;
   return !dot.hidden&&Math.sign(delta)===sign&&Math.sign(DRCLeap.getState().pitchRate)===sign;
  },direction,{timeout:4000});
  const before=await page.evaluate(()=>DRCSphere.getState().pitch);
  await page.getByRole('button',{name:'校准上下',exact:true}).click();
  await waitStep('up');sample(409,-60);await waitStep('down');
  sample(409,60);await waitStep('return');sample(260,0);await waitStep(null);
  assert.equal(await page.evaluate(()=>DRCSphere.getState().pitch),before);
  assert.deepEqual(await page.evaluate(()=>DRCLeap.getState().upAxis),[0,-1]);
  sample(409,-50);await waitDirection(1);
  await page.waitForFunction(a=>DRCSphere.getState().pitch>a+.04,before,{timeout:3000});
  sample(409,50);await waitDirection(-1);
  const down=await page.evaluate(()=>DRCSphere.getState().pitch);
  await page.waitForFunction(a=>DRCSphere.getState().pitch<a-.04,down,{timeout:3000});
  sample(409,0);await waitDirection(0);
  const neutral=await page.evaluate(()=>DRCSphere.getState().pitch);await page.waitForTimeout(250);
  assert.equal(await page.evaluate(()=>DRCSphere.getState().pitch),neutral);
  await page.reload();await page.waitForFunction(()=>window.DRCLeap);
  assert.deepEqual(await page.evaluate(()=>DRCLeap.getState().upAxis),[0,-1]);
  // The standalone fixture, unlike the dashboard, requires a manual connection.
  await page.getByRole('button',{name:'连接设备',exact:true}).click();
  await page.waitForFunction(()=>DRCLeap.getState().phase==='stationary',null,{timeout:5000});
  assert.equal(await page.getByRole('combobox',{name:'上下控制方向'}).inputValue(),'custom');
  sample(260,-40);await waitDirection(1);
  assert.deepEqual(errors,[]);
 }finally{stop();await browser.close();}
});
test('switching vertical presets pauses rotation and the reverse switch also reverses the indicator',async()=>{
 const {browser,page,errors}=await setup(),{data,stop}=await wire(page);
 try{
  await start(page);
  await page.getByRole('combobox',{name:'上下控制方向'}).selectOption('front');
  await page.waitForFunction(()=>DRCLeap.getState().phase==='stationary'&&DRCLeap.getState().upAxis[1]===-1);
  data.hands=[{...hand(),palmPosition:[0,409,35]}];
  await page.waitForFunction(()=>DRCLeap.getState().pitchRate<0&&document.querySelector('.leap-readout').textContent.startsWith('↓'));
  await page.getByRole('checkbox',{name:'上下反向'}).check();
  await page.waitForFunction(()=>DRCLeap.getState().pitchRate>0&&document.querySelector('.leap-readout').textContent.startsWith('↑'));
  await page.getByRole('button',{name:'校准上下',exact:true}).click();
  await page.getByRole('button',{name:'取消校准',exact:true}).click();
  await page.waitForFunction(()=>DRCLeap.getState().phase==='stationary');
  assert.deepEqual(await page.evaluate(()=>DRCLeap.getState().upAxis),[0,-1]);
  assert.deepEqual(errors,[]);
 }finally{stop();await browser.close();}
});

test('edge-only plane panning, diagonal panning and stream interruption',async()=>{
 const {browser,page,errors}=await setup(),{data,stop}=await wire(page);
 try{
  await start(page);await unfold(page,data);
  const state=await page.evaluate(()=>DRCSphere.getState());
  data.hands=[hand('fist',100,160)];
  await page.waitForFunction(()=>DRCLeap.getState().panRate.every(v=>v<0));
  await page.waitForTimeout(250);
  const moved=await page.evaluate(()=>DRCSphere.getState());
  assert.ok(moved.scrollX<state.scrollX);assert.ok(moved.scrollY<state.scrollY);assert.equal(moved.yaw,state.yaw);assert.equal(moved.pitch,state.pitch);
  data.stale=true;await page.waitForFunction(()=>!DRCLeap.getState().handPresent);
  const frozen=await page.evaluate(()=>DRCSphere.getState());await page.waitForTimeout(250);
  assert.equal(await page.evaluate(()=>DRCSphere.getState().scrollX),frozen.scrollX);
  assert.equal(await page.evaluate(()=>DRCLeap.getState().lensVisible),false);
  assert.deepEqual(errors,[]);
 }finally{stop();await browser.close();}
});

test('a hand leaving the field decelerates to a very slow idle; a stationary reacquired hand stops it',async()=>{
 const {browser,page,errors}=await setup(),{data,stop}=await wire(page);
 try{
  await start(page);
  data.hands=[hand('open',50)];await page.waitForFunction(()=>DRCLeap.getState().yawRate>.39);
  const peak=await page.evaluate(()=>DRCLeap.getState().yawRate);assert.ok(peak>.2);
  data.hands=[];await page.waitForFunction(()=>!DRCLeap.getState().handPresent);
  await page.waitForTimeout(100);const decayed=await page.evaluate(()=>DRCLeap.getState().yawRate);
  assert.ok(decayed>0&&decayed<peak);await page.waitForTimeout(1400);
  const idle=await page.evaluate(()=>DRCLeap.getState().yawRate);assert.ok(idle>.002&&idle<.015);
  data.hands=[hand('open',-100)];await page.waitForFunction(()=>DRCLeap.getState().armed);await page.waitForTimeout(100);
  const rest=await page.evaluate(()=>DRCSphere.getState().yaw);await page.waitForTimeout(200);
  assert.equal(await page.evaluate(()=>DRCSphere.getState().yaw),rest);assert.deepEqual(errors,[]);
 }finally{stop();await browser.close();}
});

test('simulator uses the new gestures; mouse navigation remains usable with hand control disabled',async()=>{
 const {browser,page,errors}=await setup();
 try{
  await page.goto(BASE+'/sphere/index.html?leap=demo');await page.waitForFunction(()=>DRCSphere?.getState().ready);
  await page.getByRole('button',{name:'模拟体验',exact:true}).click();await page.waitForFunction(()=>DRCLeap.getState().armed&&DRCLeap.getState().target);
  assert.equal(await page.evaluate(()=>DRCLeap.getState().simulation),true);
  await page.getByRole('button',{name:'握拳',exact:true}).click();await page.waitForFunction(()=>DRCSphere.getState().mode==='category'&&DRCSphere.getState().ready);
  await page.getByRole('button',{name:'退出模拟',exact:true}).click();
  const start=await page.evaluate(()=>DRCSphere.getState().scrollY);
  await page.mouse.move(400,400);await page.mouse.wheel(0,120);await page.waitForTimeout(400);
  assert.ok(Math.abs(await page.evaluate(()=>DRCSphere.getState().scrollY)-start)>50);
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});

test('monitor and homepage load one SSE controller with current gesture telemetry',async()=>{
 const {browser,page,errors}=await setup();let telemetry=null;
 try{
  await page.addInitScript(()=>{
   window.__eventSourceCount=0;window.__fixtureHand={id:1,type:'right',palmPosition:[0,260,0],grabStrength:0,pinchStrength:0,extendedFingers:[true,true,true,true,true]};
   window.EventSource=class extends EventTarget{
    constructor(){super();window.__eventSourceCount++;let id=0;setTimeout(()=>this.dispatchEvent(new Event('open')),10);this.timer=setInterval(()=>this.dispatchEvent(new MessageEvent('message',{data:JSON.stringify({id:++id,trackingActive:true,hands:[window.__fixtureHand]})})),20);}
    close(){clearInterval(this.timer);}
   };
  });
  await page.route(BASE+'/**',async route=>{
   const pathname=new URL(route.request().url()).pathname;
   if(pathname==='/__leap/telemetry'){telemetry=route.request().postDataJSON();await route.fulfill({status:200,contentType:'application/json',body:'{"ok":true}'});return;}
   if(pathname==='/__leap/status'){await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({device:{connected:true,tracking:true,fps:119,hands:1},frame:{age_ms:3,hands:[]},browser:{...telemetry,online:Boolean(telemetry)},site:{ok:true,status:200,ms:35},events:[]})});return;}
   const aliases={'/__leap/dashboard':'leap-portal-bridge/monitor.html','/__leap/bridge.js':'leap-portal-bridge/bridge.js','/__leap/hand.js':'sphere/hand.js','/__leap/hand-input.js':'sphere/hand-input.js','/__leap/hand.css':'sphere/hand.css'};
   const file=path.join(ROOT,aliases[pathname]||(pathname==='/'?'index.html':pathname.slice(1)));
   try{
    let body=await fs.readFile(file);
    if(file.endsWith('.html')&&!pathname.startsWith('/__leap/'))body=Buffer.from(body.toString().replace('</head>','<script>window.DRCLeapConfig={stream:"/__leap/stream",telemetry:"/__leap/telemetry",autoConnect:true};</script><script defer src="/__leap/bridge.js"></script></head>'));
    await route.fulfill({status:200,contentType:MIME[path.extname(file)]||'application/octet-stream',body});
   }catch{await route.fulfill({status:404,body:'Unavailable fixture'});}
  });
  await page.goto(BASE+'/__leap/dashboard');
  await page.waitForFunction(()=>document.querySelector('#browser-state').textContent==='网页心跳正常',null,{timeout:15000});
  let child;
  for(const frame of page.frames())if(await frame.evaluate(()=>Boolean(window.DRCSphere))){child=frame;break;}
  assert.ok(child);await child.waitForFunction(()=>DRCSphere.getState().ready&&DRCLeap.getState().armed);
  assert.equal(await child.evaluate(()=>window.__eventSourceCount),1);
  await child.evaluate(()=>{window.__fixtureHand.grabStrength=1;window.__fixtureHand.extendedFingers=[false,false,false,false,false];});
  await child.waitForFunction(()=>DRCLeap.getState().lensVisible);
  await page.waitForTimeout(600);
  assert.equal(telemetry.mode,'category');assert.equal(telemetry.gesture,'fist');
  await page.screenshot({path:path.resolve(ROOT,'../.leap2-work/explore-monitor-preview.png'),fullPage:true});
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});

test('the original opening and category animation finish before gesture commands apply',async()=>{
 const {browser,page,errors}=await setup({reducedMotion:'no-preference'}),{data,stop}=await wire(page);
 try{
  await page.goto(BASE+'/sphere/index.html?leap=demo');await page.waitForFunction(()=>window.DRCLeap);
  assert.equal(await page.evaluate(()=>DRCSphere.getState().mode),'intro');
  assert.equal(await page.evaluate(()=>DRCSphere.confirm(0)),false);
  await page.getByRole('button',{name:'连接设备',exact:true}).click();data.hands=[hand('fist')];await page.waitForTimeout(400);
  assert.equal(await page.evaluate(()=>DRCSphere.getState().mode),'intro');
  data.hands=[hand()];await page.waitForFunction(()=>DRCSphere.getState().ready&&DRCLeap.getState().armed,null,{timeout:15000});
  await unfold(page,data);
  await pose(page,data,'open');await page.waitForFunction(()=>DRCSphere.getState().mode==='sphere'&&DRCSphere.getState().ready);
  assert.deepEqual(errors,[]);
 }finally{stop();await browser.close();}
});
