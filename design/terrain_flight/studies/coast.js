  function showCoastLayer(button, enabled) {
    button.setAttribute('aria-pressed', String(enabled));
    const panel = $('coastStudy');
    for (const overlay of panel.querySelectorAll('[data-coast-overlay="' + button.dataset.coastLayer + '"]')) {
      overlay.toggleAttribute('hidden', !enabled);
    }
  }

  function updateCoastStudyNote() {
    const panel = $('coastStudy');
    const hasLayer = name => panel.querySelector('[data-coast-layer="' + name + '"]').getAttribute('aria-pressed') === 'true';
    const shore = hasLayer('shore'), land = hasLayer('land');
    $('coastStudyNote').textContent = land
      ? '左边隔着琼州海峡，右边的陆地向西连着大陆。'
      : shore
        ? '顺着虚线看。海南岛的海岸围成一圈，山东半岛伸向海里。'
        : '看看岛和半岛周围有哪些水域。';
  }

  function openCoastStudy() {
    if (!startStudy('coast')) return;
    const panel = $('coastStudy');
    for (const image of panel.querySelectorAll('[data-coast-image]')) {
      if (!image.hasAttribute('href')) image.setAttribute('href', assets[image.dataset.coastImage]);
    }
    for (const button of panel.querySelectorAll('[data-coast-layer]')) {
      showCoastLayer(button, button.dataset.coastLayer === 'shore');
    }
    updateCoastStudyNote();
    panel.hidden = false;
  }

  function closeCoastStudy() {
    $('coastStudy').hidden = true;
    finishStudy('coast');
  }

  for (const button of $('coastStudy').querySelectorAll('[data-coast-layer]')) {
    button.onclick = () => {
      showCoastLayer(button, button.getAttribute('aria-pressed') !== 'true');
      updateCoastStudyNote();
    };
  }
