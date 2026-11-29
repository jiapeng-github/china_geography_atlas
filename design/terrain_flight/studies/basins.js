  // Screen coordinates refer to the matching offline terrain render (1280 × 720).
  const basinStudyMaps = [
    {
      id: 'sichuanStudyMap', asset: 'basinStudy', place: '四川盆地',
      floor: [{x: 541.4, y: 341, dx: 48, dy: 45, label: '盆底'}],
      ridges: [{x: 484.7, y: 291.4, dx: 47, dy: -42, label: '西侧山地'}],
    },
    {
      id: 'tarimStudyMap', asset: 'tarimStudy', place: '塔里木盆地',
      floor: [{x: 640, y: 360, dx: 48, dy: 45, label: '盆底'}],
      ridges: [
        {x: 591.8, y: 246.7, dx: 52, dy: -34, label: '北边的天山'},
        {x: 587.3, y: 506.6, dx: 50, dy: -33, label: '南边的昆仑山'},
      ],
    },
  ];
  let basinStudyImagesLoaded = false;

  function basinStudyMark({x, y, label, dx, dy}) {
    const labelWidth = label.length * 34 + 32;
    return `<g transform="translate(${x} ${y})">
      <path d="M0 0L${dx} ${dy}"/><path d="M0 0L${dx} ${dy}"/>
      <circle r="11"/><circle r="4.5"/>
      <rect x="${dx}" y="${dy - 25}" width="${labelWidth}" height="50" rx="13"/>
      <text x="${dx + labelWidth / 2}" y="${dy}">${label}</text>
    </g>`;
  }
  function showBasinStudy(look) {
    const ridges = look === 'ridges';
    $('basinsStudy').dataset.look = look;
    $('basinStudyFloor').setAttribute('aria-pressed', String(!ridges));
    $('basinStudyRidges').setAttribute('aria-pressed', String(ridges));
    for (const map of basinStudyMaps) {
      const illustration = $(map.id);
      illustration.setAttribute('aria-label', map.place + '，标出' + map[look].map(marker => marker.label).join('和'));
      illustration.querySelector('.basin-study-marks').innerHTML = map[look].map(basinStudyMark).join('');
    }
    $('basinStudySummary').textContent = ridges
      ? '沿着标记看山地，两处盆地的边上都高起来了。'
      : '两处的盆底都比周围的山地低。';
  }
  function openBasins() {
    if (!startStudy('basins')) return;
    if (!basinStudyImagesLoaded) {
      for (const map of basinStudyMaps) $(map.id).querySelector('image').setAttribute('href', assets[map.asset]);
      basinStudyImagesLoaded = true;
    }
    showBasinStudy('floor');
    $('basinsStudy').hidden = false;
  }
  function closeBasins() {
    $('basinsStudy').hidden = true;
    finishStudy('basins');
  }
  $('basinStudyFloor').onclick = () => showBasinStudy('floor');
  $('basinStudyRidges').onclick = () => showBasinStudy('ridges');
