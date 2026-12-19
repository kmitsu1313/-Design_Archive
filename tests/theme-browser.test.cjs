const {test} = require('node:test');
const assert = require('node:assert/strict');
const {setup, BASE} = require('./browser-fixture.cjs');

const dark = 'rgb(17, 18, 20)';
const surface = locator => locator.evaluate(node => getComputedStyle(node).backgroundColor);

test('only the timeline extends to both viewport edges, keeping its year labels intact', async () => {
  const {browser, page, errors} = await setup();
  try {
    await page.goto(BASE + '/library/desktop.html#search');
    const timeline = page.locator('.orbit8');
    await timeline.waitFor();
    await page.evaluate(() => setOrbit8(5));
    for (const width of [810, 1024, 1492, 1920]) {
      await page.setViewportSize({width, height:986});
      const bounds = await timeline.evaluate(el => {
        const {left, right, top} = el.getBoundingClientRect();
        const years = [...el.querySelectorAll('.wheel-year8')].filter(year => {
          const rect = year.getBoundingClientRect();
          return getComputedStyle(year).visibility === 'visible' && rect.right > left && rect.bottom > top;
        });
        return [left, right, document.documentElement.scrollWidth, years.length,
          years.every(year => year.getBoundingClientRect().left >= left)];
      });
      assert.deepEqual(bounds, [0, width, width, 3, true]);
    }
    for (const [mode, view] of [['grid', '.flat-grid8'], ['list', '.list-layout8']]) {
      await page.locator('.layout-picker > button').hover();
      await page.locator('[data-action="' + mode + '"]').click();
      await page.locator(view).waitFor();
      const padding = await page.locator('.library7').evaluate(el => parseFloat(getComputedStyle(el).paddingLeft));
      assert.ok(Math.abs(padding - 1920 * .031) < 1);
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('the palette animates independently of the live books and respects reduced motion', async () => {
  const {browser, page, errors} = await setup({reducedMotion:'no-preference'});
  try {
    await page.goto(BASE + '/library/desktop.html#search');
    const status = page.locator('#orbit-status8');
    const before = await status.textContent();
    const toggle = page.locator('.theme-toggle');
    const durations = await toggle.evaluate(button => {
      button.click();
      const duration = (selector, property) => document.querySelector(selector).getAnimations()
        .find(animation => animation.transitionProperty === property)?.effect.getTiming().duration;
      return [duration('.library7', 'background-color'), duration('.library7', 'color'),
        duration('.wheel-circle8', 'border-top-color'), duration('.theme-toggle svg', 'transform')];
    });
    assert.deepEqual(durations, [400, 400, 400, 300]);
    assert.equal(await status.textContent(), before);
    await page.getByRole('button', {name:'下一本'}).click();
    assert.notEqual(await status.textContent(), before);
    await toggle.click();
    await page.waitForFunction(() => !document.documentElement.classList.contains('theme-changing'));
    assert.equal(await surface(page.locator('.library7')), 'rgb(255, 255, 255)');
    await page.emulateMedia({reducedMotion:'reduce'});
    await toggle.click();
    assert.equal(await surface(page.locator('.library7')), dark);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('hovering the planet during a theme change keeps its icon in sync with the toolbar', async () => {
  const {browser, page, errors} = await setup({reducedMotion:'no-preference'});
  try {
    await page.goto(BASE + '/library/desktop.html#search');
    const toggle = page.locator('.drc-navigation .theme-toggle');
    const planet = page.getByRole('button', {name:'球形空间'});
    for (const mode of ['dark', 'light']) {
      await toggle.click();
      await planet.hover();
      const mismatch = await planet.evaluate(async button => {
        const bar = button.closest('nav');
        const icon = button.querySelector('svg');
        do {
          const expected = getComputedStyle(bar).color;
          const actual = getComputedStyle(icon).stroke;
          if (actual !== expected) return {actual, expected};
          await new Promise(requestAnimationFrame);
        } while (document.documentElement.classList.contains('theme-changing'));
        return null;
      });
      assert.equal(mismatch, null, mode + ' mode: ' + JSON.stringify(mismatch));
      await page.waitForFunction(() =>
        getComputedStyle(document.querySelector('[data-action="planet"] .nav-label')).opacity === '1'
      );
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('touch controls and the open collection menu change colour with their page', async () => {
  const {browser, page, errors} = await setup({
    viewport:{width:390,height:844}, isMobile:true, hasTouch:true, reducedMotion:'no-preference'
  });
  try {
    async function checkSwitch(paints) {
      const toggle = page.locator('.theme-toggle');
      await toggle.evaluate((button, paints) => {
        const read = () => paints.map(([selector, property]) => getComputedStyle(document.querySelector(selector))[property]);
        window.beforeSwitch = read();
        button.addEventListener('click', () => { window.firstFrame = read(); }, {once:true});
      }, paints);
      await toggle.tap();
      const [before, first] = await page.evaluate(() => [window.beforeSwitch, window.firstFrame]);
      assert.deepEqual(first, before);
      await page.waitForFunction(() => !document.documentElement.classList.contains('theme-changing'));
      for (const [index, [selector, property]] of paints.entries()) {
        const after = await page.locator(selector).first().evaluate((el, key) => getComputedStyle(el)[key], property);
        assert.notEqual(after, before[index], selector + ' ' + property);
      }
    }
    await page.goto(BASE + '/sphere/index.html');
    await page.locator('[data-action="collection"]').tap();
    await page.locator('[data-category="documents"]').waitFor();
    await checkSwitch([['.category-strip', 'backgroundColor'], ['[data-category="documents"]', 'color']]);
    assert.equal(await page.locator('[data-action="collection"] .nav-label').evaluate(el => getComputedStyle(el).opacity), '0');
    await page.goto(BASE + '/library/index.html#library');
    await page.locator('.library-view-switch').waitFor();
    await checkSwitch([
      ['.sphere-link', 'color'], ['.search-form', 'backgroundColor'], ['.chip[aria-pressed="true"]', 'color'],
      ['.library-view-switch button[aria-pressed="true"]', 'backgroundColor'], ['.card-art', 'backgroundColor'],
      ['.sort select', 'color']
    ]);
    await page.locator('[data-view="timeline"]').tap();
    await checkSwitch([['.timeline-years button', 'color'], ['.timeline-rule', 'backgroundColor']]);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('passing over documents during the desktop theme fade defers image contrast and brief tooltips', async () => {
  const {browser, page, errors} = await setup();
  try {
    await page.goto(BASE + '/sphere/index.html');
    await page.waitForFunction(() => window.DRCSphere?.getState().ready);
    // Skip the sphere introduction, then use normal theme and hover motion.
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.locator('[data-action="collection"]').click();
    const documents = page.locator('[data-category="documents"]');
    await documents.hover({trial:true});
    const point = await page.evaluate(() => DRCSphere.targets().find(({type, x, y}) =>
      type === 'documents' && y > 150 && document.elementFromPoint(x, y)?.closest('.tile.paper')
    ));
    assert.ok(point);
    await page.locator('.theme-toggle').click();
    await documents.hover();
    const delay = await documents.locator('.nav-label').evaluate(el => parseFloat(getComputedStyle(el).transitionDelay));
    assert.ok(delay > 0);
    await page.mouse.move(point.x, point.y);
    const photo = page.locator('.tile.paper:hover img').first();
    assert.equal(await photo.evaluate(el => getComputedStyle(el).filter), 'none');
    await page.waitForFunction(() => {
      const photo = document.querySelector('.tile.paper:hover img');
      return photo && getComputedStyle(photo).filter.startsWith('contrast(');
    }, null, {timeout:2500});
    await documents.click();
    await page.waitForFunction(() => DRCSphere.getState().category === 'documents');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('theme persists across reload and follows the sphere, About and shelf without changing selection', async () => {
  const {browser, page, errors} = await setup();
  try {
    await page.goto(BASE);
    const sphere = page.frameLocator('#sphere');
    const toggle = sphere.getByRole('button', {name:'切换到深色模式'});
    await toggle.press('Enter');
    assert.equal(await surface(page.locator('body')), dark);
    await page.reload();
    await sphere.getByRole('button', {name:'切换到浅色模式'}).waitFor();
    assert.equal(await surface(sphere.locator('body')), dark);
    await sphere.locator('.sphere-brand').click();
    const about = page.frameLocator('#introduction').locator('#center-introduction[open]');
    await about.waitFor();
    assert.equal(await surface(about), dark);
    await about.locator('.introduction-close').click();
    await page.locator('#sphere.active').waitFor();
    await sphere.locator('[data-action="collection"]').click();
    await sphere.locator('[data-category="books"]').click();
    const shelf = page.frameLocator('#library.active');
    const chosen = shelf.locator('.shelf-item7.chosen');
    await chosen.waitFor();
    assert.equal(await surface(shelf.locator('.shelf9')), dark);
    await shelf.getByRole('button', {name:'下一本'}).click();
    const selected = await chosen.getAttribute('data-index9');
    await shelf.getByRole('button', {name:'切换到浅色模式'}).click();
    assert.equal(await chosen.getAttribute('data-index9'), selected);
    await shelf.locator('[data-action="planet"]').click();
    await toggle.waitFor();
    assert.equal(await surface(sphere.locator('body')), 'rgb(255, 255, 255)');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('narrow mobile toolbar fits, including when storage is blocked', async () => {
  const {browser, page, errors} = await setup({viewport:{width:320,height:768},isMobile:true,hasTouch:true});
  try {
    await page.addInitScript(() => Object.defineProperty(window,'localStorage',{
      get(){throw new DOMException('Blocked','SecurityError');}
    }));
    await page.goto(BASE);
    const sphere = page.frameLocator('#sphere');
    const theme = sphere.locator('.theme-toggle');
    await theme.tap();
    const bounds = await sphere.locator('.sphere-brand, .drc-navigation > button').evaluateAll(
      nodes => nodes.map(node => node.getBoundingClientRect().toJSON())
    );
    assert.equal(bounds.length,5);
    assert.ok(bounds.every((r,i) => r.left >= (i ? bounds[i-1].right : 0) && r.right <= 320));
    await sphere.locator('[data-action="collection"]').tap();
    await sphere.locator('[data-category="books"]').tap();
    const mobile = page.frameLocator('#library.active');
    const second = mobile.getByRole('button', {name:'切换到浅色模式'});
    await second.waitFor();
    assert.equal(await surface(mobile.locator('body')), dark);
    await second.tap();
    await mobile.locator('.sphere-link').tap();
    await sphere.getByRole('button', {name:'切换到深色模式'}).waitFor();
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('changing the theme leaves the selected gallery item and its preview open', async () => {
  const {browser, page, errors} = await setup();
  try {
    await page.goto(BASE + '/sphere/index.html');
    await page.waitForFunction(() => window.DRCSphere?.getState().ready);
    await page.locator('[data-action="collection"]').click();
    await page.locator('.category-strip [data-category="images"]').click();
    await page.waitForFunction(() => DRCSphere.getState().mode === 'category' && DRCSphere.getState().ready);
    await page.evaluate(() => DRCSphere.confirm(DRCSphere.targets()[0].id));
    const card = page.locator('#detail[open]');
    await card.waitFor();
    const title = await card.locator('h1').textContent();
    await page.locator('.theme-toggle').click();
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
    assert.equal(await page.evaluate(() => DRCSphere.getState().mode), 'detail');
    assert.equal(await card.locator('h1').textContent(),title);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('a book opened in dark mode recovers its own palette without replacing the reader', async () => {
  const {browser, page, errors} = await setup();
  try {
    await page.goto(BASE + '/library/desktop.html#detail/wendao');
    const body = page.locator('body');
    const original = await surface(body);
    await page.locator('.drc-navigation .theme-toggle').click();
    await page.locator('.detail-object7 canvas').first().click();
    const reader = page.locator('#hongqi-reader-overlay');
    await reader.getByText('再次点击书本，翻开阅读').waitFor();
    await reader.locator('.hk-original-model').click();
    await reader.locator('[data-hk-zoom]').waitFor();
    const model = await reader.locator('.hk-original-model').elementHandle();
    assert.equal(await surface(reader),dark);
    await reader.locator('.theme-toggle').click();
    assert.equal(await surface(reader),original);
    assert.ok(await model.evaluate(node => node.isConnected));
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('compact desktop toolbars leave every theme and layout control clickable after resizing', async () => {
  const {browser, page, errors} = await setup();
  try {
    await page.goto(BASE + '/library/desktop.html#home');
    const menu = page.locator('[data-action="collection"]');
    const toggle = page.locator('.theme-toggle');
    for (const width of [1040, 810, 761]) {
      await page.setViewportSize({width, height:820});
      await menu.click();
      await page.locator('.category-strip').waitFor();
      await page.locator('.layout-picker > button').hover();
      await page.locator('.category-strip').waitFor({state:'hidden'});
      await page.locator('.layout-options a[href="#shelf"]').click({trial:true});
      await toggle.click({trial:true});
      const rect = await toggle.boundingBox();
      assert.ok(rect.x + rect.width <= width);
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('the three interactive books inherit the theme and can switch back independently', async () => {
  const {browser, page, errors} = await setup();
  try {
    await page.goto(BASE + '/sphere/index.html');
    await page.locator('.theme-toggle').click();
    for (const path of ['wendao/index', 'hongqi-revised/index', 'minsheng/index', 'minsheng/mobile']) {
      if (path.endsWith('mobile')) await page.setViewportSize({width:375,height:812});
      await page.goto(BASE + '/library/' + path + '.html');
      const control = page.locator('.theme-toggle');
      await control.waitFor();
      const panel = page.locator(path.endsWith('mobile') ? 'body' : '#chapter-cover');
      assert.equal(await surface(panel), dark);
      await control.click();
      assert.notEqual(await surface(panel), dark);
      await control.click();
      assert.equal(await surface(panel), dark);
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
