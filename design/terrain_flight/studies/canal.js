  // Coordinates are the five geographic reference points projected into the
  // 1280 x 720 compassNational render. The markers denote places along the canal.
  const canalStops = [
    {river:'海河', place:'天津', x:817.1, y:283.8, story:'天津的三岔河口接着海河。过去，许多北上的运粮船都要经过天津。'},
    {river:'黄河', place:'山东张秋', x:812.5, y:321.1, story:'1855 年，黄河改道。河水在张秋附近冲断了古运河，船走的路也变了。'},
    {river:'淮河', place:'江苏淮安', x:881.7, y:350.1, story:'古人挖开河道，把沿途的湖泊连在一起。船就能从长江一路来到淮河。'},
    {river:'长江', place:'江苏镇江', x:897.1, y:368, story:'从江南来的船沿运河北上，到了镇江，就能从运河驶进宽阔的长江。'},
    {river:'钱塘江', place:'浙江杭州', x:926.2, y:395, story:'杭州是京杭大运河的南端。今天，船可以经过三堡船闸，从运河驶入钱塘江。'}
  ];
  let canalIndex = 0;
  let canalSwipe = null;

  function selectCanalStop(index) {
    if (index < 0 || index >= canalStops.length) return;
    const stop = canalStops[index];
    canalIndex = index;
    for (const button of $('canalStops').children) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.canalStop) === index));
    }
    for (const [i, marker] of Array.from($('canalMarkers').children).entries()) {
      marker.style.display = i === index ? 'none' : '';
    }
    const signal = $('canalSignal');
    signal.setAttribute('transform', 'translate(' + stop.x + ' ' + stop.y + ')');
    $('canalMapName').textContent = stop.place;
    signal.querySelector('rect').setAttribute('width', String(stop.place.length * 23 + 20));
    $('canalMap').setAttribute('aria-label', '全国地形，当前参照地为' + stop.place + '，对应' + stop.river + '水系');
    $('canalTitle').textContent = stop.river + '水系';
    $('canalPlace').textContent = stop.place;
    $('canalStory').textContent = stop.story;
    const active = document.activeElement;
    $('canalNorth').disabled = index === 0;
    $('canalSouth').disabled = index === canalStops.length - 1;
    if ($('canalStops').contains(active) || (active?.disabled && (active === $('canalNorth') || active === $('canalSouth')))) {
      $('canalStops').children[index].focus({preventScroll:true});
    }
  }

  function enterCanal() {
    if (!startStudy('canal')) return;
    if (!$('canalTerrain').hasAttribute('href')) {
      $('canalTerrain').setAttribute('href', assets.compassNational);
      $('canalIslesImage').src = assets.southInset;
    }
    $('canalStudy').hidden = false;
    selectCanalStop(0);
  }

  function leaveCanal() {
    canalSwipe = null;
    $('canalStudy').hidden = true;
    finishStudy('canal');
  }

  function initCanal() {
    canalStops.forEach((stop, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = stop.river;
      button.dataset.canalStop = String(index);
      button.setAttribute('aria-label', '查看' + stop.river + '水系');
      button.setAttribute('aria-controls', 'canalCard');
      button.onclick = () => selectCanalStop(index);
      $('canalStops').append(button);
      const point = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      point.setAttribute('cx', stop.x);
      point.setAttribute('cy', stop.y);
      point.setAttribute('r', '5.7');
      $('canalMarkers').append(point);
    });
    $('canalNorth').onclick = () => selectCanalStop(canalIndex - 1);
    $('canalSouth').onclick = () => selectCanalStop(canalIndex + 1);
    const card = $('canalCard');
    card.addEventListener('pointerdown', event => {
      if (!event.isPrimary) {canalSwipe = null; return;}
      if (event.button !== 0 || event.target.closest('button')) return;
      canalSwipe = {id:event.pointerId, x:event.clientX, y:event.clientY};
      card.setPointerCapture(event.pointerId);
    });
    card.addEventListener('pointerup', event => {
      if (canalSwipe?.id !== event.pointerId) return;
      const dx = event.clientX - canalSwipe.x;
      const dy = event.clientY - canalSwipe.y;
      canalSwipe = null;
      if (Math.abs(dx) >= Math.max(30, card.clientWidth * .075) && Math.abs(dx) > Math.abs(dy) * 1.25) {
        selectCanalStop(canalIndex + (dx < 0 ? 1 : -1));
      }
    });
    for (const type of ['pointercancel', 'lostpointercapture']) {
      card.addEventListener(type, event => {
        if (canalSwipe?.id === event.pointerId) canalSwipe = null;
      });
    }
    document.addEventListener('keydown', event => {
      if (study !== 'canal' || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const step = {ArrowDown:1, ArrowRight:1, ArrowUp:-1, ArrowLeft:-1}[event.key];
      if (!step) return;
      event.preventDefault();
      selectCanalStop(canalIndex + step);
      $('canalStops').children[canalIndex].focus({preventScroll:true});
    });
  }
