const {test}=require('node:test');
const assert=require('node:assert/strict');
const {ExploreController,handPose,targetAt,edgePan}=require('../sphere/hand-input.js');
const poses={open:[true,true,true,true,true],fist:[false,false,false,false,false],index:[false,true,false,false,false]};
function rig(mode='sphere'){
 const input=new ExploreController();let now=0,hand={id:1,type:'right',palmPosition:[0,260,0],grabStrength:0,extendedFingers:poses.open};
 const context={mode,enabled:true,ready:true};
 function step(change={},ms=20){now+=ms;hand={...hand,...change};return input.update({hands:[hand],trackingActive:true},now,context);}
 function hold(pose='open',count=15){const outputs=[];for(let n=0;n<count;n++)outputs.push(step({grabStrength:pose==='fist'?1:0,extendedFingers:poses[pose]}));return outputs;}
 return {input,context,step,hold,get now(){return now},lost(ms=20){now+=ms;return input.update({hands:[]},now,context);}};
}

test('a small held offset keeps rotating even when the palm has zero velocity; returning to center stops immediately',()=>{
 const r=rig();r.hold();
 assert.ok(r.step({palmPosition:[20,260,0]}).yawRate>0);
 const held=r.hold('open',500);
 assert.ok(held.every(o=>o.yawRate>0&&o.pitchRate===0));
 const last=held.at(-1);
 assert.deepEqual(last.velocity,[0,0]);assert.deepEqual(last.offset,[20,0]);
 assert.ok(last.yawRate*180/Math.PI>4&&last.yawRate*180/Math.PI<6);
 const output=r.step({palmPosition:[0,260,0]});
 assert.equal(output.yawRate,0);assert.equal(output.pitchRate,0);assert.equal(output.phase,'stationary');
});
test('rotation depends on distance, not approach speed, and stays bounded in diagonal directions',()=>{
 function movement(x,y,steps=1){
  const r=rig();r.hold();
  for(let i=1;i<=steps;i++)r.step({palmPosition:[i*x/steps,260+i*y/steps,0]});
  const o=r.hold('open',75).at(-1);
  return Math.hypot(o.yawRate,o.pitchRate);
 }
 assert.ok(movement(10,0)>0);
 assert.ok(movement(10,0)<movement(40,0)&&movement(40,0)<movement(90,0));
 assert.ok(Math.abs(movement(40,0)-movement(40,0,50))<1e-8);
 assert.ok(Math.abs(movement(50,0)-movement(-30,40))<1e-8);
 assert.ok(Math.abs(movement(500,500)*180/Math.PI-70)<1e-8);
});
test('coming part way back slows the same direction, crossing center reverses it',()=>{
 const r=rig();r.hold();r.step({palmPosition:[95,260,0]});
 const peak=r.hold().at(-1).yawRate;
 const partial=r.step({palmPosition:[25,260,0]});
 assert.ok(partial.yawRate>0&&partial.yawRate<peak);
 assert.ok(r.step({palmPosition:[-50,260,0]}).yawRate<0);
 for(const [x,y] of [[0,35],[0,-35],[-20,20],[20,20],[20,-20],[-20,-20]]){
  const o=r.step({palmPosition:[x,260+y,0]});
  assert.equal(Math.sign(o.yawRate),Math.sign(x));assert.equal(Math.sign(o.pitchRate),Math.sign(y));
 }
});
test('initial centering waits for a steady hand and rejects small XY jitter and depth motion',()=>{
 const r=rig();
 for(let i=0;i<20;i++){
  const o=r.step({palmPosition:[i*9,320,0]});
  assert.equal(o.phase,'centering');assert.equal(o.yawRate,0);
 }
 assert.deepEqual(r.hold().at(-1).offset,[0,0]);
 for(const [dx,dy] of [[-4,5],[7,0],[0,-6]]){
  const o=r.step({palmPosition:[171+dx,320+dy,130]});
  assert.equal(o.yawRate,0);assert.equal(o.pitchRate,0);
 }
});
test('manual recentering uses the active open palm and does not change the lens',()=>{
 const r=rig();assert.equal(r.input.recenter(),false);
 r.hold();r.step({palmPosition:[38,305,15]});
 assert.equal(r.input.recenter(),true);
 const stopped=r.step();assert.deepEqual(stopped.offset,[0,0]);assert.equal(stopped.yawRate,0);assert.equal(stopped.pitchRate,0);
 assert.ok(r.step({palmPosition:[20,305,15]}).yawRate<0);
 r.context.mode='category';r.hold('fist');assert.equal(r.input.recenter(),false);
});
function learn(r,high,low,center=[0,260,0]){
 r.hold();r.input.startCalibration();
 for(const [point,step] of [[center,'up'],[high,'down'],[low,'return'],[center,null]]){
  const frames=[r.step({palmPosition:point}),...r.hold('open',24)];
  assert.ok(frames.every(o=>o.pitchRate===0&&o.yawRate===0&&!o.actions.length));
  assert.equal(r.input.calibration?.step??null,step);
 }
}
test('calibration separates up and down even if both have the same +149 mm depth error',()=>{
 const r=rig();
 learn(r,[0,409,-60],[0,409,60]);
 assert.deepEqual(r.input.upAxis,[0,-1]);
 for(const y of [409,260,380]){
  const up=r.step({palmPosition:[0,y,-35]});assert.ok(up.pitchRate>0);assert.deepEqual(up.offset,[0,35]);
  assert.ok(r.hold().every(o=>o.pitchRate>0));
  const down=r.step({palmPosition:[0,y,35]});assert.ok(down.pitchRate<0);assert.deepEqual(down.offset,[0,-35]);
  assert.ok(r.hold().every(o=>o.pitchRate<0));
  assert.equal(r.step({palmPosition:[0,y,0]}).pitchRate,0);
 }
});
test('a tilted or inverted sensor learns screen-up and rejects the perpendicular depth direction',()=>{
 for(const [y,z] of [[1,0],[-1,0],[.6,-.8],[.8,.6],[0,1]]){
  const r=rig();
  const point=(dy,depth=0)=>[0,260+y*dy-z*depth,z*dy+y*depth];
  learn(r,point(60),point(-60));
  assert.equal(r.step({palmPosition:point(0,120)}).pitchRate,0);
  assert.ok(r.step({palmPosition:point(45,30)}).pitchRate>0);
  assert.ok(r.step({palmPosition:point(-45,30)}).pitchRate<0);
  assert.equal(r.step({palmPosition:point(0,30)}).pitchRate,0);
 }
});
test('unequal reach during calibration does not favor the longer gesture',()=>{
 const r=rig();learn(r,[0,409,-60],[0,349,60]);
 assert.deepEqual(r.input.upAxis,[0,-1]);
 assert.equal(r.step({palmPosition:[0,409,0]}).pitchRate,0);
 assert.ok(r.step({palmPosition:[0,409,30]}).pitchRate<0);
});
test('calibration ignores gestures, small movements, and two samples on the same side of the center',()=>{
 const r=rig();r.hold();r.input.startCalibration();r.hold('open',22);
 assert.deepEqual(r.hold('fist',24).flatMap(o=>o.actions),[]);
 r.step({palmPosition:[140,270,0]});r.hold('open',35);
 assert.equal(r.input.calibration.step,'up');
 r.step({palmPosition:[0,320,0]});r.hold('open',22);
 r.step({palmPosition:[0,420,0]});r.hold('open',22);
 assert.equal(r.input.calibration.step,'down');
 r.lost();r.lost(400);assert.equal(r.input.calibration.step,'center');
 r.input.cancelCalibration();assert.equal(r.input.calibration,null);
 assert.deepEqual(r.input.upAxis,[1,0]);assert.equal(r.hold().at(-1).pitchRate,0);
});
test('a single large height spike or vertical noise during horizontal motion cannot start a flip',()=>{
 const r=rig();r.hold();
 assert.equal(r.step({palmPosition:[0,409,0]}).pitchRate,0);
 assert.equal(r.step({palmPosition:[0,260,0]}).pitchRate,0);
 assert.equal(r.step({palmPosition:[0,111,0]}).pitchRate,0);
 const o=r.step({palmPosition:[35,264,0]});assert.ok(o.yawRate>0);assert.equal(o.pitchRate,0);
 assert.ok(r.step({palmPosition:[0,310,0]}).pitchRate>0);
 assert.ok(r.step({palmPosition:[0,210,0]}).pitchRate<0);
});
test('new centers preserve the learned axis and the magnifier follows the same physical up direction',()=>{
 const r=rig();assert.equal(r.input.setUpAxis([0,0]),false);assert.equal(r.input.setUpAxis([NaN,1]),false);
 r.input.setUpAxis([0,-1]);r.hold();r.step({palmPosition:[30,370,80]});r.input.recenter();
 assert.equal(r.step({palmPosition:[30,260,80]}).pitchRate,0);
 assert.ok(r.step({palmPosition:[30,260,55]}).pitchRate>0);
 r.context.mode='category';r.hold('fist');
 assert.ok(r.step({palmPosition:[30,200,25]}).cursor[1]<.5);
 r.input.reset();assert.deepEqual(r.input.upAxis,[0,-1]);
});
test('a brief dropout or uncertain fingers do not change the center, but a long loss requires a new one',()=>{
 const r=rig();r.hold();r.step({palmPosition:[-36,260,0]});
 assert.equal(r.step({extendedFingers:[false,true,true,false,false],grabStrength:.5}).yawRate,0);
 assert.ok(r.hold().at(-1).yawRate<0);
 r.lost();assert.ok(r.hold().at(-1).yawRate<0);
 r.lost();r.lost(500);assert.equal(r.hold().at(-1).yawRate,0);
});
test('opening after browsing calibrates at the new position only after the transition finishes',()=>{
 const r=rig();r.hold();r.step({palmPosition:[50,250,0]});
 r.hold('fist');r.context.mode='category';r.hold('fist');
 r.step({palmPosition:[110,190,0]});r.hold('open');
 r.context.mode='sphere';r.context.ready=false;r.hold();
 r.context.ready=true;
 assert.equal(r.step({palmPosition:[-60,190,0]}).phase,'centering');
 const o=r.hold().at(-1);
 assert.deepEqual(o.offset,[0,0]);assert.equal(o.yawRate,0);assert.equal(o.pitchRate,0);
});
test('turning a wrist without translating the palm does not rotate the collection',()=>{
 const r=rig();r.hold();const output=r.step({palmNormal:[.9,-.1,.8]});assert.equal(output.yawRate,0);assert.equal(output.pitchRate,0);
});
test('one deliberate fist enters a category once; a short half-closed transition does not',()=>{
 const r=rig();r.hold();
 assert.deepEqual(r.step({grabStrength:.6,extendedFingers:[false,true,false,true,false]}).actions,[]);
 const events=r.hold('fist',30).flatMap(o=>o.actions);
 assert.deepEqual(events,[{type:'enter-category'}]);
});
test('2A: a fist moves the lens in two axes and never supplies sphere rotation',()=>{
 const r=rig('category');r.hold('fist');const output=r.step({palmPosition:[26,282,0]});
 assert.ok(output.cursor[0]>.5);assert.ok(output.cursor[1]<.5);assert.equal(output.yawRate,0);assert.equal(output.pitchRate,0);
});
test('the lens stays within the viewport',()=>{
 const r=rig('category');r.hold('fist');const output=r.step({palmPosition:[2000,2000,0]});
 assert.ok(output.cursor.every(v=>v>=.02&&v<=.98));
});
test('an index finger must follow a recognized fist before opening a detail',()=>{
 const r=rig('category');assert.deepEqual(r.hold('index',25).flatMap(o=>o.actions),[]);
 r.hold('fist');assert.deepEqual(r.hold('index',30).flatMap(o=>o.actions),[{type:'open-detail'}]);
});
test('brief finger-extension noise cannot select a book',()=>{
 const r=rig('category');r.hold('fist');r.hold('index',3);
 assert.deepEqual(r.hold('fist').flatMap(o=>o.actions),[]);
});
test('fist returns from detail and preserves the lens coordinates without a reacquisition jump',()=>{
 const r=rig('category');r.hold('fist');const before=r.step({palmPosition:[35,280,0]}).cursor;
 r.hold('index');r.context.mode='detail';r.hold('index');
 assert.deepEqual(r.hold('fist').flatMap(o=>o.actions),[{type:'return-plane'}]);
 r.context.mode='category';const returned=r.step({palmPosition:[-100,180,0]});assert.deepEqual(returned.cursor,before);
});
test('opening the hand returns to the sphere once',()=>{
 const r=rig('category');r.hold('fist');assert.deepEqual(r.hold('open',35).flatMap(o=>o.actions),[{type:'return-sphere'}]);
});
test('lost tracking releases the previous hand and a new hand cannot generate a positional jump',()=>{
 const r=rig();r.hold();r.step({palmPosition:[30,260,0]});r.lost(400);r.lost();
 const changed=r.step({id:2,palmPosition:[-180,350,0]});assert.equal(changed.yawRate,0);assert.equal(changed.armed,false);
 assert.equal(r.hold().at(-1).yawRate,0);
});
test('missing or invalid tracking cannot trigger a command',()=>{
 const r=rig();r.hold();assert.equal(r.step({palmPosition:[NaN,260,0]}).present,false);
 r.context.enabled=false;assert.deepEqual(r.hold('fist').flatMap(o=>o.actions),[]);
});
test('an older sender without finger extension flags never infers an index gesture',()=>{
 assert.equal(handPose({grabStrength:0,extendedFingers:[]}), 'open');
 assert.notEqual(handPose({grabStrength:.4}), 'index');
});
test('an extended index is recognized even when the remaining curled fingers produce high grip strength',()=>{
 assert.equal(handPose({grabStrength:.94,extendedFingers:poses.index}),'index');
 assert.equal(handPose({grabStrength:.1,extendedFingers:[true,false,true,true,true]}),'unknown');
});
test('central lens motion leaves the plane static; edges pan and diagonal edges combine',()=>{
 assert.deepEqual(edgePan([.5,.5],1000,800),[0,0]);
 assert.ok(edgePan([.97,.5],1000,800)[0]<0);
 assert.ok(edgePan([.02,.5],1000,800)[0]>0);
 assert.ok(edgePan([.97,.97],1000,800).every(v=>v<0));
});
test('selection requires a visible cover under the center, rather than a distant nearest book',()=>{
 const tiles=[{id:1,x:100,y:100,size:80,type:'books',opacity:1,front:true}];
 assert.equal(targetAt(tiles,110,110).id,1);
 assert.equal(targetAt(tiles,200,200),null);
 assert.equal(targetAt([{...tiles[0],front:false}],100,100),null);
});
