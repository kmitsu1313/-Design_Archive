const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Controller, validHands, chooseTarget } = require('../sphere/hand-input.js');
const hand = (overrides = {}) => ({ id: 1, type: 'right', palmPosition: [0, 260, 0], pinchStrength: 0, grabStrength: 0, ...overrides });
const context = { mode: 'sphere', enabled: true };
function setup() {
 const controller = new Controller();
 let time = 0;
 function tick(hands = [hand()], count = 1, custom = context) {
  const result = [];
  for (let i = 0; i < count; i++) {
   time += 20;
   result.push(controller.update({ hands }, time, custom));
  }
  return result;
 }
 tick([hand()], 12);
 return { controller, tick };
}
test('rejects malformed tracking data without accepting string coordinates', () => {
 for (const item of [null, {}, { hands: null }, { hands: [hand({ palmPosition: [NaN, 2, 3] })] },
  { hands: [hand({ palmPosition: ['0', 2, 3] })] }, { hands: [hand({ grabStrength: undefined })] }]) {
  assert.equal(validHands(item).length, 0);
 }
});
test('reacquiring an already pinched hand cannot select until opened', () => {
 const controller = new Controller();
 let now = 0;
 for (let i = 0; i < 40; i++) assert.equal(controller.update({ hands: [hand({ pinchStrength: 1 })] }, now += 20, context).actions.length, 0);
 for (let i = 0; i < 12; i++) controller.update({ hands: [hand()] }, now += 20, context);
 const actions = [];
 for (let i = 0; i < 40; i++) actions.push(...controller.update({ hands: [hand({ pinchStrength: 1 })] }, now += 20, context).actions);
 assert.equal(actions.filter(x => x.type === 'confirm').length, 1);
});
test('holds trigger once; release permits the next selection', () => {
 const { tick } = setup();
 assert.equal(tick([hand({ pinchStrength: 1 })], 40).flatMap(x => x.actions).filter(x => x.type === 'confirm').length, 1);
 tick([hand()], 12);
 assert.equal(tick([hand({ pinchStrength: 1 })], 15).flatMap(x => x.actions).filter(x => x.type === 'confirm').length, 1);
});
test('a brief pinch is ignored, and score noise does not produce another click', () => {
 const { tick } = setup();
 const actions = tick([hand({ pinchStrength: 1 })], 3).flatMap(x => x.actions);
 tick([hand()], 2);
 assert.equal(actions.length, 0);
 const held = tick([hand({ pinchStrength: 1 })], 10).flatMap(x => x.actions);
 held.push(...tick([hand({ pinchStrength: .65 })], 3).flatMap(x => x.actions));
 held.push(...tick([hand({ pinchStrength: 1 })], 15).flatMap(x => x.actions));
 assert.equal(held.filter(x => x.type === 'confirm').length, 1);
});
test('a fist with high pinch confidence only produces a single back action', () => {
 const { tick } = setup();
 const actions = tick([hand({ pinchStrength: 1, grabStrength: 1 })], 40).flatMap(x => x.actions);
 assert.deepEqual(actions.map(x => x.type), ['back']);
});
test('tracks one hand consistently; changing hand identity rebases movement', () => {
 const { tick } = setup();
 const other = hand({ id: 2, palmPosition: [200, 400, 0] });
 assert.equal(tick([other])[0].actions.length, 0);
 const result = tick([other, hand({ id: 1, palmPosition: [-200, 200, 0] })])[0];
 assert.equal(result.handId, 2);
 assert.equal(result.actions.length, 0);
});
test('loss, disabled input, and context changes do not carry gesture state forward', () => {
 const { tick } = setup();
 tick([hand({ pinchStrength: 1 })], 4);
 tick([], 1);
 assert.equal(tick([hand({ pinchStrength: 1 })], 30).flatMap(x => x.actions).length, 0);
 tick([hand()], 12);
 assert.equal(tick([hand({ pinchStrength: 1 })], 20, { mode: 'category', enabled: false }).flatMap(x => x.actions).length, 0);
 assert.equal(tick([hand({ pinchStrength: 1 })], 20, { mode: 'category', enabled: true }).flatMap(x => x.actions).length, 0);
});
test('open-palm translation maps to rotation or panning depending on context', () => {
 const { tick } = setup();
 const result = tick([hand({ palmPosition: [20, 280, 0] })])[0];
 assert.equal(result.actions[0].type, 'rotate');
 assert.ok(result.actions[0].dx > 0 && result.actions[0].dy > 0);
 tick([hand()], 12, { mode: 'detail', enabled: true });
 assert.equal(tick([hand({ palmPosition: [30, 260, 0] })], 1, { mode: 'detail', enabled: true })[0].actions[0].type, 'pan');
});
test('two open hands zoom; removing the second hand does not rotate', () => {
 const { tick } = setup();
 tick([hand(), hand({ id: 2, type: 'left', palmPosition: [150, 260, 0] })]);
 const zoom = tick([hand(), hand({ id: 2, type: 'left', palmPosition: [180, 260, 0] })])[0];
 assert.equal(zoom.actions[0].type, 'zoom');
 assert.ok(zoom.actions[0].factor > 1);
 assert.equal(tick([hand({ palmPosition: [30, 260, 0] })])[0].actions.length, 0);
});
test('center targeting excludes back-facing, transparent and distant items and has hysteresis', () => {
 const item = (id, x, extra = {}) => ({ id, x, y: 400, front: true, opacity: 1, rank: id, ...extra });
 const items = [item(1, 500, { front: false }), item(2, 505, { opacity: .1 }), item(3, 510), item(4, 520)];
 assert.equal(chooseTarget(items, 1000, 800, null).id, 3);
 assert.equal(chooseTarget(items, 1000, 800, 4).id, 4);
 assert.equal(chooseTarget([item(1, 100)], 1000, 800, null), null);
});
