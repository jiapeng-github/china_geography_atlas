const {test}=require('node:test');
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {closeRestoredShelf}=require('./support/terrain_shelf.cjs');

test('the atlas shelf, two-point ruler and canal cards work offline on a tablet',async t=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
    args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try {
    const page=await browser.newPage({viewport:{width:1024,height:640},hasTouch:true,offline:true,reducedMotion:'reduce'});
    const errors=[],requests=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});
    await page.goto(pathToFileURL(resolve(__dirname,'../design/terrain_flight/bundle/index.html')).href);
    await page.locator('#stage[data-state="ready"]').waitFor();
    const $=selector=>page.locator(selector);
    const frames=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    const tap=async selector=>{await $(selector).tap();await frames();};
    const press=async key=>{await page.keyboard.press(key);await frames();};
    await tap('.stop[data-id=basin]');
    await press(']');
    const departure=await $('#north').getAttribute('title');
    async function checkReturn(){
      assert.equal(await $('#stage').getAttribute('data-study'),null);
      assert.ok(!(await $('#studyMenu').isVisible()));
      assert.equal(await $('#north').getAttribute('title'),departure);
      assert.equal(await $('#readout').getAttribute('data-place'),'basin');
    }
    await t.test('switch shelf groups and return to the same card',async()=>{
      await tap('#readMap');
      for(const [group,expected] of [['mountain',4],['land',2],['water',3]]){
        await tap('[data-shelf-category='+group+']');
        const cards=$('#studyMenu [data-open-study]:visible');
        assert.equal(await cards.count(),expected);
        assert.ok(await cards.evaluateAll(entries=>entries.every(el=>{
          const image=el.querySelector('img');
          return image.complete && image.naturalWidth>0 && image.getAttribute('src').startsWith('data:image/');
        })));
      }
      await tap('[data-open-study=lakes]');
      assert.ok(await $('#lakesStudy').isVisible());
      await tap('#exitStudy');
      await closeRestoredShelf(page,tap,'lakes');await checkReturn();
    });
    await t.test('measure, replace or undo a point, with anchors attached to the live map',async()=>{
      await tap('#openMeasure');
      const pick=k=>'[data-measure-place='+k+']';
      assert.equal(await $('#measureMarks button:visible').count(),4);
      assert.ok(await $('#measureUndo').isDisabled());
      await tap(pick('jiuzhai'));await tap(pick('mogao'));await tap(pick('mogao'));
      assert.equal(await $('#measureReadout').innerText(),'约 1,130 公里');
      await tap(pick('tiantan'));
      assert.equal(await $('#measureReadout').innerText(),'约 1,350 公里');
      const line=await $('#measureDashes').getAttribute('d');
      assert.ok(line.length>30);await press(']');
      assert.notEqual(await $('#measureDashes').getAttribute('d'),line);
      await tap('#measureUndo');
      assert.equal(await $('#measureReadout').innerText(),'约 1,130 公里');
      await tap('#measureUndo');assert.ok((await $('#measureRoute').innerText()).includes('选终点'));
      await tap('#measureUndo');assert.ok(await $('#measureUndo').isDisabled());
      await press('Escape');await checkReturn();
    });
    await t.test('swipe canal cards, use the five stops and navigate back through the shelf',async()=>{
      await tap('#readMap');await tap('[data-shelf-category=water]');await tap('[data-open-study=canal]');
      assert.ok(await $('#canalNorth').isDisabled());
      const cdp=await page.context().newCDPSession(page),r=await $('#canalCard').boundingBox();
      const point=x=>({x:r.x+x*r.width,y:r.y+.35*r.height});
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point(.75)]});
      for(const x of [.66,.55,.42,.29])await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[point(x)]});
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();
      assert.equal(await $('#canalTitle').innerText(),'黄河水系');
      assert.match(await $('#canalStory').innerText(),/1855/);
      const points=[];
      for(const [i,name] of ['海河','黄河','淮河','长江','钱塘江'].entries()){
        await tap('[data-canal-stop="'+i+'"]');
        assert.equal(await $('#canalTitle').innerText(),name+'水系');
        assert.equal(await $('#canalMapName').textContent(),await $('#canalPlace').innerText());
        assert.equal(await $('#canalMarkers circle:visible').count(),4);
        points.push(await $('#canalSignal').getAttribute('transform'));
      }
      assert.equal(new Set(points).size,5);assert.ok(await $('#canalSouth').isDisabled());
      await press('ArrowLeft');assert.equal(await $('#canalTitle').innerText(),'长江水系');
      assert.ok(await page.evaluate(()=>window.terrainFlightBack()));await frames();
      await closeRestoredShelf(page,tap,'canal');await checkReturn();
    });
    assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
  } finally {await browser.close();}
});
