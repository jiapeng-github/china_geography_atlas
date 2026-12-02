// Run with Node and Playwright installed: node --test test/terrain_flight.cjs
// Set CHROMIUM_PATH to use an existing Chromium installation.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const atlas = pathToFileURL(resolve(__dirname, '../design/terrain_flight/bundle/index.html')).href;

test('atlas home opens a specific map or place and preserves the map back action', async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce', offline: true,
    });
    for (const destination of ['plateau', 'rivers', 'unknown']) {
      await page.goto(atlas + '?embedded=1&place=' + destination);
      await page.waitForSelector('#stage[data-state=ready]');
      const home = page.getByRole('link', { name: '返回百科首页' });
      if (destination === 'plateau') {
        assert.equal(await page.locator('#placeName').innerText(), '青藏高原');
        assert.equal(await page.evaluate(() => window.terrainFlightBack()), true);
        await page.locator('#returnView').waitFor({ state: 'hidden' });
      } else if (destination === 'rivers') {
        assert.equal(await page.locator('#stage').getAttribute('data-study'), 'rivers');
        assert.equal(await page.locator('#exitStudy').isVisible(), true);
        assert.equal(await page.evaluate(() => window.terrainFlightBack()), true);
        assert.equal(await page.locator('#stage').getAttribute('data-study'), null);
      }
      assert.equal(await home.isVisible(), true);
      assert.equal(await home.getAttribute('href'), 'familyatlas://home');
      assert.equal(await page.evaluate(() => window.terrainFlightBack()), false);
    }
  } finally {
    await browser.close();
  }
});

test('a child can compare the Sichuan Basin with the gorges, then resume exploring', async () => {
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
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(atlas);
    await page.waitForSelector('#stage[data-state=ready]');
    const back = page.locator('#returnView');
    const floor = page.getByText('盆地里面', { exact: true });
    const ridge = page.getByText('西边的高山', { exact: true });
    async function click(selector) {
      await page.locator(selector).click();
      // The reduced-motion flight and its arrival callback run on the next animation frame.
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    }

    assert.equal(await back.isVisible(), false);
    const preview = page.locator('#placePreview');
    await click('.pin[data-id=basin]');
    await preview.waitFor();
    assert.equal(await back.isVisible(), false);
    await click('#previewNear');
    assert.equal(await preview.isVisible(), false);
    await floor.waitFor();
    await ridge.waitFor();
    const a = await floor.boundingBox();
    const b = await ridge.boundingBox();
    assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x ||
      a.y + a.height <= b.y || b.y + b.height <= a.y);
    await click('#dismiss');
    assert.ok(await floor.isVisible() && await ridge.isVisible());

    await page.keyboard.press(']');
    await click('#plus');
    const before = await floor.boundingBox();
    const compass = await page.locator('#north').getAttribute('title');
    await click('.stop[data-id=yangtze]');
    await click('#returnView');
    assert.equal(await page.locator('#readout').isVisible(), false);
    assert.equal(await page.locator('#north').getAttribute('title'), compass);
    const after = await floor.boundingBox();
    assert.ok(Math.hypot(after.x - before.x, after.y - before.y) < 1);

    // Returning from a second destination must also restore a terrain sample and its pin.
    await page.mouse.click(785, 485);
    await page.locator('.pin[data-id=sample]').waitFor();
    const elevation = await page.locator('#measurement').textContent();
    await click('.stop[data-id=plateau]');
    await click('#returnView');
    assert.equal(await page.locator('#kind').textContent(), '地图取样');
    assert.equal(await page.locator('#measurement').textContent(), elevation);
    assert.ok(await page.locator('.pin[data-id=sample]').isVisible());
    await click('#returnView');
    assert.equal(await back.isVisible(), false);
    // A steep face under the finger can be higher than the surrounding elevation samples.
    await click('.stop[data-id=basin]');
    await click('#dismiss');
    const hit = await page.locator('.basin-observation[data-site=ridge]').evaluate(element => {
      const { x, y } = element.getBoundingClientRect();
      return { x, y };
    });
    await page.mouse.click(hit.x, hit.y);
    const pin = page.locator('.pin[data-id=sample]');
    await pin.waitFor();
    const picked = await pin.boundingBox();
    assert.ok(Math.hypot(picked.x + picked.width / 2 - hit.x, picked.y + picked.height - hit.y) < 2);
    await click('#national');
    await click('#returnView');
    assert.deepEqual(await pin.boundingBox(), picked);

    // Leaving and returning to the national view also restores the basin preview.
    await click('#returnView');
    assert.ok(await preview.isVisible());
    assert.equal(await back.isVisible(), false);
    assert.ok(await page.evaluate(() => terrainFlightBack()));
    assert.equal(await preview.isVisible(), false);
    await page.waitForFunction(() => Array.from(document.querySelectorAll('#shortcuts img'))
      .filter(img => img.complete && img.naturalWidth > 0).length === 3);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
