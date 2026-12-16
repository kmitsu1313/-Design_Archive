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

test('1B: movement rotates; holding a displaced hand stops without returning to an origin',()=>{
 const r=rig();r.hold();
 assert.ok(r.step({palmPosition:[20,260,0]}).yawRate>0);
 const output=r.hold('open',10).at(-1);
 assert.equal(output.yawRate,0);assert.equal(output.pitchRate,0);assert.equal(output.phase,'stationary');
});
test('faster translation yields a faster rotation, including diagonals',()=>{
 function movement(delta){const r=rig();r.hold();let result;for(let i=1;i<=8;i++)result=r.step({palmPosition:[i*delta,260+i*delta,0]});return result;}
 const slow=movement(1),fast=movement(4);
 assert.ok(fast.yawRate>slow.yawRate);assert.ok(fast.pitchRate>0);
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
