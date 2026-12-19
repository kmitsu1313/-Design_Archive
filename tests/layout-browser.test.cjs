const {test} = require('node:test');
const assert = require('node:assert/strict');
const {setup, BASE} = require('./browser-fixture.cjs');

const touch = {isMobile:true, hasTouch:true};

async function checkLayout(page, mobile) {
  const view = mobile ? '.home-shelf' : '.shelf9';
  const shelf = page.frameLocator('#library.active').locator(view);
  await shelf.waitFor({timeout:6000});
  const layouts = await page.evaluate(() => [document, ...Array.from(document.querySelectorAll('iframe'), f => f.contentDocument)]
    .map(doc => doc.documentElement.dataset.layout));
  assert.deepEqual(layouts, Array(3).fill(mobile ? 'mobile' : 'desktop'));
  return shelf;
}

test('desktop and tablet layout switches share a 40px return buffer across the portal', async () => {
  for (const [limit, options] of [[760, {}], [900, touch]]) {
    const {browser, page, errors} = await setup({...options, viewport:{width:limit+1, height:820}});
    try {
      await page.goto(BASE + '/?view=library');
      await checkLayout(page, false);
      await page.setViewportSize({width:limit, height:820});
      const shelf = await (await checkLayout(page, true)).elementHandle();
      await page.setViewportSize({width:limit+39, height:820});
      await checkLayout(page, true);
      assert.ok(await shelf.evaluate(node => node.isConnected));
      await page.setViewportSize({width:limit+40, height:820});
      await checkLayout(page, false);
      await page.setViewportSize({width:limit+1, height:820});
      await checkLayout(page, false);
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  }
});

test('a touch phone stays mobile in landscape, even above the tablet return width', async () => {
  const {browser, page, errors} = await setup({...touch, viewport:{width:430,height:960}});
  try {
    await page.goto(BASE + '/?view=library');
    const shelf = await (await checkLayout(page, true)).elementHandle();
    await page.setViewportSize({width:960,height:430});
    await checkLayout(page, true);
    assert.ok(await shelf.evaluate(node => node.isConnected));
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

// Safari 27.1 example viewports from https://webkit.org/blog/18486/webkit-features-for-safari-27-1/
test('foldable cover, inner portrait, inner landscape and split windows keep shelf controls visible', async () => {
  for (const [width,height,sw,sh,mobile] of [
    [382,580,466,678,true], [594,368,678,466,true], [669,867,669,951,true],
    [951,585,951,669,false], [385,571,951,669,true]
  ]) {
    const {browser, page, errors} = await setup({...touch, viewport:{width,height}, screen:{width:sw,height:sh}});
    try {
      await page.goto(BASE + '/?view=library');
      const shelf = await checkLayout(page, mobile);
      const visible = await shelf.evaluate(el => {
        const bottom = document.querySelector('.bottom-nav')?.getBoundingClientRect().top ?? innerHeight;
        const open = el.querySelector('.open-book, .shelf-actions7 a').getBoundingClientRect();
        return open.bottom <= bottom && open.right <= innerWidth;
      });
      assert.ok(visible, 'open button obscured at ' + width + 'x' + height);
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  }
});

test('a wide tablet can pinch the sphere, tap the layout picker and swipe both desktop book views', async () => {
  const {browser, page, errors} = await setup({...touch, viewport:{width:1180,height:820}});
  try {
    const session = await page.context().newCDPSession(page);
    async function send(type, points = []) {
      await session.send('Input.dispatchTouchEvent', {type, touchPoints:points.map(([x,y],id) => ({x,y,id}))});
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    }
    async function swipe(locator) {
      const box = await locator.boundingBox();
      const x = box.x + box.width / 2, y = box.y + box.height / 2;
      await send('touchStart', [[x,y]]);
      for (let i = 1; i <= 5; i++) await send('touchMove', [[x - 24*i,y]]);
      await send('touchEnd');
    }
    await page.goto(BASE + '/sphere/index.html');
    await page.waitForFunction(() => window.DRCSphere?.getState().ready);
    assert.equal(await page.locator('html').getAttribute('data-layout'), 'desktop');
    await send('touchStart', [[450,420],[730,420]]);
    await send('touchMove', [[390,420],[790,420]]);
    await send('touchEnd');
    const state = await page.evaluate(() => DRCSphere.getState());
    assert.ok(state.zoom > 1 && state.mode === 'sphere');
    assert.equal(await page.evaluate(() => visualViewport.scale), 1);
    await page.goto(BASE + '/library/desktop.html#home');
    const chosen = page.locator('.shelf-item7.chosen');
    const index = Number(await chosen.getAttribute('data-index9'));
    await swipe(chosen.locator('canvas[data-model8]'));
    assert.equal(Number(await chosen.getAttribute('data-index9')), index + 1);
    await page.locator('[data-action="arrange"]').tap();
    await page.locator('.layout-options [data-action="timeline"]').tap({timeout:3500});
    const card = page.locator('.orbit-card8.active');
    const next = await page.locator('.orbit-card8.active + .orbit-card8').getAttribute('href');
    await swipe(card);
    assert.equal(await card.getAttribute('href'), next);
    assert.equal(new URL(page.url()).hash, '#search');
    await card.tap();
    await page.locator('.detail7').waitFor({timeout:3500});
    assert.equal(new URL(page.url()).hash, next);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('a mouse wheel still turns books in a narrow computer window', async () => {
  const {browser, page, errors} = await setup({viewport:{width:710,height:880}});
  try {
    await page.goto(BASE + '/library/index.html#home');
    const open = page.locator('.open-book');
    const first = await open.getAttribute('href');
    await page.locator('.shelf-window').hover();
    await page.mouse.wheel(0, 120);
    await page.waitForFunction(first => document.querySelector('.open-book').getAttribute('href') !== first, first, {timeout:3000});
    await page.locator('.bottom-nav [href="#library"]').click();
    await page.locator('[data-view="timeline"]').click();
    const stage = page.locator('.timeline-stage');
    await stage.hover();
    const original = await stage.getAttribute('data-active-book');
    await page.mouse.wheel(0, 120);
    await page.waitForFunction(id => document.querySelector('.timeline-stage').dataset.activeBook !== id, original, {timeout:3000});
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
