  // UNESCO World Heritage Centre reference positions, properties 637, 440, 881 and 1541.
  const measurePlaces=[
    {id:'jiuzhai',name:'九寨沟',lon:103.916670,lat:33.083330,left:true,above:false},
    {id:'mogao',name:'莫高窟',lon:94.816670,lat:40.133330,left:true,above:true},
    {id:'tiantan',name:'北京天坛',lon:116.406667,lat:39.882167,left:false,above:true},
    {id:'kulang',name:'鼓浪屿',lon:118.061944,lat:24.447500,left:false,above:false}
  ];
  const measureById=new Map(measurePlaces.map(site=>[site.id,site]));
  const measurePicks=[];
  const measureProjected=new V();
  let measureArc=[];

  function measureUnitVector(site) {
    const lon=site.lon*rad, lat=site.lat*rad, cosLat=Math.cos(lat);
    return new V(cosLat*Math.cos(lon),cosLat*Math.sin(lon),Math.sin(lat));
  }

  function refreshMeasureReading() {
    const from=measurePicks[0],to=measurePicks.length>1?measurePicks[measurePicks.length-1]:null;
    const hint=!from?'先点一个地名作起点':to?'点其他地名可换终点':'再点一个地名作终点';
    const route=(from?.name||'选起点')+' → '+(to?.name||'选终点');
    let reading='— 公里';
    measureArc=[];
    if(to){
      const a=measureUnitVector(from),b=measureUnitVector(to);
      const angle=a.angleTo(b),km=6371.0088*angle;
      reading='约 '+(Math.round(km/10)*10).toLocaleString('zh-CN')+' 公里';
      // Sample the shortest arc on the sphere, then drape those locations over the map.
      const samples=Math.ceil(km/8), q=new V();
      for(let i=0;i<=samples;i++){
        const t=i/samples;
        q.copy(a).multiplyScalar(Math.sin((1-t)*angle)).addScaledVector(b,Math.sin(t*angle)).normalize();
        measureArc.push(surface(Math.atan2(q.y,q.x)/rad,Math.asin(q.z)/rad,new V(),.018));
      }
    }
    for(const site of measurePlaces){
      const role=site===from?'start':site===to?'end':'';
      if(role) site.button.dataset.role=role;else delete site.button.dataset.role;
      site.button.setAttribute('aria-pressed',String(!!role));
      site.button.setAttribute('aria-label',site.name+(role==='start'?'，起点':role==='end'?'，终点':''));
    }
    $('measureHint').textContent=hint;
    $('measureRoute').textContent=route;
    $('measureReadout').textContent=reading;
    $('measureUndo').disabled=!from;
    $('measureAnnouncement').textContent=to?from.name+'到'+to.name+'，直线距离'+reading:from?from.name+'是起点，'+hint:hint;
    request();
  }

  function selectMeasurePlace(id) {
    const site=measureById.get(id);
    if(study!=='measure' || !site || site===measurePicks[0] || site===measurePicks[measurePicks.length-1]) return;
    measurePicks.push(site);
    refreshMeasureReading();
  }

  function enterMeasure() {
    if(!startStudy('measure')) return;
    $('measureStudy').hidden=false;
    measurePicks.length=0;
    for(const site of measurePlaces) site.world=surface(site.lon,site.lat,new V(),.018);
    refreshMeasureReading();
    travel(studyMapView(),480);
  }

  function leaveMeasure() {
    $('measureStudy').hidden=true;
    measurePicks.length=0;
    measureArc=[];
    finishStudy('measure');
  }

  function drawMeasureArc() {
    const parts=[];
    let penDown=false;
    for(const point of measureArc){
      const screen=measureProjected.copy(point).project(camera);
      if(screen.z<=-1 || screen.z>=1 ||
        (pose.range<16 && Math.abs(screen.x)<1.1 && Math.abs(screen.y)<1.1 && terrainOccludesPoint(point))){
        penDown=false;
        continue;
      }
      const x=(1+screen.x)*w/2, y=(1-screen.y)*h/2;
      parts.push((penDown?'L':'M')+x.toFixed(1)+','+y.toFixed(1));
      penDown=true;
    }
    const d=parts.join(' ');
    $('measureOutline').setAttribute('d',d);
    $('measureDashes').setAttribute('d',d);
  }

  function updateMeasure() {
    drawMeasureArc();
    const origin=root.getBoundingClientRect();
    const nearby=root.querySelectorAll('#studyHeader,.measure-deck,.maptools,#south:not([hidden])');
    const obstacles=Array.from(nearby,el=>{
      const rect=el.getBoundingClientRect();
      return {left:rect.left-origin.left,right:rect.right-origin.left,top:rect.top-origin.top,bottom:rect.bottom-origin.top};
    });
    for(const site of measurePlaces){
      const screen=measureProjected.copy(site.world).project(camera), button=site.button;
      const x=(1+screen.x)*w/2, y=(1-screen.y)*h/2;
      if(screen.z<=-1 || screen.z>=1 || x<7 || x>w-7 || y<7 || y>h-7 ||
         (pose.range<16 && terrainOccludesPoint(site.world))){
        button.hidden=true;continue;
      }
      button.hidden=false;
      const width=button.offsetWidth,height=button.offsetHeight;
      const left=-width-6,right=6,above=-height-4,below=4;
      const horizontal=site.left?[left,right]:[right,left], vertical=site.above?[above,below]:[below,above];
      const offsets=[
        [horizontal[0],vertical[0]],[horizontal[1],vertical[0]],[horizontal[0],vertical[1]],[horizontal[1],vertical[1]],
        [horizontal[0],-height/2],[horizontal[1],-height/2],[-width/2,vertical[0]],[-width/2,vertical[1]]
      ];
      const slot=offsets.find(([dx,dy])=>{
        const l=x+dx,t=y+dy,r=l+width,b=t+height;
        return l>=2 && t>=2 && r<=w-2 && b<=h-2 &&
          obstacles.every(box=>l>box.right+1 || r<box.left-1 || t>box.bottom+1 || b<box.top-1);
      });
      if(!slot){button.hidden=true;continue}
      const [dx,dy]=slot;
      const lenX=limit(0,dx+4,dx+width-4),lenY=limit(0,dy+9,dy+height-9);
      button.style.transform='translate('+(x+dx).toFixed(1)+'px,'+(y+dy).toFixed(1)+'px)';
      button.style.setProperty('--dot-x',(-dx)+'px');
      button.style.setProperty('--dot-y',(-dy)+'px');
      button.style.setProperty('--leader-length',Math.hypot(lenX,lenY)+'px');
      button.style.setProperty('--leader-angle',Math.atan2(lenY,lenX)+'rad');
      obstacles.push({left:x+dx,right:x+dx+width,top:y+dy,bottom:y+dy+height});
    }
  }

  for(const site of measurePlaces){
    const button=document.createElement('button');
    button.type='button';button.className='measure-pin';button.dataset.measurePlace=site.id;
    button.innerHTML='<span class="measure-leader" aria-hidden="true"></span><span class="measure-anchor" aria-hidden="true"></span><span class="measure-name"></span>';
    button.lastElementChild.textContent=site.name;button.hidden=true;
    // Physical pointers use the shared map gesture handler so a drag over a label still pans.
    button.onclick=event=>{if(event.detail===0) selectMeasurePlace(site.id)};
    $('measureMarks').append(button);
    site.button=button;
  }
  $('measureUndo').onclick=()=>{
    if(measurePicks.length){measurePicks.pop();refreshMeasureReading()}
  };
