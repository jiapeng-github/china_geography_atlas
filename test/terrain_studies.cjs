// Run with Node and Playwright installed: node --test test/terrain_studies.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {enterShelfStudy,closeRestoredShelf}=require('./support/terrain_shelf.cjs');
const atlas=pathToFileURL(resolve(__dirname,'../design/terrain_flight/bundle/index.html')).href;
const frame=page=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));

test('reading modes share the live map and restore the exact departure offline',async()=>{
  const browser=await chromium.launch({
    executablePath:process.env.CHROMIUM_PATH,
    args:['--enable-unsafe-swiftshader','--use-angle=swiftshader'],
  });
  try {
    const context=await browser.newContext({viewport:{width:800,height:480},hasTouch:true,
      offline:true,reducedMotion:'reduce'});
    const page=await context.newPage(), failures=[], network=[];
    page.on('pageerror',error=>failures.push(error.message));
    page.on('console',message=>{if(message.type()==='error')failures.push(message.text());});
    page.on('request',request=>{if(/^https?:/.test(request.url()))network.push(request.url());});
    await page.goto(atlas);
    await page.waitForSelector('#stage[data-state=ready]');
    const $=selector=>page.locator(selector);
    async function tap(selector) {await $(selector).tap();await frame(page);}
    const enter=id=>enterShelfStudy(tap,id);
    async function back() {assert.ok(await page.evaluate(()=>terrainFlightBack()));await frame(page);}
    const canvas=$('#terrain'),marker=$('#profileRange');
    const north=$('#north');
    const heading=()=>north.getAttribute('title');
    const returnButton=$('#returnView');

    await tap('.pin[data-id=middle]');
    await tap('#riverShow');
    await tap('#plus');
    await page.keyboard.press(']');
    await frame(page);
    const previousHeading=await heading();
    assert.ok(await $('#riverLayer').isVisible());
    assert.equal(await returnButton.isVisible(),false);

    await tap('#openProfile');
    assert.ok(await $('#profileStudy').isVisible());
    assert.match(await $('#profileElevation').innerText(),/2,070/);
    const x=await $('#profileDot').getAttribute('cx');
    const bounds=await marker.boundingBox();
    const cdp=await context.newCDPSession(page);
    const y=bounds.y+bounds.height/2;
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:bounds.x+bounds.width*.63,y}]});
    for(const ratio of [.52,.39,.29,.19]) {
      await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:bounds.x+bounds.width*ratio,y}]});
    }
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    assert.notEqual(await $('#profileDot').getAttribute('cx'),x);
    assert.match(await marker.getAttribute('aria-valuetext'),/东经.*海拔.*米/);
    await marker.focus();
    await marker.press('Home');
    assert.match(await $('#profileElevation').innerText(),/4,660/);
    await marker.press('End');
    assert.match(await $('#profileElevation').innerText(),/约 0 米/);
    await back();
    assert.equal(await heading(),previousHeading);
    assert.ok(await $('#riverLayer').isVisible());
    assert.equal(await returnButton.isVisible(),false);

    await enter('rivers');
    const both=$('[data-river-focus=both]');
    assert.equal(await both.getAttribute('aria-pressed'),'true');
    assert.equal(await $('[data-river-label]:visible').count(),2);
    const base=await canvas.screenshot();
    await tap('[data-river-focus=yellow]');
    assert.equal(await $('[data-river-focus=yellow]').getAttribute('aria-pressed'),'true');
    assert.ok(await $('[data-river-label=yangtze]').evaluate(node=>node.classList.contains('muted')));
    const emphasized=await canvas.screenshot();
    assert.notDeepEqual(emphasized,base);
    await tap('#exitStudy');
    await closeRestoredShelf(page,tap,'rivers');
    assert.ok(await $('#riverLayer').isVisible());
    assert.equal(await heading(),previousHeading);
    assert.equal(await returnButton.isVisible(),false);

    await enter('basins');
    assert.ok(await $('#basinsStudy').isVisible());
    assert.equal(await $('.basin-study-marks text').allTextContents().then(names=>names.join(' ')),'盆底 盆底');
    await tap('#basinStudyRidges');
    assert.match(await $('#sichuanStudyMap').getAttribute('aria-label'),/西侧山地/);
    assert.match(await $('#tarimStudyMap').getAttribute('aria-label'),/天山.*昆仑山/);
    for(const image of await $('.basin-study-figure image').all()) {
      assert.match(await image.getAttribute('href'),/^data:image\/webp;base64,/);
    }
    await back();
    await closeRestoredShelf(page,tap,'basins');
    assert.equal(await $('#basinsStudy').isVisible(),false);
    assert.equal(await heading(),previousHeading);
    assert.ok(await $('#riverLayer').isVisible());
    assert.equal(await returnButton.isVisible(),false);

    await tap('.stop[data-id=yangtze]');
    await tap('#compareRivers');
    assert.ok(await $('#riversStudy').isVisible());
    await back();
    assert.equal(await $('#readout').getAttribute('data-place'),'yangtze');
    assert.ok(await returnButton.isVisible());

    await tap('.stop[data-id=basin]');
    await tap('#compareBasins');
    assert.ok(await $('#basinsStudy').isVisible());
    await back();
    assert.equal(await $('#readout').getAttribute('data-place'),'basin');
    assert.ok(await returnButton.isVisible());
    assert.deepEqual(failures,[]);
    assert.deepEqual(network,[]);
  } finally {await browser.close();}
});
