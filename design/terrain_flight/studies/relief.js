  const reliefBands = {
    low: {value:1,note:'看看东边靠海的低地，也找找西边山地之间的低处。'},
    middle: {value:2,note:'中间这一档散在很多地方，里面有山地，也有高原。'},
    high: {value:3,note:'向西看，颜色最醒目的大片陆地里有青藏高原。'},
  };

  function updateReliefBand(id) {
    const band=reliefBands[id];
    for(const mat of materials) mat.uniforms.reliefBand.value=band.value;
    for(const control of $('reliefStudy').querySelectorAll('[data-relief-band]')) {
      control.setAttribute('aria-pressed',String(control.dataset.reliefBand===id));
    }
    $('reliefStudyNote').textContent=band.note;
    request();
  }

  function openReliefStudy() {
    if(!startStudy('relief')) return;
    $('reliefStudy').hidden=false;
    updateReliefBand('low');
  }

  function closeReliefStudy() {
    $('reliefStudy').hidden=true;
    for(const mat of materials) mat.uniforms.reliefBand.value=0;
    finishStudy('relief');
  }

  for(const control of $('reliefStudy').querySelectorAll('[data-relief-band]')) {
    control.onclick=()=>updateReliefBand(control.dataset.reliefBand);
  }
