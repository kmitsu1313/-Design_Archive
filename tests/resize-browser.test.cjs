const {test} = require('node:test');
const assert = require('node:assert/strict');
const {setup, BASE} = require('./browser-fixture.cjs');

async function resizeInPlace(page, view, width, height) {
  const main = await page.locator(view).elementHandle();
  const nav = await page.locator('.drc-navigation').elementHandle();
  await page.setViewportSize({width, height});
  // Wait past the 200 ms canvas refresh, when the page used to be replaced.
  await page.waitForTimeout(300);
  assert.ok(await main.evaluate(el => el.isConnected), view + ' was rebuilt');
  assert.ok(await nav.evaluate(el => el.isConnected), 'toolbar was rebuilt');
}

test('desktop catalogue entrances run on navigation, never on resize or layout handoff', async () => {
  const {browser, page, errors} = await setup({reducedMotion:'no-preference'});
  try {
    await page.addInitScript(() => {
      window.entrances = 0;
      const animate = Element.prototype.animate;
      Element.prototype.animate = function(...args) {
        if (this.matches('.library7, .orbit-card8')) window.entrances++;
        return animate.apply(this, args);
      };
    });
    await page.goto(BASE + '/library/desktop.html#search');
    const entries = () => page.evaluate(() => window.entrances);
    const active = page.locator('.orbit-card8.active');
    await page.getByRole('button', {name:'下一本'}).click();
    const book = await active.getAttribute('href');
    const original = await entries();
    assert.ok(original > 0);
    await resizeInPlace(page, '.orbit8', 1170, 960);
    await resizeInPlace(page, '.orbit8', 940, 815);
    assert.equal(await entries(), original);
    assert.equal(await active.getAttribute('href'), book);
    assert.ok(await active.locator('canvas').evaluate(c => c.height === 2 * c.clientHeight));
    await page.setViewportSize({width:690, height:815});
    await page.locator('[data-timeline-book][aria-current="true"]').waitFor();
    assert.equal(await page.locator('[data-timeline-book][aria-current="true"]').getAttribute('href'), book);
    await page.setViewportSize({width:1260, height:850});
    await active.waitFor();
    assert.equal(await active.getAttribute('href'), book);
    assert.equal(await entries(), 0);
    assert.ok(await page.locator('.orbit8').evaluate(el => !el.getAnimations({subtree:true})
      .some(a => a.transitionProperty === 'transform' && a.effect.target.matches('.orbit-card8, .wheel-year8'))));
    assert.equal(page.url(), BASE + '/library/desktop.html#search');
    for (const [mode, selector, width] of [['grid','.flat-grid8',1120], ['list','.list-layout8',920]]) {
      const previous = await entries();
      await page.locator('.layout-picker > button').hover();
      await page.locator('[data-action="' + mode + '"]').click();
      await page.locator(selector).waitFor();
      assert.equal(await entries(), previous + 1);
      await resizeInPlace(page, selector, width, 880);
      assert.equal(await entries(), previous + 1);
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('resizing keeps the selected shelf book, rotated cover and reading desk in place', async () => {
  const {browser, page, errors} = await setup();
  try {
    await page.goto(BASE + '/library/desktop.html#home');
    await page.getByRole('button', {name:'下一本'}).click();
    const chosen = page.locator('.shelf-item7.chosen');
    const index = await chosen.getAttribute('data-index9');
    await resizeInPlace(page, '.shelf9', 1160, 820);
    assert.equal(await chosen.getAttribute('data-index9'), index);
    await page.goto(BASE + '/library/desktop.html#detail/wendao');
    const cover = page.locator('.detail-object7 canvas').first();
    const {x, y, width, height} = await cover.boundingBox();
    const original = await cover.getAttribute('data-angle');
    await page.mouse.move(x + width / 2, y + height / 2);
    await page.mouse.down();
    await page.mouse.move(x + width / 2 + 55, y + height / 2 + 25);
    await page.mouse.up();
    const angle = await cover.getAttribute('data-angle');
    assert.notEqual(angle, original);
    await resizeInPlace(page, '.detail7', 950, 730);
    assert.equal(await cover.getAttribute('data-angle'), angle);
    await page.evaluate(() => saveBook7('wendao'));
    await page.goto(BASE + '/library/desktop.html#shelf');
    await resizeInPlace(page, '.desk7 .library-card7', 1230, 830);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
