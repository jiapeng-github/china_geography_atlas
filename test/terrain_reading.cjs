// Run with Node and Playwright installed: node --test test/terrain_reading.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {enterShelfStudy,closeRestoredShelf}=require('./support/terrain_shelf.cjs');

const atlas=pathToFileURL(resolve(__dirname,'../design/terrain_flight/bundle/index.html')).href;
const paint=page=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));

test('direction, mountain views, and coast overlays work offline on the same tablet map',async t=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
    args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try {
    const page=await browser.newPage({viewport:{width:800,height:480},hasTouch:true,
      offline:true,reducedMotion:'reduce'});
    const errors=[],external=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
    page.on('request',request=>{if(/^https?:/.test(request.url()))external.push(request.url());});
    await page.goto(atlas);
    await page.waitForSelector('#stage[data-state=ready]');
    const $=selector=>page.locator(selector);
    const heading=()=>$('#north').getAttribute('title').then(text=>text.match(/当前朝向 (\d+)°/)[1]);

    async function tap(selector) {await $(selector).tap();await paint(page);}
    const enter=id=>enterShelfStudy(tap,id);
    async function back() {assert.ok(await page.evaluate(()=>terrainFlightBack()));await paint(page);}
    async function visible(selector) {await $(selector).waitFor({state:'visible'});}
    const returnButton=$('#returnView');

    await t.test('the direction card opens in place and the national locator uses the return trail',async()=>{
      await tap('.stop[data-id=basin]');
      await page.keyboard.press(']');
      await paint(page);
      const prior=await heading();
      assert.notEqual(prior,'0');
      const canvas=$('#terrain');
      const scene=await canvas.screenshot();
      await tap('#north');
      assert.ok(await $('#compassCard').isVisible());
      assert.equal(await $('#north').getAttribute('aria-expanded'),'true');
      assert.equal(await heading(),prior);
      await back();
      assert.equal(await $('#compassCard').isVisible(),false);
      assert.deepEqual(await canvas.screenshot(),scene);
      await tap('#north');
      await tap('#compassAlign');
      assert.equal(await heading(),'0');
      assert.equal(await $('#readout').getAttribute('data-place'),'basin');
      await tap('#compassNational');
      await visible('#compassOrigin');
      assert.equal(await $('#compassCard').isVisible(),false);
      assert.ok(await returnButton.isVisible());
      await tap('#compassOrigin');
      assert.equal(await $('#readout').getAttribute('data-place'),'basin');
      assert.equal(await $('#compassOrigin').isVisible(),false);
      assert.ok(await returnButton.isVisible());
    });

    await t.test('the two Taihang angles use the same selectable terrain anchors',async()=>{
      const originHeading=await heading();
      await enter('edge');
      await visible('[data-edge-site=ridge]');
      await visible('[data-edge-site=plain]');
      const labels=await $('[data-edge-site]').all();
      const boxes=await Promise.all(labels.map(el=>el.boundingBox()));
      assert.ok(boxes[0].x<boxes[1].x);
      await tap('[data-edge-site=ridge]');
      assert.match(await $('#edgeStudyNote').innerText(),/山脊/);
      await tap('[data-edge-camera=overhead]');
      assert.equal(await $('[data-edge-camera=overhead]').getAttribute('aria-pressed'),'true');
      assert.notDeepEqual(await Promise.all(labels.map(el=>el.boundingBox())),boxes);
      assert.equal(await $('[data-edge-site=ridge]').getAttribute('aria-pressed'),'true');
      await tap('[data-edge-site=plain]');
      assert.match(await $('#edgeStudyNote').innerText(),/越过山脚/);
      await back();
      await closeRestoredShelf(page,tap,'edge');
      assert.equal(await heading(),originHeading);
      assert.equal(await $('#readout').getAttribute('data-place'),'basin');
      assert.ok(await returnButton.isVisible());
    });

    await t.test('both coast panels switch the shore and land cues independently',async()=>{
      await enter('coast');
      const shore=$('[data-coast-layer=shore]'),land=$('[data-coast-layer=land]');
      const count=id=> $('[data-coast-overlay='+id+']:visible').count();
      assert.equal(await shore.getAttribute('aria-pressed'),'true');
      assert.equal(await land.getAttribute('aria-pressed'),'false');
      assert.equal(await count('shore'),2);
      assert.equal(await count('land'),0);
      await tap('[data-coast-layer=land]');
      assert.equal(await count('shore'),2);
      assert.equal(await count('land'),2);
      assert.match(await $('#coastStudyNote').innerText(),/琼州海峡.*连着大陆/);
      await tap('[data-coast-layer=shore]');
      assert.equal(await count('shore'),0);
      assert.equal(await count('land'),2);
      for(const image of await $('[data-coast-image]').all()) {
        assert.match(await image.getAttribute('href'),/^data:image\/webp;base64,/);
      }
      await tap('#exitStudy');
      await closeRestoredShelf(page,tap,'coast');
      assert.equal(await $('#coastStudy').isVisible(),false);
      assert.equal(await $('#readout').getAttribute('data-place'),'basin');
      assert.ok(await returnButton.isVisible());
    });

    await t.test('the related location cards open and restore the corresponding studies',async()=>{
      for (const [name,id,button,panel] of [
        ['华北平原','northplain','#compareEdge','#edgeStudy'],
        ['海南岛','hainan','#compareCoast','#coastStudy']
      ]) {
        await tap('#find');
        await $('#query').fill(name);
        await tap('#matches [data-id='+id+']');
        await tap(button);
        assert.ok(await $(panel).isVisible());
        await back();
        assert.equal(await $('#readout').getAttribute('data-place'),id);
      }
    });
    assert.deepEqual(errors,[]);
    assert.deepEqual(external,[]);
  } finally {await browser.close();}
});
