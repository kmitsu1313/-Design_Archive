const { test } = require('node:test');
const assert = require('node:assert/strict');
const { TiltController } = require('../sphere/hand-input.js');
const context = { enabled: true };
function hand(roll = 0, pitch = 0, grab = 0, id = 1) {
 const r = roll * Math.PI / 180, p = pitch * Math.PI / 180;
 return { id, type: 'right', palmPosition: [0,260,0], palmNormal: [Math.sin(r)*Math.cos(p),-Math.cos(r)*Math.cos(p),Math.sin(p)], pinchStrength: 0, grabStrength: grab };
}
function setup() {
 const controller = new TiltController(); let time = 0;
 function tick(hands = [hand()], count = 1, enabled = true) {
  const result = [];
  for (let i = 0; i < count; i++) result.push(controller.update({ hands }, time += 20, { enabled }));
  return result;
 }
 tick([hand()], 20);
 return { controller, tick, now:()=>time };
}
test('natural open hand calibrates without a startup turn', () => {
 const { tick } = setup(); const out = tick()[0];
 assert.equal(out.armed,true); assert.equal(out.yawRate,0); assert.equal(out.pitchRate,0);
});
test('small tilt controls the two axes continuously and symmetrically', () => {
 const { tick }=setup();
 const right=tick([hand(8,0)],20).at(-1);
 assert.ok(right.yawRate>0&&right.yawRate<28*Math.PI/180);assert.equal(right.pitchRate,0);
 const left=tick([hand(-8,0)],30).at(-1);assert.ok(left.yawRate<0);
 const pitch=tick([hand(0,8)],30).at(-1);assert.ok(pitch.pitchRate>0);
});
test('dead zone suppresses small neutral noise', () => {
 const {tick}=setup();for(const tilt of [1,-1,2,-2,1.5]){const out=tick([hand(tilt,tilt)],3).at(-1);assert.equal(out.yawRate,0);assert.equal(out.pitchRate,0);}
});
test('closing hand stops immediately before any double-grip confirmation', () => {
 const {tick}=setup();assert.ok(tick([hand(12)],20).at(-1).yawRate>0);
 const stopped=tick([hand(12,0,.6)])[0];assert.equal(stopped.paused,true);assert.equal(stopped.yawRate,0);
 const one=tick([hand(12,0,1)],20);
 assert.equal(one.flatMap(x=>x.actions).length,0);
 assert.equal(one.at(-1).phase,'paused');
});
test('reopening resumes tilt without waiting for the double-grip window', () => {
 const {tick}=setup();tick([hand(10)],20);tick([hand(10,0,1)],8);
 const reopened=tick([hand(10)],7).at(-1);
 assert.equal(reopened.paused,false);assert.ok(reopened.yawRate>0);assert.equal(reopened.grabCount,1);
});
test('two deliberate grips separated by an open hand produce one detail action', () => {
 const {tick}=setup();const actions=[];
 actions.push(...tick([hand(0,0,1)],9).flatMap(x=>x.actions));
 actions.push(...tick([hand()],7).flatMap(x=>x.actions));
 actions.push(...tick([hand(0,0,1)],60).flatMap(x=>x.actions));
 assert.deepEqual(actions,[{type:'open-detail'}]);
});
test('holding a fist or oscillating its score never counts as a second grip', () => {
 const {tick}=setup();const actions=[];
 for(const strength of [1,.65,1,.6,1])actions.push(...tick([hand(0,0,strength)],15).flatMap(x=>x.actions));
 assert.equal(actions.length,0);
});
test('brief partial grips do not open a detail', () => {
 const {tick}=setup();const actions=[];
 for(let i=0;i<3;i++){actions.push(...tick([hand(0,0,1)],3).flatMap(x=>x.actions));tick([hand()],6);}
 assert.equal(actions.length,0);
});
test('widely separated grips are two pauses instead of a double action', () => {
 const {tick}=setup();tick([hand(0,0,1)],9);tick([hand()],55);
 assert.equal(tick([hand(0,0,1)],9).flatMap(x=>x.actions).length,0);
});
test('tracking loss cancels motion and the incomplete double-grip gesture', () => {
 const {tick}=setup();tick([hand(0,0,1)],9);
 assert.equal(tick([])[0].yawRate,0);
 assert.equal(tick([hand(15,0,1)],20).flatMap(x=>x.actions).length,0);
 assert.equal(tick([hand(15)],25).at(-1).yawRate,0);
});
test('extreme tilt pauses rather than requiring the user to turn the palm over', () => {
 const {tick}=setup();const out=tick([hand(48)],30).at(-1);
 assert.equal(out.phase,'angle-limit');assert.equal(out.yawRate,0);
});
test('inactive pages cannot receive hand actions', () => {
 const {tick}=setup();const out=tick([hand(10,0,1)],20,false);
 assert.equal(out.flatMap(x=>x.actions).length,0);assert.ok(out.every(x=>x.yawRate===0&&!x.armed));
});
test('reacquiring another hand and explicit calibration start from zero', () => {
 const {controller,tick}=setup();tick([hand(12)],20);
 assert.equal(tick([hand(16,0,0,5)])[0].armed,false);
 tick([hand(16,0,0,5)],25);assert.equal(tick([hand(16,0,0,5)])[0].yawRate,0);
 controller.calibrate();assert.equal(tick([hand(12)])[0].armed,false);
});
