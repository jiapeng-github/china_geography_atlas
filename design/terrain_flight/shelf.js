  let shelfOpener = null;
  let shelfScroll = 0;
  function chooseShelfCategory(category) {
    const menu = $('studyMenu');
    for (const tab of menu.querySelectorAll('[data-shelf-category]')) {
      tab.setAttribute('aria-pressed', String(tab.dataset.shelfCategory === category));
    }
    for (const group of menu.querySelectorAll('[data-shelf-group]')) {
      group.hidden = group.dataset.shelfGroup !== category;
    }
    $('shelfPages').scrollTop = 0;
  }
  function initShelf() {
    const menu = $('studyMenu');
    $('shelfDecoration').src = assets.compassNational;
    $('readMap').setAttribute('aria-controls', menu.id);
    for (const tab of menu.querySelectorAll('[data-shelf-category]')) {
      tab.onclick = () => chooseShelfCategory(tab.dataset.shelfCategory);
    }
    for (const card of menu.querySelectorAll('[data-open-study]')) {
      card.querySelector('img').src = assets.shelfPreviews[card.dataset.openStudy];
    }
    menu.addEventListener('click', event => {
      if (event.target.closest('[data-open-study]')) shelfScroll = $('shelfPages').scrollTop;
    }, true);
    menu.addEventListener('close', () => {
      if (!menu.open && !study) (shelfOpener || $('readMap')).focus({preventScroll:true});
    });
  }
  function openShelf(opener = $('readMap')) {
    const menu = $('studyMenu');
    if (menu.open || study) return;
    shelfOpener = opener;
    quiet();
    menu.showModal();
  }
  function restoreShelf(focusedStudyId) {
    const menu = $('studyMenu');
    const card = menu.querySelector('[data-open-study="' + focusedStudyId + '"]');
    if (card) chooseShelfCategory(card.closest('[data-shelf-group]').dataset.shelfGroup);
    if (!menu.open) menu.showModal();
    $('shelfPages').scrollTop = shelfScroll;
    if (card) card.focus({preventScroll:true});
  }
