  function setLakeStudyFlow(enabled) {
    $('lakeFlow').setAttribute('aria-pressed', String(enabled));
    for(const overlay of $('lakesStudy').querySelectorAll('[data-lake-overlay]')) {
      overlay.toggleAttribute('hidden', !enabled);
    }
    $('lakeQinghaiCaption').textContent = enabled ? '有河流入，无地表河道流出' : '青藏高原东北部';
    $('lakePoyangCaption').textContent = enabled ? '经湖口连接长江' : '长江中下游南岸';
    $('lakeStudyNote').textContent = enabled
      ? '布哈河流进青海湖。江水有时也会从湖口流进鄱阳湖。'
      : '这两幅图分别取景。';
  }

  function openLakesStudy() {
    if(!startStudy('lakes')) return;
    const panel = $('lakesStudy');
    for(const image of panel.querySelectorAll('[data-lake-image]')) {
      if(!image.hasAttribute('href')) image.setAttribute('href', assets[image.dataset.lakeImage]);
    }
    setLakeStudyFlow(false);
    panel.hidden = false;
  }

  function closeLakesStudy() {
    $('lakesStudy').hidden = true;
    finishStudy('lakes');
  }

  $('lakeFlow').onclick = event => {
    setLakeStudyFlow(event.currentTarget.getAttribute('aria-pressed') !== 'true');
  };
