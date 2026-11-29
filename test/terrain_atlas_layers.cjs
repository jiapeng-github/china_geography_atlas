// Run with Node and Playwright installed: node --test test/terrain_atlas_layers.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {enterShelfStudy,closeRestoredShelf}=require('./support/terrain_shelf.cjs');

const atlas=pathToFileURL(resolve(__dirname,'../design/terrain_flight/bundle/index.html')).href;
const frames=page=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));

test('elevation bands, the Qinling ridge, and lake connections work offline',async t=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
    args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try {
    const page=await browser.newPage({viewport:{width:800,height:480},hasTouch:true,
      offline:true,reducedMotion:'reduce'});
    page.setDefaultTimeout(10000);
    const errors=[],network=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
    page.on('request',request=>{if(/^https?:/.test(request.url()))network.push(request.url());});
    await page.goto(atlas);
    await page.waitForSelector('#stage[data-state=ready]');
    const $=selector=>page.locator(selector);
    async function tap(selector){await $(selector).tap();await frames(page);}
    const enter=id=>enterShelfStudy(tap,id);
    async function back(){assert.ok(await page.evaluate(()=>terrainFlightBack()));await frames(page);}
    const canvas=$('#terrain');
    const heading=()=>$('#north').getAttribute('title');
    const goBack=$('#returnView');
    await tap('.stop[data-id=yangtze]');
    await page.keyboard.press(']');
    await frames(page);
    const start=await canvas.screenshot();
    const startingHeading=await heading();
    async function checkDeparture(){
      assert.equal(await heading(),startingHeading);
      assert.equal(await $('#readout').getAttribute('data-place'),'yangtze');
      assert.ok(await goBack.isVisible());
      assert.ok((await canvas.screenshot()).equals(start),'departure terrain was restored');
    }

    await t.test('each elevation interval changes the live terrain and resets on exit',async()=>{
      await enter('relief');
      await $('[data-relief-band=low]').waitFor();
      assert.equal(await $('[data-relief-band=low]').getAttribute('aria-pressed'),'true');
      const readings=[];
      const renders=[];
      for(const band of ['low','middle','high']){
        const selector='[data-relief-band='+band+']';
        await tap(selector);
        assert.equal(await $(selector).getAttribute('aria-pressed'),'true');
        readings.push(await $('#reliefStudy p[role=status]').innerText());
        renders.push(await canvas.screenshot());
      }
      assert.equal(new Set(readings).size,3);
      assert.ok(!renders[0].equals(renders[1]),'middle band differs from low band');
      assert.ok(!renders[1].equals(renders[2]),'high band differs from middle band');
      await tap('#plus');
      assert.equal(await $('[data-relief-band=high]').getAttribute('aria-pressed'),'true');
      assert.ok(!(await canvas.screenshot()).equals(renders[2]));
      await back();
      await closeRestoredShelf(page,tap,'relief');
      await checkDeparture();
    });

    await t.test('the ridge overlay follows the terrain and can be toggled',async()=>{
      await enter('ridge');
      const toggle=$('[data-ridge-layer]');
      await toggle.waitFor();
      assert.equal(await toggle.getAttribute('aria-pressed'),'false');
      const base=await canvas.screenshot();
      const places=$('#ridgeStudyMarks [data-ridge-site]:not([hidden])');
      assert.equal(await places.count(),3);
      const marker=$('#ridgeStudyMarks [data-ridge-site=west]');
      const position=await marker.evaluate(el=>el.style.transform);
      await tap('[data-ridge-layer]');
      assert.equal(await toggle.getAttribute('aria-pressed'),'true');
      const lit=await canvas.screenshot();
      assert.ok(!lit.equals(base),'ridge texture changes the image');
      await page.keyboard.press(']');
      await frames(page);
      assert.equal(await toggle.getAttribute('aria-pressed'),'true');
      assert.ok(!(await canvas.screenshot()).equals(lit));
      await page.keyboard.press('Home');
      await frames(page);
      await page.waitForFunction(expected=>document.querySelector('[data-ridge-site=west]').style.transform===expected,position);
      assert.match(await heading(),/当前朝向 0°/);
      await tap('[data-ridge-layer]');
      assert.equal(await toggle.getAttribute('aria-pressed'),'false');
      assert.ok(!(await canvas.screenshot()).equals(lit),'disabling the layer changes the live map');
      await tap('#exitStudy');
      await closeRestoredShelf(page,tap,'ridge');
      await checkDeparture();
    });

    await t.test('both lake maps show their own water cues with a shared layer switch',async()=>{
      await enter('lakes');
      const layer=$('[data-lake-flow]');
      assert.equal(await layer.getAttribute('aria-pressed'),'false');
      assert.equal(await $('[data-lake-overlay]:visible').count(),0);
      await tap('[data-lake-flow]');
      assert.equal(await layer.getAttribute('aria-pressed'),'true');
      assert.equal(await $('[data-lake-overlay]:visible').count(),2);
      assert.match(await $('#lakeStudyNote').innerText(),/布哈河|湖口/);
      for(const image of await $('[data-lake-image]').all()){
        assert.match(await image.getAttribute('href'),/^data:image\/webp;base64,/);
      }
      await tap('[data-lake-flow]');
      assert.equal(await layer.getAttribute('aria-pressed'),'false');
      assert.equal(await $('[data-lake-overlay]:visible').count(),0);
      await back();
      await closeRestoredShelf(page,tap,'lakes');
      await checkDeparture();
      await tap('#find');
      await $('#query').fill('青海湖');
      await tap('#matches [data-id=qinghai]');
      await tap('#compareLakes');
      assert.ok(await $('#lakesStudy').isVisible());
      await back();
      assert.equal(await $('#readout').getAttribute('data-place'),'qinghai');
    });
    assert.deepEqual(network,[]);
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
});
