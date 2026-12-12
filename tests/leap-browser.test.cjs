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

test('simulator completes selection, detail and two-level return; ordinary mouse drag still works', async () => {
 const { browser, page, errors } = await setup();
 try {
  await page.goto('http://127.0.0.1:8080/sphere/index.html');
  await page.waitForFunction(() => window.DRCSphere?.getState().ready);
  const before = await page.evaluate(() => DRCSphere.getState().yaw);
  await page.mouse.move(500, 350);
  await page.mouse.down();
  await page.mouse.move(580, 370, { steps: 5 });
  await page.mouse.up();
  assert.notEqual(await page.evaluate(() => DRCSphere.getState().yaw), before);
  await page.getByRole('button', { name: '模拟体验', exact: true }).click();
  await page.waitForFunction(() => DRCLeap.getState().armed && DRCLeap.getState().target);
  await page.waitForTimeout(220);
  await page.getByRole('button', { name: '捏合选取', exact: true }).click();
  await page.waitForFunction(() => DRCSphere.getState().mode === 'category' && DRCSphere.getState().ready);
  await page.waitForFunction(() => DRCLeap.getState().armed && DRCLeap.getState().target);
  await page.waitForTimeout(220);
  await page.getByRole('button', { name: '捏合选取', exact: true }).click();
  await page.waitForFunction(() => DRCSphere.getState().mode === 'detail');
  await page.getByRole('button', { name: '握拳返回', exact: true }).click();
  await page.waitForFunction(() => !document.querySelector('#detail').open);
  await page.waitForFunction(() => DRCLeap.getState().armed);
  await page.getByRole('button', { name: '握拳返回', exact: true }).click();
  await page.waitForFunction(() => DRCSphere.getState().mode === 'sphere' && DRCSphere.getState().ready);
  assert.deepEqual(errors, []);
 } finally { await browser.close(); }
});

test('wire frames drive rotation and zoom; reconnecting while pinched cannot select; hidden and search contexts stop input', async () => {
 const { browser, page, errors } = await setup();
 let frame = { hands: [{ ...HAND }] }, routes = [], timers = [];
 try {
  await page.routeWebSocket('ws://127.0.0.1:6437/**', route => {
   routes.push(route);
   const timer = setInterval(() => { try { route.send(JSON.stringify(frame)); } catch {} }, 20);
   timers.push(timer);
   route.onClose(() => clearInterval(timer));
  });
  await page.goto('http://127.0.0.1:8080/sphere/index.html');
  await page.waitForFunction(() => window.DRCSphere?.getState().ready);
  await page.getByRole('button', { name: '连接手势', exact: true }).click();
  await page.waitForFunction(() => DRCLeap.getState().armed);
  const initial = await page.evaluate(() => DRCSphere.getState());
  frame = { hands: [{ ...HAND, palmPosition: [60, 300, 0] }] };
  await page.waitForFunction(before => Math.abs(DRCSphere.getState().yaw - before) > .15, initial.yaw);
  assert.ok(Math.abs((await page.evaluate(() => DRCSphere.getState().pitch)) - initial.pitch) > .05);
  frame = { hands: [{ ...HAND }, { ...HAND, id: 2, type: 'left', palmPosition: [-150, 260, 0] }] };
  await page.waitForTimeout(120);
  frame.hands[1].palmPosition = [-250, 260, 0];
  await page.waitForFunction(() => DRCSphere.getState().zoom > 1.05);
  frame = { hands: [{ ...HAND, pinchStrength: 1 }] };
  routes.at(-1).close({ code: 1000, reason: 'test reconnect' });
  await page.waitForFunction(() => DRCLeap.getState().connection === 'connected');
  await page.waitForTimeout(1500);
  assert.ok(routes.length >= 2);
  assert.equal(await page.evaluate(() => DRCSphere.getState().mode), 'sphere');
  frame = { hands: [{ ...HAND }] };
  await page.waitForFunction(() => DRCLeap.getState().armed);
  await page.evaluate(() => dispatchEvent(new CustomEvent('drc:sphere-search', { detail: true })));
  const paused = await page.evaluate(() => DRCSphere.getState().yaw);
  frame = { hands: [{ ...HAND, palmPosition: [190, 400, 0], pinchStrength: 1 }] };
  await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => DRCSphere.getState().yaw), paused);
  assert.equal(await page.evaluate(() => DRCSphere.getState().mode), 'sphere');
  await page.evaluate(() => dispatchEvent(new CustomEvent('drc:sphere-search', { detail: false })));
  frame = { hands: [{ ...HAND }] };
  await page.waitForFunction(() => DRCLeap.getState().armed);
  await page.evaluate(() => postMessage({ type: 'drc:sphere-visible', visible: false }, '*'));
  await page.waitForFunction(() => !DRCSphere.getState().visible);
  await page.locator('.leap-dock').waitFor({ state: 'hidden' });
  frame = { hands: [] };
  await page.waitForFunction(() => document.querySelectorAll('.tile.leap-focused').length === 0);
  assert.deepEqual(errors, []);
 } finally {
  for (const timer of timers) clearInterval(timer);
  await browser.close();
 }
});

test('intro ignores hand actions and allows control after the authored opening finishes', async () => {
 const { browser, page, errors } = await setup({ reducedMotion: 'no-preference' });
 try {
  await page.goto('http://127.0.0.1:8080/sphere/index.html');
  await page.waitForFunction(() => window.DRCSphere);
  const intro = await page.evaluate(() => ({ state: DRCSphere.getState(), result: DRCSphere.confirm(0), rotate: DRCSphere.rotate(.1, .1) }));
  assert.equal(intro.state.mode, 'intro');
  assert.equal(intro.result, false);
  assert.equal(intro.rotate, false);
  await page.waitForFunction(() => DRCSphere.getState().ready, null, { timeout: 15000 });
  await page.evaluate(() => { DRCSphere.setHandPresent(true); for (let i = 0; i < 20; i++) DRCSphere.rotate(.12, .12); });
  const turned = await page.evaluate(() => DRCSphere.getState());
  assert.ok(Number.isFinite(turned.yaw) && Number.isFinite(turned.pitch));
  assert.ok(Math.abs(turned.pitch) > 1);
  const fullTurn = await page.evaluate(() => { for (let i = 0; i < 60; i++) DRCSphere.rotate(.12, .12); return DRCSphere.getState(); });
  assert.ok(Number.isFinite(fullTurn.pitch) && Math.abs(fullTurn.pitch) <= Math.PI);
  await page.getByRole('button', { name: '球体复位', exact: true }).click();
  assert.equal(await page.evaluate(() => DRCSphere.getState().zoom), 1);
  assert.deepEqual(errors, []);
 } finally { await browser.close(); }
});
