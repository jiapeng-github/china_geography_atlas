const assert=require('node:assert/strict');

async function enterShelfStudy(tap,id){
  const category={
    profile:'mountain',relief:'mountain',ridge:'mountain',edge:'mountain',
    rivers:'water',lakes:'water',canal:'water',basins:'land',coast:'land'
  }[id];
  await tap('#readMap');
  await tap('[data-shelf-category='+category+']');
  await tap('[data-open-study='+id+']');
}

async function closeRestoredShelf(page,tap,id){
  const card=page.locator('#studyMenu[open] [data-open-study='+id+']');
  await card.waitFor({state:'visible'});
  assert.ok(await card.evaluate(el=>el===document.activeElement),'focus returns to the same card');
  await tap('#studyMenu .dialog-close');
}

module.exports={enterShelfStudy,closeRestoredShelf};
