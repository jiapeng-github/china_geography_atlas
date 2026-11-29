// Run with Node and Playwright installed: node --test test/terrain_queries.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const url = pathToFileURL(resolve(__dirname, '../design/terrain_flight/bundle/index.html')).href;

test('offline river overlay, picture finder and elevation comparisons share one map and return trail', async t => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 800 },
      reducedMotion: 'reduce',
      offline: true,
    });
    const errors = [];
    const remote = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => { if (/^https?:/.test(r.url())) remote.push(r.url()); });
    async function idle() {
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    }
    async function click(selector) {
      await page.locator(selector).click();
      await idle();
    }
    async function observe(site) {
      await page.locator('.basin-observation[data-site=' + site + ']').getByText(
        site === 'floor' ? '盆地里面' : '西边的高山', { exact: true }
      ).click();
      await idle();
    }
    const readout = page.locator('#readout');
    const river = page.locator('#riverLayer');
    const back = page.locator('#returnView');
    const query = page.locator('#query');
    await page.goto(url);
    await page.waitForSelector('#stage[data-state=ready]');

    await t.test('trace the river at national scale without using a back step', async () => {
      await click('.pin[data-id=middle]');
      await click('#riverShow');
      assert.ok(await river.isVisible());
      assert.equal(await back.isVisible(), false);
      await click('#riverLayer');
      assert.equal(await river.isVisible(), false);
      await click('.pin[data-id=middle]');
      await click('#riverShow');
      if (await readout.isVisible()) await click('#dismiss');
      assert.ok(await river.isVisible());
    });

    await t.test('browse all thirteen places and search across categories without opening the keyboard', async () => {
      await click('#find');
      assert.equal(await query.evaluate(el => document.activeElement === el), false);
      const groupButtons = page.locator('#placeGroups button');
      const found = new Set();
      for (const g of await groupButtons.all()) {
        await g.click();
        const names = await page.locator('#matches button').evaluateAll(cards => cards.map(b => b.dataset.id));
        names.forEach(id => found.add(id));
        await page.waitForFunction(() => [...document.querySelectorAll('#matches img')].every(img => img.complete && img.naturalWidth > 0));
      }
      assert.equal(found.size, 13);
      await query.fill('长江');
      assert.deepEqual(await page.locator('#matches button').evaluateAll(cards => cards.map(c => c.dataset.id)), ['middle', 'yangtze']);
      await query.fill('没有这种地形');
      assert.ok(await page.locator('#finderEmpty').isVisible());
      await click('#clearQuery');
      await click('[data-group=basins]');
      assert.equal(await query.inputValue(), '');
      await click('#matches button[data-id=basin]');
      assert.equal(await readout.getAttribute('data-place'), 'basin');
    });

    await t.test('compare both directions and restore a paired sample after a deliberate flight', async () => {
      for (const [first, second] of [['floor', 'ridge'], ['ridge', 'floor']]) {
        await observe(first);
        await click('#compareElevation');
        await observe(second);
        const reading = (await readout.innerText()).replaceAll(',', '');
        for (const meters of ['540', '3720', '3180']) assert.ok(reading.includes(meters), reading);
        assert.equal(await page.locator('.meter-scale i:visible').count(), 2);
        await click('.stop[data-id=yangtze]');
        assert.equal(await readout.getAttribute('data-place'), 'yangtze');
        await click('#returnView');
        assert.equal((await readout.innerText()).replaceAll(',', ''), reading);
        await click('#compareElevation');
        await click('#dismiss');
      }
      await click('#returnView');
      assert.equal(await back.isVisible(), false);
      assert.ok(await river.isVisible());
    });
    assert.deepEqual(errors, []);
    assert.deepEqual(remote, []);
  } finally {
    await browser.close();
  }
});
