  const riverStudyNames = {
    both: {mode:1, note:'黄河在北边绕了个大弯，长江在南边穿过群山。'},
    yangtze: {mode:2, note:'沿着蓝色实线看，长江从山地流向东边的平原。'},
    yellow: {mode:3, note:'跟着带短划的河线看，黄河转向东，再折向南。'}
  };
  // Representative vertices on each recorded main stem. Use another stretch if the first is off-screen.
  const riverStudyAnchors = {
    yangtze: [[114.29639,30.58686],[110.32886,31.03791],[104.73999,28.79523],[118.34795,31.50759],[99.33945,28.22407]],
    yellow: [[108.92944,40.53437],[106.79907,39.24172],[110.73848,37.46943],[113.22695,34.93166],[103.19404,35.99934]]
  };
  const riverStudyPoint = new V();

  function focusRiverStudy(id) {
    const entry=riverStudyNames[id];
    for(const mat of materials) mat.uniforms.riverStudyMode.value=entry.mode;
    for(const button of $('riversStudy').querySelectorAll('[data-river-focus]')) {
      button.setAttribute('aria-pressed',String(button.dataset.riverFocus===id));
    }
    for(const label of $('riversStudy').querySelectorAll('[data-river-label]')) {
      label.classList.toggle('muted',id!=='both' && id!==label.dataset.riverLabel);
    }
    $('riverStudyNote').textContent=entry.note;
    request();
  }

  function openRivers() {
    if(!startStudy('rivers')) return;
    const panel=$('riversStudy');
    panel.hidden=false;
    focusRiverStudy('both');
  }

  function closeRivers() {
    $('riversStudy').hidden=true;
    for(const mat of materials) mat.uniforms.riverStudyMode.value=0;
    finishStudy('rivers');
  }

  function updateRiverStudyView() {
    const panel=$('riversStudy');
    if(panel.hidden) return;
    const frame=root.getBoundingClientRect();
    const obstacles=Array.from(root.querySelectorAll('.river-caption,.river-study-controls,.maptools,#south:not([hidden]),#studyHeader'), el=>el.getBoundingClientRect());
    for(const label of panel.querySelectorAll('[data-river-label]')) {
      label.hidden=false;
      let placed=false;
      for(const [lon,lat] of riverStudyAnchors[label.dataset.riverLabel]) {
        const position=surface(lon,lat,riverStudyPoint,.012);
        const projected=tmp.copy(position).project(camera);
        if(projected.z<=-1 || projected.z>=1) continue;
        const x=(projected.x+1)*w/2,y=(1-projected.y)*h/2;
        const half=label.offsetWidth/2,top=y-label.offsetHeight-9;
        if(x-half<6 || x+half>w-6 || top<64 || y>h-6) continue;
        if(obstacles.some(rect=>x+half+5+frame.left>rect.left && x-half-5+frame.left<rect.right &&
          y+frame.top+5>rect.top && top+frame.top-5<rect.bottom)) continue;
        if(pose.range<18 && terrainOccludesPoint(position)) continue;
        label.style.transform='translate('+(x-half).toFixed(1)+'px,'+top.toFixed(1)+'px)';
        obstacles.push({left:x-half+frame.left,right:x+half+frame.left,top:top+frame.top,bottom:y+frame.top});
        placed=true;
        break;
      }
      label.hidden=!placed;
    }
  }

  for(const button of $('riversStudy').querySelectorAll('[data-river-focus]')) {
    button.onclick=()=>focusRiverStudy(button.dataset.riverFocus);
  }
