  const ridgeCamera={lon:108.65,lat:34.06,range:7.4,pitch:61,heading:0};
  const ridgeSites=[
    {id:'west',lon:107.772,lat:33.954,side:-1},
    {id:'center',lon:108.928,lat:33.931,side:1},
    {id:'east',lon:110.086,lat:34.477,side:-1},
  ];
  // The samples follow the same Qinling section as the overview, from west to east.
  const ridgeGuide=[
    [107.05,33.97],[107.78,33.97],[108.36,33.86],[108.93,33.93],
    [109.5,34.20],[110.09,34.43],[110.34,34.44],
  ];
  const ridgeScreen=new V();
  let ridgeMapBand=null;

  function ridgeEase(from,to,value) {
    const t=limit((value-from)/(to-from),0,1);
    return t*t*(3-2*t);
  }

  function buildRidgeBand() {
    // Match the geographic rectangle in ridge-shader.js, with row zero at the south edge.
    const width=320,height=160,west=106.96,south=33.36,lonSpan=3.50,latSpan=1.57;
    const columns=[];
    let segment=0;
    for(let x=0;x<width;x++){
      const lon=west+lonSpan*(x+.5)/width;
      while(segment<ridgeGuide.length-2 && lon>ridgeGuide[segment+1][0]) segment++;
      const [ax,ay]=ridgeGuide[segment], [bx,by]=ridgeGuide[segment+1];
      const guess=ay+(by-ay)*limit((lon-ax)/(bx-ax),0,1);
      let best=-Infinity, center=guess;
      for(let row=-8;row<=8;row++){
        const offset=row*.02, lat=guess+offset;
        const preference=ground(lon,lat).z-Math.abs(offset)*1800;
        if(preference>best){best=preference;center=lat}
      }
      columns.push({lon,center});
    }

    const color=new Uint8Array(width*height*4);
    for(let x=0;x<width;x++){
      const {lon}=columns[x];
      const across=columns.slice(Math.max(0,x-5),x+6);
      const center=across.reduce((sum,column)=>sum+column.center,0)/across.length;
      const localHigh=ground(lon,center).z;
      const lowCut=Math.max(750,localHigh*.52);
      const fadeEnd=ridgeEase(107.04,107.35,lon)*(1-ridgeEase(110.13,110.36,lon));
      for(let y=0;y<height;y++){
        const lat=south+latSpan*(y+.5)/height;
        const widthFade=1-ridgeEase(.065,.21,Math.abs(lat-center));
        const value=ground(lon,lat);
        // The belt identifies high terrain. Valley floors and water remain in base colors.
        const upland=value.water===0?ridgeEase(lowCut,lowCut+440,value.z):0;
        const i=4*(y*width+x);
        color[i]=Math.round(255*widthFade*fadeEnd*upland);
        color[i+3]=255;
      }
    }
    const texture=new THREE.DataTexture(color,width,height,THREE.RGBAFormat);
    texture.minFilter=THREE.LinearFilter;
    texture.magFilter=THREE.LinearFilter;
    texture.needsUpdate=true;
    return texture;
  }

  function setRidgeBand(visible) {
    if(visible && !ridgeMapBand) ridgeMapBand=buildRidgeBand();
    for(const mat of materials) {
      mat.uniforms.ridgeBand.value=ridgeMapBand;
      mat.uniforms.ridgeBandVisible.value=visible;
    }
    const toggle=$('ridgeLayerToggle');
    toggle.setAttribute('aria-pressed',String(visible));
    toggle.querySelector('span').textContent=visible?'收起亮带':'看山脊';
    $('ridgeStudyNote').textContent=visible
      ?'沿着山地亮带从西往东看，群山连成一片。'
      :'这是秦岭在陕西的一段。点「看山脊」，找找群山朝哪边延伸。';
    request();
  }

  function resetRidgeStudyView() {
    const range=ridgeCamera.range*Math.max(1,1.28*h/w);
    travel({...ridgeCamera,range},480);
  }

  function openRidgeStudy() {
    if(!startStudy('ridge')) return;
    $('ridgeStudy').hidden=false;
    setRidgeBand(false);
    resetRidgeStudyView();
  }

  function closeRidgeStudy() {
    $('ridgeStudy').hidden=true;
    setRidgeBand(false);
    finishStudy('ridge');
  }

  function updateRidgeStudy() {
    const section=$('ridgeStudy');
    if(section.hidden) return;
    const view=root.getBoundingClientRect();
    const elements=[ $('studyHeader'),section.querySelector('.ridge-study-deck'),root.querySelector('.maptools') ];
    const boxes=elements.map(el=>el.getBoundingClientRect());
    for(const site of ridgeSites){
      const mark=site.mark, point=surface(site.lon,site.lat,site.point,.018);
      const screen=ridgeScreen.copy(point).project(camera);
      const x=(1+screen.x)*w/2,y=(1-screen.y)*h/2;
      mark.hidden=true;
      if(screen.z<=-1 || screen.z>=1 || x<9 || x>w-9 || y<9 || y>h-9 || pose.range>20 ||
        (pose.range<13 && terrainOccludesPoint(point))) continue;
      mark.hidden=false;
      const label=mark.firstElementChild,width=label.offsetWidth,height=label.offsetHeight;
      const positions=[[-width/2,site.side<0?-height-23:20],
        [site.id==='east'?-width-17:17,-height-14],[-width/2,site.side<0?19:-height-23]];
      const slot=positions.find(([dx,dy])=>{
        const left=view.left+x+dx,right=left+width,top=view.top+y+dy,bottom=top+height;
        if(left<view.left+4 || right>view.right-4 || top<view.top+4 || bottom>view.bottom-4) return false;
        return !boxes.some(box=>right>box.left-6 && left<box.right+6 && bottom>box.top-6 && top<box.bottom+6);
      });
      if(!slot) {mark.hidden=true;continue}
      const [dx,dy]=slot;
      const endX=limit(0,dx+4,dx+width-4),endY=limit(0,dy,dy+height);
      mark.style.transform='translate('+x.toFixed(1)+'px,'+y.toFixed(1)+'px)';
      mark.style.setProperty('--ridge-x',dx+'px');
      mark.style.setProperty('--ridge-y',dy+'px');
      mark.style.setProperty('--ridge-leader',Math.hypot(endX,endY)+'px');
      mark.style.setProperty('--ridge-angle',Math.atan2(endY,endX)+'rad');
      boxes.push({left:view.left+x+dx,right:view.left+x+dx+width,top:view.top+y+dy,bottom:view.top+y+dy+height});
    }
  }

  for(const site of ridgeSites) {
    site.point=new V();
    site.mark=$('ridgeStudyMarks').querySelector('[data-ridge-site='+site.id+']');
  }
  $('ridgeLayerToggle').onclick=event=>setRidgeBand(event.currentTarget.getAttribute('aria-pressed')!=='true');
