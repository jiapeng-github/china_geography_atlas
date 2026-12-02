'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const root = $('stage'), canvas = $('terrain');
  const entry = new URLSearchParams(location.search);
  const embedded = entry.get('embedded')==='1';
  document.documentElement.classList.toggle('android-atlas',embedded && /Android/i.test(navigator.userAgent));
  $('atlasHome').hidden=!embedded;
  $('terrainMark').hidden=embedded;
  const V = THREE.Vector3, rad = Math.PI/180;
  // 100 km per model unit. Lambert conformal conic keeps all map coordinates on one plane.
  const earthRadius = 63.71, heightScale = 16/100000;
  const tangent = phi => Math.tan(Math.PI/4+phi/2);
  const parallel1=25*rad, parallel2=47*rad;
  const cone=Math.log(Math.cos(parallel1)/Math.cos(parallel2))/Math.log(tangent(parallel2)/tangent(parallel1));
  const rhoFactor=earthRadius*Math.cos(parallel1)*Math.pow(tangent(parallel1),cone)/cone;
  const rhoOrigin=rhoFactor/Math.pow(tangent(35*rad),cone);
  const nearLimit = 2.8;
  let farLimit = 77;
  const limit = (n,lo,hi) => Math.max(lo, Math.min(hi,n));
  const wrap = n => ((n + 180) % 360 + 360) % 360 - 180;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const national = {lon:105, lat:33.4, range:44, pitch:42, heading:0};
  const pose = {...national};
  const places = [
    {id:'plateau', name:'青藏高原', kind:'高原', lon:91.5, lat:32.6, range:13.8, pitch:31, heading:-9, story:'这里一大片土地都高高隆起。转一转方向，你会看到高原上还有一道道更高的山脊。'},
    {id:'basin', name:'四川盆地', kind:'盆地', lon:104.5, lat:30.7, focusLon:105.25, focusLat:30.5, range:10.8, pitch:54, heading:0, story:'中间的土地较低，四周的山地较高。'},
    {id:'middle', name:'长江', kind:'河流', lon:114.28735, lat:30.576, range:8.2, pitch:37, heading:30, story:'在武汉附近，长江流过宽阔的平原。沿河向西滑，你会看到它经过的山地和三峡。'},
    {id:'yangtze', name:'长江三峡', kind:'河流', lon:110.3289, lat:31.0379, range:4.6, pitch:37, heading:56, story:'长江在这里穿过群山。沿着蓝色河道转个弯，两岸的山脊也会跟着换个模样。'},
    {id:'himalaya', name:'喜马拉雅山脉', kind:'山脉', lon:86.8, lat:28.4, range:7.2, pitch:26, heading:13, story:'沿青藏高原的南边看，许多高峰连成一条长弧。转到侧面，山脊和前面的低地更容易分清。'},
    {id:'tarim', name:'塔里木盆地', kind:'盆地', lon:83.5, lat:39.2, range:12.5, pitch:35, heading:5, story:'把视野拉远些，能看到北边的天山和南边的昆仑山。两列高山之间，铺着一大片较低的土地。'},
    {id:'yellow', name:'黄河', kind:'河流', lon:109.4309, lat:40.5153, range:8.3, pitch:39, heading:8, story:'黄河在河套平原向东流。把视野拉远，就能看到它在北方绕出的那个大弯。'},
    {id:'northplain', name:'华北平原', kind:'平原', lon:116.2, lat:36.4, range:13, pitch:34, heading:-14, story:'地面平缓开阔。向西滑到太行山脚下，平原和山地的交界就很清楚了。'},
    {id:'northeast', name:'东北平原', kind:'平原', lon:125, lat:45, range:13.7, pitch:35, heading:10, story:'在东北，大片平原伸展在山地之间。沿着低地滑动，两旁的山会慢慢靠近，又渐渐分开。'},
    {id:'qinghai', name:'青海湖', kind:'湖泊', lon:100.18, lat:36.9, range:5.5, pitch:34, heading:-15, story:'高原上也有大湖。看一看湖面的边缘，再看看四周，湖水就躺在山地之间。'},
    {id:'taiwan', name:'台湾山地', kind:'山地', lon:121.12, lat:23.59, range:6.7, pitch:31, heading:-17, story:'台湾岛的山地大体从北向南延伸。转过山脊，东西两边都能望见海。'},
    {id:'hainan', name:'海南岛', kind:'岛屿', lon:109.7, lat:18.9, range:7.3, pitch:36, heading:12, story:'从海岸往岛里看，低地渐渐升高。岛屿中部是山地，周围是海。'},
    {id:'southsea', name:'南海', kind:'海域', lon:114.2, lat:11.5, range:18, pitch:48, heading:0, story:'向北拉远一些，可以看到海南岛。海南岛的南面，是宽广的南海。'}
  ];
  const shortcutIds = ['plateau','basin','yangtze'];
  function placeView(p) {
    return {lon:p.focusLon ?? p.lon, lat:p.focusLat ?? p.lat, range:p.range, pitch:p.pitch, heading:p.heading};
  }
  const icon = name => '<svg aria-hidden="true"><use href="#i-'+name+'"/></svg>';
  const isWater = p => ['河流','湖泊','海域'].includes(p.kind);
  const assets = JSON.parse($('map-assets').textContent);
  $('map-assets').remove();
  let renderer, chinaGrid, detailGrid, camera, scene, flight, selection, samplePin;
  let ready = false, frame = 0, w = 1, h = 1, currentRatio = 1;
  const chunks = [], pins = [], raycaster = new THREE.Raycaster();
  // A station is a view the child intentionally left, including any open information card.
  const returnTrail = [];
  let activePlace = null, basinPreview = null;
  let study = null, studyReturn = null;
  const staticStudies = new Set(['basins','coast','lakes','canal']);
  const focusPlane = new THREE.Plane(new V(0,1,0),0);
  const focus = new V(), up = new V(0,1,0), north = new V(), east = new V(), forward = new V();
  const tmp = new V(), tmp2 = new V(), samplePosition = new V();
  const pointerMap = new Map();
  let gesture, wheelEnd = 0;

  function project(lon,lat,height,out) {
    const rho=rhoFactor/Math.pow(tangent(lat*rad),cone),theta=cone*(lon-105)*rad;
    return out.set(rho*Math.sin(theta),height,rho*Math.cos(theta)-rhoOrigin);
  }
  function geographic(x,z) {
    const dy=z+rhoOrigin, rho=Math.hypot(x,dy);
    return {lon:105+Math.atan2(x,dy)/cone/rad,lat:(2*Math.atan(Math.pow(rhoFactor/rho,1/cone))-Math.PI/2)/rad};
  }
  function readGrid(grid,lon,lat,out) {
    const x = limit((lon-grid.west)*grid.sx,0,grid.width-1.00001);
    const y = limit((grid.north-lat)*grid.sy,0,grid.height-1.00001);
    const i = Math.floor(x), j = Math.floor(y), u=x-i, v=y-j;
    const a=j*grid.width+i, b=a+grid.width, meters=grid.meters;
    out.z = ((1-u)*meters[a]+u*meters[a+1])*(1-v) + ((1-u)*meters[b]+u*meters[b+1])*v;
    const flags=grid.flags;
    out.water = flags[(j+(v>=.5?1:0))*grid.width+i+(u>=.5?1:0)]>>6;
    out.cover=(((1-u)*(flags[a]&63)+u*(flags[a+1]&63))*(1-v)
      + ((1-u)*(flags[b]&63)+u*(flags[b+1]&63))*v)/63;
    out.relief = out.cover*(.14+(out.water===2?0:out.z*heightScale));
    return out;
  }
  const groundSample = {}, coarseSample = {};
  function ground(lon,lat) {
    const margin=Math.min(lon-80,115-lon,lat-25,39-lat);
    if(margin>0) {
      const fine=readGrid(detailGrid,lon,lat,groundSample);
      if(margin<.45) {
        const base=readGrid(chinaGrid,lon,lat,coarseSample);
        const t=margin/.45,weight=t*t*(3-2*t);
        fine.z=base.z+(fine.z-base.z)*weight;
        fine.relief=base.relief+(fine.relief-base.relief)*weight;
      }
      return fine;
    }
    return readGrid(chinaGrid,lon,lat,groundSample);
  }
  function surface(lon,lat,out,offset=0) {
    return project(lon,lat,ground(lon,lat).relief+offset,out);
  }
  const basinSites = [
    {id:'floor', name:'盆地里面', lon:103.90, lat:30.75, side:1},
    {id:'ridge', name:'西边的高山', lon:103.14, lat:31.13, side:-1}
  ];
  function initializeBasinObservations() {
    for(const site of basinSites) {
      const element=document.createElement('div');
      element.className='basin-observation'; element.dataset.site=site.id;
      element.setAttribute('aria-hidden','true');
      const caption=document.createElement('button');
      caption.type='button';caption.textContent=site.name;
      caption.setAttribute('aria-label',site.name+'，读取海拔');
      caption.onclick=e=>{if(e.detail===0) takeBasinSample(site)};
      element.append(caption); $('basinObservations').append(element);
      Object.assign(site,{element,caption,position:surface(site.lon,site.lat,new V(),.015),screen:new V()});
    }
  }
  const sightLine = new V(), sightPoint = new V();
  // Concentrate sightline samples near the anchor, where an intervening ridge can hide it.
  const sightFractions = [.008,.018,.032,.053,.081,.12,.18,.25,.35,.49,.66,.82];
  function terrainOccludesPoint(position) {
    sightLine.copy(camera.position).sub(position);
    for(const t of sightFractions) {
      sightPoint.copy(position).addScaledVector(sightLine,t);
      const at=geographic(sightPoint.x,sightPoint.z);
      if(sightPoint.y<ground(at.lon,at.lat).relief-.018) return true;
    }
    return false;
  }
  function updateBasinObservations(blocked,occupied) {
    const nearby=activePlace?.id==='basin' && pose.range<18 &&
      Math.hypot((pose.lon-105.25)*.85,pose.lat-30.5)<6.5;
    for(const site of basinSites) site.screen.copy(site.position).project(camera);
    // A centered observation gets first choice of label space when the two anchors converge.
    const byCenter=(a,b)=>Math.hypot(a.screen.x*w,a.screen.y*h)-Math.hypot(b.screen.x*w,b.screen.y*h);
    const sites=nearby?basinSites.slice().sort(byCenter):basinSites;
    const obstacles=blocked.slice();
    if(nearby && samplePin && !samplePin.p.siteId) {
      const p=sightPoint.copy(samplePin.pos).project(camera);
      const x=(p.x+1)*w/2,y=(1-p.y)*h/2;
      obstacles.push({left:x-68,right:x+68,top:y-50,bottom:y+8});
    }
    let visibleCount=0;
    for(const site of sites) {
      const {screen,position,element,caption}=site;
      const x=(1+screen.x)*w/2,y=(1-screen.y)*h/2;
      let shown=false;
      if(nearby && screen.z>0 && screen.z<1 && x>4 && x<w-4 && y>4 && y<h-4 && !terrainOccludesPoint(position)) {
        const width=caption.offsetWidth,height=caption.offsetHeight;
        const other=site===basinSites[0]?basinSites[1]:basinSites[0];
        const side=Math.sign(screen.x-other.screen.x) || site.side;
        const outside=side*(width/2+12);
        for(const [dx,dy] of [[outside,-16],[0,-18],[-outside,-16],[outside,height+16],[-outside,height+16]]) {
          const left=x+dx-width/2,right=left+width,bottom=y+dy,top=bottom-height;
          if(left<4 || right>w-4 || top<4 || bottom>h-4) continue;
          const box={left,right,top,bottom,x:(left+right)/2,y:(top+bottom)/2,width,height};
          // Include the pin and leader when testing toolbar and callout spacing.
          const extent={left:Math.min(left,x),right:Math.max(right,x),top:Math.min(top,y),bottom:Math.max(bottom,y)};
          if(obstacles.some(b=>extent.left<b.right+5 && extent.right>b.left-5 &&
                               extent.top<b.bottom+5 && extent.bottom>b.top-5)) continue;
          const endX=limit(x,left+8,right-8)-x,endY=limit(y,top,bottom)-y;
          element.style.transform='translate('+x.toFixed(1)+'px,'+y.toFixed(1)+'px)';
          element.style.setProperty('--stem',Math.hypot(endX,endY).toFixed(1)+'px');
          element.style.setProperty('--angle',Math.atan2(endY,endX)+'rad');
          caption.style.transform='translate('+(left-x).toFixed(1)+'px,'+(top-y).toFixed(1)+'px)';
          occupied.push(box); obstacles.push(extent);
          shown=true; visibleCount++; break;
        }
      }
      element.setAttribute('aria-hidden',String(!shown));
      caption.tabIndex=shown?0:-1;
    }
    return visibleCount>0;
  }
  function imageFor(url) {
    return new Promise((resolve,reject) => {
      const im = new Image();
      im.onload=() => resolve(im); im.onerror=() => reject(Error('地图资源读取失败')); im.src=url;
    });
  }
  function gridFrom(im,bounds) {
    const c=document.createElement('canvas'); c.width=im.width;c.height=im.height;
    const context=c.getContext('2d',{willReadFrequently:true}); context.drawImage(im,0,0);
    const bytes=context.getImageData(0,0,c.width,c.height).data;
    const length=c.width*c.height, meters=new Int16Array(length), flags=new Uint8Array(length);
    for(let i=0;i<length;i++) {
      const k=i*4;
      meters[i]=bytes[k]*256+bytes[k+1]-12000;
      flags[i]=bytes[k+2];
    }
    const [west,south,right,top]=bounds, width=c.width, height=c.height;
    c.width=c.height=1;
    return {meters,flags,width,height,west,north:top,sx:(width-1)/(right-west),sy:(height-1)/(top-south)};
  }
  const vertexShader = [
    'varying vec2 tex; varying float depth; varying float surfaceHeight;',
    'void main(){tex=uv;surfaceHeight=position.y;vec4 view=modelViewMatrix*vec4(position,1.);',
    'depth=-view.z;gl_Position=projectionMatrix*view;}'
  ].join('\n');
  /*PROFILE_SHADER*/
  /*RIDGE_SHADER*/
  /*RELIEF_SHADER*/
  const fragmentShader = [
    'uniform sampler2D atlas; uniform sampler2D fineAtlas; uniform float distanceToFocus;',
    'uniform sampler2D riverDistance; uniform bool showRiver; uniform float pixelRatio;',
    'uniform bool showBasin; uniform vec2 profileCursor;',
    'uniform sampler2D yellowRiverMask; uniform int riverStudyMode;',
    'uniform sampler2D ridgeBand; uniform bool ridgeBandVisible;',
    'uniform sampler2D reliefMask; uniform int reliefBand;',
    'varying vec2 tex; varying float depth; varying float surfaceHeight;',
    'void main(){vec3 rgb=texture2D(atlas,tex).rgb;',
    'vec2 lonLat=vec2(60.+90.*tex.x,60.*tex.y);',
    'vec2 xy=lonLat-vec2(80.,25.);',
    'float edge=min(min(xy.x,35.-xy.x),min(xy.y,14.-xy.y));',
    'float nearDetail=1.-smoothstep(13.,32.,distanceToFocus);',
    'if(edge>0. && nearDetail>0.)rgb=mix(rgb,texture2D(fineAtlas,xy/vec2(35.,14.)).rgb,smoothstep(0.,.45,edge)*nearDetail);',
    // Feather the local lowlands using terrain relief. Keep the main stem above the tint.
    'if(showBasin){',
    '  vec2 shift=lonLat-vec2(105.95,30.35);',
    '  float extent=length(vec2((shift.x-.37*shift.y)/3.35,shift.y/2.15));',
    '  float lowland=1.-smoothstep(.265,.415,surfaceHeight);',
    '  float glow=.63*lowland*(1.-smoothstep(.70,1.1,extent));',
    '  rgb=mix(rgb,min(vec3(1.),rgb*vec3(1.16,1.20,.71)+vec3(.05,.065,.012)),glow);',
    '}',
    // Sample the main-stem distance on the terrain itself, so ridges naturally occlude it.
    'vec2 riverUv=(lonLat-vec2(90.,25.))/vec2(30.,10.);',
    'if((showRiver || riverStudyMode>0) && all(greaterThanEqual(riverUv,vec2(0.))) && all(lessThanEqual(riverUv,vec2(1.)))){',
    '  float dist=texture2D(riverDistance,riverUv).r*32.;',
    '  vec2 texel=riverUv*vec2(2880.,960.);',
    '  float footprint=clamp(.5*(length(dFdx(texel))+length(dFdy(texel)))*pixelRatio,.68,8.);',
    '  float rim=1.-smoothstep(1.55*footprint,2.95*footprint,dist);',
    '  float core=1.-smoothstep(.9*footprint,1.95*footprint,dist);',
    '  float strength=riverStudyMode==3 ? .46 : 1.;',
    '  rgb=mix(rgb,vec3(.94,.98,.81),rim*.9*strength);',
    '  rgb=mix(rgb,vec3(.025,.38,.51),core*strength);',
    '}',
    // Yellow River dash phase follows each recorded centerline, independently of camera heading.
    'if(riverStudyMode>0){',
    '  vec2 yellowUv=(lonLat-vec2(95.,32.))/vec2(25.,10.);',
    '  if(all(greaterThanEqual(yellowUv,vec2(0.))) && all(lessThanEqual(yellowUv,vec2(1.)))){',
    '    vec2 sampleMask=texture2D(yellowRiverMask,yellowUv).rg;',
    '    vec2 texel=yellowUv*vec2(2400.,960.);',
    '    float footprint=clamp(.5*(length(dFdx(texel))+length(dFdy(texel)))*pixelRatio,.68,8.);',
    '    float dist=sampleMask.r*32.;',
    '    float rim=1.-smoothstep(1.55*footprint,2.95*footprint,dist);',
    '    float core=1.-smoothstep(.9*footprint,1.95*footprint,dist);',
    '    float dash=smoothstep(.66,.87,sampleMask.g)*(1.-smoothstep(.22*footprint,.76*footprint,dist));',
    '    float strength=riverStudyMode==2 ? .48 : 1.;',
    '    rgb=mix(rgb,vec3(1.,.97,.84),rim*.92*strength);',
    '    rgb=mix(rgb,vec3(.55,.27,.115),core*strength);',
    '    rgb=mix(rgb,vec3(1.,.82,.49),dash*.92*strength);',
    '  }',
    '}',
    ...reliefShader,
    ...profileShader,
    ...ridgeBandShader,
    'float haze=smoothstep(distanceToFocus*1.05+4.,distanceToFocus*1.8+24.,depth)*.34;',
    'rgb=mix(rgb,vec3(.9098,.9294,.8863),haze);',
    'gl_FragColor=vec4(rgb,1.);}'
  ].join('\n');
  const materials=[];
  let basinHighlighted=false;
  let riverHighlighted=false;
  function updatePlaceActions() {
    const riverCard=selection?.id==='middle' || selection?.id==='yangtze';
    $('riverShow').hidden=!riverCard || riverHighlighted;
    $('riverVisit').hidden=!selection?.overview;
    $('compareRivers').hidden=!riverCard && selection?.id!=='yellow';
    $('compareBasins').hidden=selection?.kind!=='盆地';
    $('compareEdge').hidden=selection?.id!=='northplain';
    $('compareCoast').hidden=selection?.id!=='hainan';
    $('compareLakes').hidden=selection?.id!=='qinghai';
    $('riverLayer').hidden=!riverHighlighted;
  }
  function setRiverHighlight(enabled) {
    riverHighlighted=!!enabled;
    for(const mat of materials) mat.uniforms.showRiver.value=riverHighlighted;
    updatePlaceActions();request();
  }
  function setBasinHighlight(enabled) {
    if(basinHighlighted===enabled) return;
    basinHighlighted=enabled;
    for(const mat of materials) mat.uniforms.showBasin.value=enabled;
    request();
  }
  function mapTexture(im) {
    const texture=new THREE.Texture(im); texture.needsUpdate=true;
    texture.anisotropy=Math.min(6,renderer.capabilities.getMaxAnisotropy());
    texture.colorSpace=THREE.NoColorSpace;
    return texture;
  }
  function material(im,fine,mainStem,yellowStem) {
    const texture=mapTexture(im);
    const mask=mapTexture(mainStem);
    const yellowMask=mapTexture(yellowStem);
    for(const riverMask of [mask,yellowMask]) {
      riverMask.generateMipmaps=false;
      riverMask.minFilter=THREE.LinearFilter;
      riverMask.anisotropy=1;
    }
    const mat=new THREE.ShaderMaterial({vertexShader,fragmentShader,extensions:{derivatives:true},
      uniforms:{atlas:{value:texture},fineAtlas:{value:mapTexture(fine)},distanceToFocus:{value:national.range},
        riverDistance:{value:mask},showRiver:{value:false},yellowRiverMask:{value:yellowMask},riverStudyMode:{value:0},
        showBasin:{value:basinHighlighted},pixelRatio:{value:1},
        reliefMask:{value:null},reliefBand:{value:0},
        profileCursor:{value:new THREE.Vector2(0,0)},
        ridgeBand:{value:null},ridgeBandVisible:{value:false}}});
    materials.push(mat);return mat;
  }
  function terrainMesh(left,bottom,right,top,nx,ny) {
    const verts=[],uvs=[],indices=[], vector=new V(), stride=nx+1;
    for(let j=0;j<=ny;j++) {
      const lat=top-(top-bottom)*j/ny;
      for(let i=0;i<=nx;i++) {
        const lon=left+(right-left)*i/nx;
        surface(lon,lat,vector); verts.push(vector.x,vector.y,vector.z);
        uvs.push((lon-60)/90,lat/60);
        if(i===nx || j===ny) continue;
        const a=j*stride+i, b=a+stride;
        indices.push(a,b,a+1,a+1,b,b+1);
      }
    }
    {
      // Vertical skirts join neighboring mesh resolutions along their common edge.
      const rim=[];
      for(let i=0;i<nx;i++) rim.push(i);
      for(let j=0;j<ny;j++) rim.push(j*stride+nx);
      for(let i=nx;i>0;i--) rim.push(ny*stride+i);
      for(let j=ny;j>0;j--) rim.push(j*stride);
      const start=verts.length/3;
      rim.forEach(a => {
        vector.fromArray(verts,a*3);
        vector.y-=.42;
        verts.push(vector.x,vector.y,vector.z);uvs.push(uvs[a*2],uvs[a*2+1]);
      });
      for(let k=0;k<rim.length;k++) {
        const l=(k+1)%rim.length;
        indices.push(rim[k],rim[l],start+k,rim[l],start+l,start+k);
      }
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
    g.setIndex(indices);g.computeBoundingSphere();return g;
  }
  function detail() {
    for(const tile of chunks) {
      const half=tile.span/2;
      const dx=Math.max(0,Math.abs(tile.left+half-pose.lon)-half)*.82;
      const dy=Math.max(0,Math.abs(tile.bottom+half-pose.lat)-half);
      const nearby=Math.hypot(dx,dy);
      const res=pose.range<7.5 && nearby<3.5 ? 176 : pose.range<20 && nearby<6.5 ? 112 : tile.base;
      if(tile.res===res) continue;
      if(!tile.geometry[res]) tile.geometry[res]=terrainMesh(tile.left,tile.bottom,tile.left+tile.span,tile.bottom+tile.span,res,res);
      tile.mesh.geometry=tile.geometry[res]; tile.res=res;
      for(const old of [112,176]) {
        if(old!==res && tile.geometry[old]) {tile.geometry[old].dispose();delete tile.geometry[old]}
      }
    }
  }
  function pointCamera() {
    surface(pose.lon,pose.lat,focus);
    const convergence=cone*(pose.lon-105)*rad;
    east.set(Math.cos(convergence),0,-Math.sin(convergence));north.set(-Math.sin(convergence),0,-Math.cos(convergence));
    forward.copy(north).multiplyScalar(Math.cos(pose.heading*rad)).addScaledVector(east,Math.sin(pose.heading*rad));
    camera.position.copy(focus).addScaledVector(up,pose.range*Math.sin(pose.pitch*rad))
      .addScaledVector(forward,-pose.range*Math.cos(pose.pitch*rad));
    const at=geographic(camera.position.x,camera.position.z);
    const floor=ground(at.lon,at.lat).relief+.28;
    camera.position.y=Math.max(camera.position.y,floor);
    camera.up.copy(up);camera.lookAt(focus);camera.updateMatrixWorld();
    materials.forEach(m => m.uniforms.distanceToFocus.value=pose.range);
  }
  function setRay(x,y) {
    raycaster.setFromCamera({x:2*x/w-1,y:1-2*y/h},camera);
  }
  function onFocusPlane(x,y,result) {
    setRay(x,y);
    focusPlane.constant=-focus.y;
    return raycaster.ray.intersectPlane(focusPlane,result);
  }
  function pick(x,y) {
    setRay(x,y);
    const intersections=raycaster.intersectObjects(scene.children,false);
    if(!intersections.length) return null;
    const point=intersections[0].point;
    return {...geographic(point.x,point.z),hitPoint:point.clone(),sampleEye:camera.position.clone()};
  }
  function constrain() {
    pose.lat=limit(pose.lat,3,55.5);pose.lon=limit(pose.lon,71,137.5);
    pose.range=limit(pose.range,nearLimit,farLimit);pose.pitch=limit(pose.pitch,21,82);pose.heading=wrap(pose.heading);
  }
  function pan(a,b,c,d) {
    pointCamera();
    const first=onFocusPlane(a,b,new V()), second=onFocusPlane(c,d,new V());
    if(first && second && first.distanceTo(second)<pose.range*.6) {
      Object.assign(pose,geographic(focus.x+first.x-second.x,focus.z+first.z-second.z));
    } else {
      const scale=pose.range/h*.72, ex=(a-c)*scale, no=(d-b)*scale;
      const angle=pose.heading*rad;
      pose.lon+=(ex*Math.cos(angle)+no*Math.sin(angle))/Math.max(.55,Math.cos(pose.lat*rad));
      pose.lat+=no*Math.cos(angle)-ex*Math.sin(angle);
    }
    constrain();request();
  }
  function zoom(factor,x=w/2,y=h/2) {
    pointCamera();const before=onFocusPlane(x,y,new V());
    pose.range=limit(pose.range*factor,nearLimit,farLimit);pointCamera();
    const after=onFocusPlane(x,y,new V());
    if(before && after && before.distanceTo(after)<pose.range*.6) {
      Object.assign(pose,geographic(focus.x+before.x-after.x,focus.z+before.z-after.z));
    }
    constrain();request();
  }
  function request() {
    if(ready && !frame && !document.hidden) frame=requestAnimationFrame(draw);
  }
  function draw(now) {
    frame=0;
    if(flight) {
      const t=limit((now-flight.time)/flight.duration,0,1);
      const eased=t*t*(3-2*t), start=flight.start,end=flight.end;
      for(const key of ['lat','lon','pitch']) pose[key]=start[key]+(end[key]-start[key])*eased;
      pose.heading=wrap(start.heading+wrap(end.heading-start.heading)*eased);
      pose.range=Math.exp(Math.log(start.range)+(Math.log(end.range)-Math.log(start.range))*eased);
      pose.range+=flight.arc*Math.sin(Math.PI*eased);
      if(t>=1) {
        const finished=flight;
        Object.assign(pose,end);
        flight=null;
        if(finished.onArrival) finished.onArrival();
      }
    }
    constrain();pointCamera();
    if(!flight && pointerMap.size===0 && performance.now()>=wheelEnd) detail();
    $('south').hidden=pose.range<31 || !!selection;
    updateCompassCard();
    if(!study) updateLabels();
    if(study==='rivers') updateRiverStudyView();
    if(study==='edge') updateEdgeStudy();
    if(study==='ridge') updateRidgeStudy();
    if(study==='measure') updateMeasure();
    if(!staticStudies.has(study)) renderer.render(scene,camera);
    $('needle').style.transform='rotate('+(-pose.heading)+'deg)';

    $('tiltText').textContent=pose.pitch>55?'斜看':'俯视';
    $('minus').disabled=pose.range>=farLimit-.01;$('plus').disabled=pose.range<=nearLimit+.01;
    if(flight || wheelEnd>performance.now()) request();
  }
  function travel(target, duration=850, navigation={}) {
    const end={...pose,...target};
    const delta=Math.hypot((end.lon-pose.lon)*.83,end.lat-pose.lat);
    flight={...navigation,start:{...pose},end,time:performance.now(),duration:reduced?1:duration,
      arc:Math.min(delta*.30,9)};
    request();
  }
  function quiet() {$('hint').classList.add('quiet')}
  function closeCard() {
    setBasinPreview(null);
    elevationPair=null;selection=null;updateElevationTools();$('measurement').hidden=false;$('readout').hidden=true;delete $('readout').dataset.place;
    if(samplePin) {samplePin.el.remove();samplePin=null}
    request();
  }
  function showCard(p) {
    closeCard();quiet();selection=p;
    const g=ground(p.lon,p.lat), sea=g.water===2;
    $('readout').dataset.place=p.id;
    $('kind').textContent=p.overview?'干流':p.kind;
    $('readout').classList.toggle('river-overview',!!p.overview);
    updatePlaceActions();
    $('placeName').textContent=p.name;
    $('story').textContent=p.story || '';
    $('story').hidden=!p.story;
    const reading=sea?'海面约 0 米':'附近地形海拔约 '+(Math.round(g.z/10)*10).toLocaleString('zh-CN')+' 米';
    $('measurement').textContent=reading+'　·　'+p.lat.toFixed(1)+'°N  '+p.lon.toFixed(1)+'°E';
    $('readout').hidden=false;
    if(p.id==='sample') {samplePin=mapPin(p);updateElevationTools()}
    request();
  }
  // Point records contain geographic coordinates and, for a free tap, the ray's mesh intersection.
  // Replacing the pair as a whole keeps each navigation snapshot independent.
  let elevationPair=null;
  function sampleAt(at,site) {
    if(!at || at.lon<60 || at.lon>150 || at.lat<0 || at.lat>60) return null;
    const g=ground(at.lon,at.lat);
    if(g.cover<.24 && g.water!==2) return null;
    const meters=g.water===2?0:Math.round(g.z/10)*10 || 0;
    const name=site?.name ?? (g.water===2?'这片海面':g.water===1?'这片湖区':'脚下的地形');
    return {...at,id:'sample',kind:'地图取样',name,siteId:site?.id,meters,water:g.water};
  }
  const metersText=n=>n.toLocaleString('zh-CN')+' 米';
  function updateElevationTools() {
    const tools=$('elevationTools'), sample=selection?.id==='sample';
    tools.hidden=!sample;
    const pair=sample?elevationPair:null;
    for(const pin of $('comparisonMarkers').children) pin.hidden=true;
    for(const site of basinSites) {
      site.element.classList.toggle('sampled',sample && selection.siteId===site.id);
      const order=site.id===pair?.first.siteId?'①':site.id===pair?.second?.siteId?'②':'';
      if(order) {site.element.dataset.order=order;site.caption.dataset.order=order}
      else {delete site.element.dataset.order;delete site.caption.dataset.order}
    }
    if(!sample) return;
    const first=pair?.first ?? selection,second=pair?.second;
    const values=$('sampleValues');
    values.replaceChildren();tools.dataset.mode=!pair?'single':second?'pair':'choose';
    $('compareElevation').textContent=!pair?'和另一处比':second?'结束比较':'取消比较';
    if(second) {
      const difference=second.meters-first.meters;
      const higher=difference>=0?second:first,lower=difference>=0?first:second;
      const name=(p)=>p.siteId?p.name:(p===first?'第一处':'第二处');
      $('placeName').textContent=difference===0?'两处海拔大约相同':
        name(higher)+'比'+name(lower)+'高约 '+metersText(Math.abs(difference));
    } else if(pair) $('placeName').textContent='再点另一处地面';
    else $('placeName').textContent=first.name;
    $('kind').textContent=pair?'两处海拔':'地图取样';
    $('measurement').hidden=!!pair;
    for(const [index,point] of [first,second].entries()) {
      const pointer=tools.querySelectorAll('.meter-scale i')[index];
      pointer.hidden=!point;
      if(!point) continue;
      pointer.style.left=limit((point.meters+500)/9400*100,0,100)+'%';
      if(pair) {
        const value=document.createElement('span');
        value.textContent=(index===0?'① ':'② ')+(point.siteId?point.name+' ':'')+'约 '+metersText(point.meters);
        values.append(value);
      }
    }
  }
  function elevationSnapshot() {return elevationPair}
  function restoreElevation(stored) {
    if(stored && selection!==stored.first) showCard(stored.first);
    elevationPair=stored ?? null;
    if(selection?.id==='sample') {
      if(elevationPair && samplePin) {samplePin.el.remove();samplePin=null}
      if(!elevationPair && !samplePin) samplePin=mapPin(selection);
    }
    updateElevationTools();request();
  }
  function cancelElevationStep() {
    if(!elevationPair) return false;
    restoreElevation(null);return true;
  }
  function takeSample(point) {
    if(!point) {if(!elevationPair) closeCard();return}
    if(!elevationPair) {showCard(point);return}
    const first=elevationPair.first;
    const distinct=Math.hypot(first.lon-point.lon,first.lat-point.lat)>1e-5;
    if(!distinct) return;
    restoreElevation({first,second:point});
  }
  function takeBasinSample(site) {
    takeSample(sampleAt({lon:site.lon,lat:site.lat,hitPoint:site.position,sampleEye:camera.position.clone()},site));
  }
  function positionComparisonPins(blocked) {
    if(!elevationPair) return;
    const displayed=[];
    for(const [index,point] of [elevationPair.first,elevationPair.second].entries()) {
      const pin=$('comparisonMarkers').children[index];
      pin.hidden=true;
      if(!point) continue;
      const site=basinSites.find(s=>s.id===point.siteId);
      if(site?.element.getAttribute('aria-hidden')==='false') continue;
      const groundPoint=point.hitPoint;
      const proj=tmp.copy(groundPoint).project(camera);
      const x=(1+proj.x)*w/2,y=(1-proj.y)*h/2;
      if(proj.z<=-1 || proj.z>=1 || x<12 || x>w-12 || y<12 || y>h-12) continue;
      if(blocked.some(b=>x+14>b.left && x-14<b.right && y+14>b.top && y-14<b.bottom)) continue;
      if(pose.range<16 && point.sampleEye.distanceToSquared(camera.position)>1e-7 && terrainOccludesPoint(groundPoint)) continue;
      pin.hidden=false;displayed.push({pin,x,y});
    }
    const crowded=displayed.length===2 && Math.hypot(displayed[0].x-displayed[1].x,displayed[0].y-displayed[1].y)<28;
    for(const [index,{pin,x,y}] of displayed.entries()) {
      const offsetX=crowded?(index===0?-100:0):-50;
      pin.style.transform='translate('+x.toFixed(1)+'px,'+y.toFixed(1)+'px) translate('+offsetX+'%,-50%)';
    }
  }
  function snapshot() {
    return {
      pose:{...pose}, place:activePlace, card:selection, preview:basinPreview,
      river:riverHighlighted, elevation:elevationSnapshot()
    };
  }
  function sameView(a,b) {
    return Math.hypot(a.lon-b.lon,a.lat-b.lat)<.02 && Math.abs(a.range-b.range)<.04 &&
      Math.abs(a.pitch-b.pitch)<.3 && Math.abs(wrap(a.heading-b.heading))<.4;
  }
  function updateReturnButton() {
    $('returnView').hidden=returnTrail.length===0;
  }
  function updateShortcuts() {
    for(const button of $('shortcuts').children) {
      button.setAttribute('aria-pressed',String(button.dataset.id===activePlace?.id));
    }
  }
  function jumpTo(target,place,interruptedDeparture) {
    // A second destination chosen during a flight retains the original departure.
    const from=interruptedDeparture ?? flight?.departure ?? snapshot();
    const repeat=place && !from.preview && from.place===place &&
      Math.hypot(from.pose.lon-target.lon,from.pose.lat-target.lat)<target.range*.45;
    if(!repeat && !sameView(from.pose,target) && returnTrail.at(-1)!==from) {
      returnTrail.push(from);
      if(returnTrail.length>3) returnTrail.shift();
    }
    restoreElevation(null);
    activePlace=place;
    updateShortcuts();
    if(place) showCard(place);else closeCard();
    quiet();updateReturnButton();
    // Retracting an unfinished jump to its departure must not leave a self-return.
    const onArrival=()=>{
      if(returnTrail.at(-1)===from && sameView(from.pose,target) && from.place===place) {
        returnTrail.pop();updateReturnButton();
      }
    };
    if(sameView(pose,target)) {
      flight=null;onArrival();request();return;
    }
    travel(target,place?900:800,{departure:from,onArrival});
  }
  function readPlace(p,move,interruptedDeparture) {
    if(move) jumpTo(placeView(p),p,interruptedDeparture);else showCard(p);
  }
  function returnToPrevious() {
    const previous=returnTrail.at(-1);
    if(!previous) return false;
    if(flight?.returning===previous) return true;
    quiet();
    // Commit only after arrival. A finger can interrupt and retry the same return.
    const departure=flight?.departure ?? snapshot();
    setBasinPreview(null);
    travel(previous.pose,350,{departure,returning:previous,onArrival:()=>{
      returnTrail.pop();activePlace=previous.place;
      updateShortcuts();
      if(previous.card) showCard(previous.card);else closeCard();
      setRiverHighlight(previous.river);
      restoreElevation(previous.elevation);
      setBasinPreview(previous.preview);
      updateReturnButton();
    }});
    return true;
  }
  // The primary anchor is the typesetting position, independent of a place's fly-to camera.
  const regionLabelAnchors = {
    plateau: [[90.8,32.7],[92.0,33.0]], basin: [[104.6,30.7],[105.4,30.8]],
    tarim: [[83.3,39.3],[82.4,39.0]], northplain: [[116.1,36.4],[116.4,36.9]],
  };
  // Natural Earth 1:10m main-stem samples: upstream tangent, label position, downstream tangent.
  const riverLetters = {
    middle: [[115.7252,29.8426],[116.5791,29.9952],[116.9486,30.4434]],
    yellow: [[108.6129,40.6541],[108.9294,40.5344],[109.2871,40.4882]],
  };
  const mainLabels = ['plateau','basin','middle','yellow','tarim','northplain','northeast','qinghai'];
  function mapPin(p) {
    const el=document.createElement('button');
    el.className='pin';
    el.classList.toggle('water',isWater(p));
    el.classList.toggle('spread',p.kind==='高原' || p.kind==='平原');
    el.classList.toggle('sample',p.id==='sample');
    el.classList.toggle('site-sample',!!p.siteId);
    el.dataset.id=p.id;
    const label=document.createElement('span');label.textContent=p.name;el.append(label);
    el.setAttribute('aria-label',p.name+'，'+p.kind);el.hidden=true;
    if(p.id==='basin') {
      el.setAttribute('aria-controls','placePreview');
      el.setAttribute('aria-expanded','false');
    }
    el.onclick=e=>{
      if(e.detail!==0) return;
      const keyboardFocus=document.activeElement===el && el.matches(':focus-visible');
      openMapPlace(p);
      if(keyboardFocus && basinPreview && p.id===basinPreview.id) {
        requestAnimationFrame(()=>{if(!$('placePreview').hidden) $('previewNear').focus({preventScroll:true})});
      }
    };
    $('labels').append(el);
    const bank=riverLetters[p.id];
    const points=bank ? [bank[1]] : regionLabelAnchors[p.id] || [[p.lon,p.lat]];
    const worldPoint=([lon,lat])=>surface(lon,lat,new V(),.018);
    const rank=mainLabels.indexOf(p.id);
    const anchors=p.hitPoint ? [p.hitPoint] : points.map(worldPoint);
    return {p,el,pos:anchors[0],anchors,slot:0,
      tangent: bank ? [worldPoint(bank[0]),worldPoint(bank[2])] : null,
      priority:rank<0 ? mainLabels.length : rank};
  }
  function riverLetterAngle(tangent) {
    const a=tmp.copy(tangent[0]).project(camera), b=tmp2.copy(tangent[1]).project(camera);
    let angle=Math.atan2((a.y-b.y)*h,(b.x-a.x)*w)/rad;
    if(angle>90) angle-=180;
    if(angle < -90) angle+=180;
    return angle;
  }
  function setBasinPreview(place) {
    basinPreview=place;
    const label=$('labels').querySelector('[data-id="basin"]');
    label?.setAttribute('aria-expanded',String(!!place));
    if(!place) {
      $('placePreview').hidden=true;
      $('previewConnector').hidden=true;
      setBasinHighlight(false);
    }
    request();
  }

  function dismissBasinPreview() {
    const focusWasInside=$('placePreview').contains(document.activeElement);
    setBasinPreview(null);
    if(focusWasInside) $('labels').querySelector('[data-id="basin"]')?.focus({preventScroll:true});
  }

  const previewPoint = new V();
  function positionBasinPreview(blocked) {
    if(!basinPreview) return;
    // Use the same terrain position as the map label, including its alternate position.
    const label=pins.find(pin=>pin.p===basinPreview);
    const projected=previewPoint.copy(label.anchors[label.slot]).project(camera);
    const x=(projected.x+1)*w/2, y=(1-projected.y)*h/2;
    const box=$('placePreview'), connector=$('previewConnector');
    if(pose.range<30 || projected.z<=-1 || projected.z>=1 || x<5 || x>w-5 || y<5 || y>h-5) {
      setBasinPreview(null);return;
    }

    box.hidden=false;
    const width=box.offsetWidth, height=box.offsetHeight, gutter=9, gap=18;
    const positions=[
      [x-width-gap,y-height-32], [x+gap,y-height-32],
      [x-width-gap,y+32], [x+gap,y+32],
      [x-width-60,y-height/2], [x+60,y-height/2]
    ];
    const clear=([left,top])=>blocked.every(b=>left+width+5<b.left || left-5>b.right ||
      top+height+5<b.top || top-5>b.bottom);
    const candidates=positions.map(([left,top])=>[
      limit(left,gutter,w-width-gutter), limit(top,gutter,h-height-gutter)
    ]);
    const position=candidates.find(candidate=>{
      const [left,top]=candidate;
      const coversLabel=x>left-48 && x<left+width+48 && y>top-24 && y<top+height+24;
      return !coversLabel && clear(candidate);
    });
    if(!position) {setBasinPreview(null);return}

    const [left,top]=position;
    box.style.transform='translate('+left+'px,'+top+'px)';
    const endX=limit(x,left+10,left+width-10), endY=limit(y,top,top+height);
    const dx=endX-x, dy=endY-y;
    // Keep the guide outside the label's 48 px touch area.
    const length=Math.hypot(dx,dy);
    const exit=Math.min(Math.abs(dx)>0?44*length/Math.abs(dx):Infinity,
      Math.abs(dy)>0?25*length/Math.abs(dy):Infinity);
    connector.hidden=length<=exit+2;
    connector.style.width=length+'px';
    connector.style.clipPath='inset(0 0 0 '+Math.min(exit,length)+'px)';
    connector.style.transform='translate('+x+'px,'+y+'px) rotate('+Math.atan2(dy,dx)+'rad)';
    blocked.push({left,right:left+width,top,bottom:top+height});
    setBasinHighlight(true);
  }

  function updateLabels() {
    const occupied=[], max=w<640?4:8;
    const origin=root.getBoundingClientRect();
    const panels=root.querySelectorAll('.brand,.mast-actions,.maptools,#returnView,#riverLayer,#readout,#south,#compassCard,#compassOrigin,#hint:not(.quiet)');
    const blocked=Array.from(panels).filter(el=>!el.hidden).map(el=>{
      const rect=el.getBoundingClientRect();
      return {left:rect.left-origin.left,top:rect.top-origin.top,right:rect.right-origin.left,bottom:rect.bottom-origin.top};
    });
    positionBasinPreview(blocked);
    const observingBasin=updateBasinObservations(blocked,occupied);
    positionComparisonPins(blocked);
    const moving=pointerMap.size>0 || !!flight || performance.now()<wheelEnd;
    const candidates=samplePin?[samplePin,...pins]:pins.slice();
    candidates.sort((a,b)=>Number(b.p.id===selection?.id)-Number(a.p.id===selection?.id) || a.priority-b.priority);
    for(const item of candidates) {
      const {p,el}=item;
      const selected=selection?.id===p.id;
      const suppressed=observingBasin && p.id!=='sample';
      const alternateRiver=pose.range>=30 ? p.id==='yangtze' : p.id==='middle' && pose.lon<111;
      const previewing=p.id===basinPreview?.id;
      if(suppressed || (!selected && !previewing && (alternateRiver || occupied.length>=max))) {el.hidden=true;continue}
      if(item.measuredAt!==w) {
        el.hidden=false;
        item.width=el.offsetWidth; item.height=el.offsetHeight; item.measuredAt=w;
      }
      const flow=item.tangent ? riverLetterAngle(item.tangent) : 0;
      const leader=!!item.tangent && Math.abs(flow)>52;
      const angle=leader ? 0 : limit(flow,-20,20);
      const width=item.width,height=item.height;
      // Keep the chosen geographic anchor while a finger is down. At rest the primary anchor wins.
      const slots=moving || previewing ? [item.slot] : item.anchors.keys();
      let placed=false;
      for(const slot of slots) {
        const pos=item.anchors[slot], projected=tmp.copy(pos).project(camera);
        if(projected.z<=-1 || projected.z>=1) continue;
        let x=(projected.x*.5+.5)*w,y=(.5-projected.y*.5)*h;
        if(leader) x+=width/2+11;
        else if(item.tangent) {x+=Math.sin(angle*rad)*12;y-=Math.cos(angle*rad)*12}
        else if(p.id==='qinghai') {x-=5;y-=12}
        else if(p.id==='sample') y-=height/2;
        const box={left:x-width/2-(leader?11:0),right:x+width/2,top:y-height/2,bottom:y+height/2};
        if(box.left<3 || box.right>w-3 || box.top<3 || box.bottom>h-3) continue;
        const overlaps=b=>box.left<b.right+3 && box.right>b.left-3 && box.top<b.bottom+3 && box.bottom>b.top-3;
        if(blocked.some(overlaps) || occupied.some(overlaps)) continue;
        // The tap's triangle is visible from the eye that picked it, including on a restored visit.
        const pickedFromHere=p.sampleEye && p.sampleEye.distanceToSquared(camera.position)<1e-7;
        if(pose.range<16 && !pickedFromHere && terrainOccludesPoint(pos)) continue;
        el.hidden=false;
        el.classList.toggle('active',selected);
        el.classList.toggle('previewed',previewing);
        el.classList.toggle('leader',leader);
        el.style.setProperty('--letter-angle',angle.toFixed(1)+'deg');
        el.style.transform='translate('+x.toFixed(1)+'px,'+y.toFixed(1)+'px) translate(-50%,-50%)';
        item.slot=slot;occupied.push(box);placed=true;break;
      }
      if(!placed) el.hidden=true;
    }
  }
  function openMapPlace(p,interruptedDeparture) {
    if(p.id==='basin' && pose.range>=30) {
      closeCard();quiet();setBasinPreview(p);
    } else if(p.id==='middle' && pose.range>=30) {
      showCard({...p,overview:true,story:'长江流过群山和平原。点亮干流，可以从高空顺着河道看。'});
    } else {
      readPlace(p,p.id!=='sample',interruptedDeparture);
    }
  }
  function tap(x,y,pinId,interruptedDeparture,siteId) {
    if(study==='measure') {selectMeasurePlace(pinId);return}
    if(study) return;
    const site=siteId && basinSites.find(s=>s.id===siteId);
    if(site) {takeBasinSample(site);return}
    if(pinId && pinId!=='sample' && !elevationPair) {
      const p=places.find(p=>p.id===pinId);if(p) openMapPlace(p,interruptedDeparture);return;
    }
    if(basinPreview && !pinId) {setBasinPreview(null);return}
    if(pinId==='sample' && selection?.id==='sample') return;
    takeSample(sampleAt(pick(x,y)));
  }
  function pair() {
    const [a,b]=Array.from(pointerMap.values());
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,distance:Math.hypot(b.x-a.x,b.y-a.y),angle:Math.atan2(b.y-a.y,b.x-a.x)/rad};
  }
  function wireGestures() {
    root.addEventListener('contextmenu',e=>{if(e.target===canvas || e.target.closest('.pin,.basin-observation,[data-measure-place]')) e.preventDefault()});
    root.addEventListener('pointerdown',e=>{
      const pin=e.target.closest('.pin,.basin-observation,[data-measure-place]');
      if(!ready || (e.target!==canvas && !pin) || (e.button!==0 && e.button!==2)) return;
      e.preventDefault();const departure=flight?.departure;flight=null;root.setPointerCapture(e.pointerId);
      pointerMap.set(e.pointerId,{x:e.clientX,y:e.clientY});canvas.classList.add('grabbing');
      if(pointerMap.size===1) gesture={x:e.clientX,y:e.clientY,departure,pin:pin?.dataset.measurePlace ?? pin?.dataset.id,site:pin?.dataset.site,orbit:e.button===2||e.shiftKey,moved:false,multi:false};
      else {gesture.multi=true;gesture.moved=true;gesture.prev=pair();quiet()}
    });
    root.addEventListener('pointermove',e=>{
      const old=pointerMap.get(e.pointerId);if(!old || !gesture) return;
      const current={x:e.clientX,y:e.clientY};
      if(pointerMap.size===1 && !gesture.moved && Math.hypot(current.x-gesture.x,current.y-gesture.y)<(e.pointerType==='touch'?8:4)) return;
      if(!gesture.moved) {gesture.moved=true;if(selection && !elevationPair) closeCard()}
      quiet();pointerMap.set(e.pointerId,current);
      if(pointerMap.size===1) {
        if(gesture.orbit) {pose.heading-=(current.x-old.x)*.26;pose.pitch+= (current.y-old.y)*.19;constrain();request()}
        else pan(old.x,old.y,current.x,current.y);
      } else if(pointerMap.size===2) {
        const oldPair=gesture.prev, next=pair();gesture.prev=next;
        if(!oldPair || oldPair.distance<7 || next.distance<7) return;
        const deg=wrap(next.angle-oldPair.angle);
        pose.heading-=deg;
        pose.pitch+= (next.y-oldPair.y)*.16;
        constrain();
        if(Math.abs(next.x-oldPair.x)>.05) pan(oldPair.x,next.y,next.x,next.y);
        zoom(oldPair.distance/next.distance,next.x,next.y);
      }
    });
    function end(e) {
      if(!pointerMap.has(e.pointerId)) return;
      pointerMap.delete(e.pointerId);
      if(pointerMap.size===0) {
        if(e.type==='pointerup' && !gesture.moved && !gesture.multi && !gesture.orbit) tap(e.clientX,e.clientY,gesture.pin,gesture.departure,gesture.site);
        gesture=null;canvas.classList.remove('grabbing');
      } else if(pointerMap.size===2) gesture.prev=pair();
      request();
    }
    root.addEventListener('pointerup',end);root.addEventListener('pointercancel',end);root.addEventListener('lostpointercapture',end);
    root.addEventListener('wheel',e=>{
      if(e.target!==canvas && !e.target.closest('.pin,.basin-observation,[data-measure-place]')) return;
      e.preventDefault();flight=null;quiet();
      const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?h:1);
      wheelEnd=performance.now()+125;
      zoom(Math.exp(limit(delta*.0016,-.65,.65)),e.clientX,e.clientY);
    },{passive:false});
  }
  function nationalView() {
    return {...national,range:national.range*Math.max(1,1.57*h/w)};
  }
  function fullView() {
    if(study==='edge') {setEdgeStudyCamera('oblique');return}
    if(study==='ridge') {resetRidgeStudyView();return}
    if(staticStudies.has(study)) return;
    if(study) travel(studyMapView(),480);
    else jumpTo(nationalView(),null);
  }
  function studyMapView() {
    const view=nationalView();
    if(study==='profile') view.range*=1.07;
    if(study==='relief') view.range*=1.04;
    return view;
  }
  const studies = {
    profile:{title:'地势起伏',open:openProfile,close:closeProfile},
    rivers:{title:'两条河一起看',open:openRivers,close:closeRivers},
    basins:{title:'两个盆地，一起看',open:openBasins,close:closeBasins},
    edge:{title:'山地接着平原',open:openEdgeStudy,close:closeEdgeStudy},
    coast:{title:'岛屿和半岛一起看',open:openCoastStudy,close:closeCoastStudy},
    relief:{title:'地形有多高？',open:openReliefStudy,close:closeReliefStudy},
    ridge:{title:'秦岭往哪边延伸？',open:openRidgeStudy,close:closeRidgeStudy},
    lakes:{title:'湖与河，怎么接？',open:openLakesStudy,close:closeLakesStudy},
    canal:{title:'京杭大运河',open:enterCanal,close:leaveCanal},
    measure:{title:'量一量，两地有多远',open:enterMeasure,close:leaveMeasure}
  };
  function startStudy(id) {
    if(!ready || study) return false;
    closeCompassCard(false);
    const menu=$('studyMenu');
    const trigger=menu.open ? $('readMap') : document.activeElement;
    studyReturn={view:snapshot(),trigger,fromShelf:menu.open};
    $('studyReturnLabel').textContent=menu.open?'返回图册':'返回地图';
    if(menu.open) menu.close();
    study=id;
    root.dataset.study=id;
    $('studyTitle').textContent=studies[id].title;
    $('studyHeader').hidden=false;
    $('south').inert=true;
    $('north').setAttribute('aria-label','恢复正北方向');
    $('north').removeAttribute('aria-expanded');
    flight=null;
    closeCard();
    setRiverHighlight(false);
    quiet();
    resize();
    if(id==='profile' || id==='rivers' || id==='relief') travel(studyMapView(),480);
    $('exitStudy').focus({preventScroll:true});
    return true;
  }
  function finishStudy(id) {
    if(study!==id) return;
    const {view,trigger,fromShelf}=studyReturn;
    study=null;studyReturn=null;flight=null;
    delete root.dataset.study;
    $('studyHeader').hidden=true;
    $('south').inert=false;
    $('north').setAttribute('aria-label','方向与位置');
    $('north').setAttribute('aria-expanded','false');
    Object.assign(pose,view.pose);
    activePlace=view.place;
    updateShortcuts();
    if(view.card) showCard(view.card);else closeCard();
    setRiverHighlight(view.river);
    restoreElevation(view.elevation);
    setBasinPreview(view.preview);
    resize();
    if(fromShelf) restoreShelf(id);
    else if(trigger instanceof HTMLElement) trigger.focus({preventScroll:true});
  }
  function exitStudy() {
    if(!study) return false;
    studies[study].close();
    return true;
  }
  function wireStudies() {
    initShelf();
    initCanal();
    $('readMap').onclick=()=>openShelf();
    $('openMeasure').onclick=enterMeasure;
    $('openProfile').onclick=openProfile;
    $('compareRivers').onclick=openRivers;
    $('compareBasins').onclick=openBasins;
    $('exitStudy').onclick=exitStudy;
    $('compareEdge').onclick=openEdgeStudy;
    $('compareCoast').onclick=openCoastStudy;
    $('compareLakes').onclick=openLakesStudy;
    for(const button of $('studyMenu').querySelectorAll('[data-open-study]')) {
      button.onclick=studies[button.dataset.openStudy].open;
    }
  }
  const placeGroups = [
    {id:'basins', label:'看盆地', kinds:['盆地']},
    {id:'waters', label:'河流湖泊', kinds:['河流','湖泊']},
    {id:'mountains', label:'山地高原', kinds:['山脉','山地','高原']},
    {id:'plains', label:'看平原', kinds:['平原']},
    {id:'seas', label:'海和岛', kinds:['海域','岛屿']}
  ];
  const previewCaptions = {
    plateau:'一大片高高隆起的土地', basin:'四周是山，中间较低',
    middle:'武汉附近的平原河段', yangtze:'长江穿过群山的河段',
    himalaya:'青藏高原南边的高山', tarim:'天山与昆仑山之间',
    yellow:'河套平原上的大河', northplain:'太行山以东的平地',
    northeast:'东北的大片低地', qinghai:'高原上的大湖',
    taiwan:'岛上南北延伸的山地', hainan:'岛的中部有山地', southsea:'海南岛以南的海面'
  };
  let finderGroup = placeGroups[0];

  function results() {
    const query = $('query').value.trim();
    const matches = places.filter(place => {
      if(!query) return finderGroup.kinds.includes(place.kind);
      const group = placeGroups.find(category => category.kinds.includes(place.kind));
      return [place.name,place.kind,previewCaptions[place.id],group.label]
        .some(word => word.includes(query));
    });
    for(const button of $('placeGroups').children) {
      button.setAttribute('aria-pressed',String(!query && button.dataset.group===finderGroup.id));
    }
    $('clearQuery').hidden = !$('query').value;
    $('finderEmpty').hidden = matches.length!==0;
    const cards = matches.map(place => {
      const button = document.createElement('button');
      button.dataset.id = place.id;
      const preview = document.createElement('img');
      preview.alt = '';
      preview.src = assets.placePreviews[place.id];
      const name = document.createElement('strong'), caption = document.createElement('span');
      name.textContent = place.name;
      caption.textContent = previewCaptions[place.id];
      button.append(preview,name,caption);
      button.onclick = () => {
        $('finder').close();
        readPlace(place,true);
      };
      return button;
    });
    $('matches').replaceChildren(...cards);
    $('matches').scrollTop = 0;
  }

  function wireFinder() {
    for(const group of placeGroups) {
      const button = document.createElement('button');
      button.dataset.group = group.id;
      button.textContent = group.label;
      button.onclick = () => {
        finderGroup = group;
        $('query').value = '';
        results();
      };
      $('placeGroups').append(button);
    }
    $('find').onclick = () => {
      quiet();
      $('query').value = '';
      results();
      $('finder').showModal();
    };
    $('clearQuery').onclick = () => {
      $('query').value = '';
      results();
      $('query').focus();
    };
    $('query').oninput = results;
    $('query').onkeydown = event => {
      if(event.key==='Enter' && !event.isComposing) {
        event.preventDefault();
        $('matches').querySelector('button')?.click();
      }
    };
  }
  function handleBack() {
    for(const id of ['finder','guide','studyMenu']) {if($(id).open) {$(id).close();return true}}
    if(closeCompassCard()) return true;
    if(exitStudy()) return true;
    if(basinPreview) {dismissBasinPreview();return true}
    if(cancelElevationStep()) return true;
    if(returnToPrevious()) return true;
    if(selection) {closeCard();return true}
    if(riverHighlighted) {setRiverHighlight(false);return true}
    return false;
  }
  window.terrainFlightBack=handleBack;
  function controls() {
    $('plus').onclick=()=>{quiet();travel({range:Math.max(nearLimit,pose.range*.68)},305)};
    $('minus').onclick=()=>{quiet();travel({range:Math.min(farLimit,pose.range/.68)},305)};
    wireCompassCard();
    $('tilt').onclick=()=>{quiet();travel({pitch:pose.pitch>55?29:76},480)};
    $('riverShow').onclick=()=>{quiet();setRiverHighlight(true);closeCard()};
    $('riverLayer').onclick=()=>setRiverHighlight(false);
    $('riverVisit').onclick=()=>readPlace(places.find(p=>p.id==='middle'),true);
    $('compareElevation').onclick=()=>{
      if(!cancelElevationStep() && selection?.id==='sample') restoreElevation({first:selection,second:null});
    };
    $('previewClose').onclick=dismissBasinPreview;
    $('previewNear').onclick=()=>{if(basinPreview) readPlace(basinPreview,true)};
    $('returnView').onclick=returnToPrevious;
    $('national').onclick=fullView;$('dismiss').onclick=closeCard;
    $('southImage').src=assets.southInset;
    $('south').onclick=()=>readPlace(places.find(p=>p.id==='southsea'),true);
    wireFinder();wireStudies();
    $('help').onclick=()=>{$('guide').showModal();quiet()};
    for(const dialog of document.querySelectorAll('dialog')) {
      dialog.querySelector('.dialog-close').onclick=()=>dialog.close();
      dialog.addEventListener('click',event=>{
        if(event.target!==dialog) return;const b=dialog.getBoundingClientRect();
        if(event.clientX<b.left||event.clientX>b.right||event.clientY<b.top||event.clientY>b.bottom) dialog.close();
      });
    }
    document.addEventListener('keydown',e=>{
      if(document.querySelector('dialog[open]')) return;
      if(study && e.key==='Escape') {e.preventDefault();exitStudy();return}
      if(staticStudies.has(study) || e.target.tagName==='INPUT') return;
      const dx=w*.12,dy=h*.12;
      const actions={ArrowLeft:()=>pan(w/2,h/2,w/2+dx,h/2),ArrowRight:()=>pan(w/2,h/2,w/2-dx,h/2),
        ArrowUp:()=>pan(w/2,h/2,w/2,h/2+dy),ArrowDown:()=>pan(w/2,h/2,w/2,h/2-dy),
        '+':()=>$('plus').click(),'=':()=>$('plus').click(),'-':()=>$('minus').click(),
        '[':()=>travel({heading:pose.heading-20},260),']':()=>travel({heading:pose.heading+20},260),Home:fullView,Escape:handleBack};
      if(actions[e.key]) {
        e.preventDefault();
        if(e.key.startsWith('Arrow')) flight=null;
        quiet();actions[e.key]();
      }
    });
    for(const id of shortcutIds) {
      const place=places.find(place=>place.id===id);
      const button=document.createElement('button');
      button.type='button';button.className='stop';button.dataset.id=id;
      const photo=document.createElement('img');
      photo.className='stop-photo';photo.src=assets.shortcutPreviews[id];photo.alt='';photo.draggable=false;
      const label=document.createElement('span');
      label.textContent=place.name;
      button.append(photo,label);
      button.onclick=()=>readPlace(place,true);
      $('shortcuts').append(button);
    }
    updateShortcuts();
    $('retry').onclick=()=>location.reload();
  }
  function resize() {
    w=root.clientWidth;h=root.clientHeight;
    farLimit=Math.max(77,nationalView().range*1.23);
    currentRatio=Math.min(window.devicePixelRatio||1,1.65,Math.sqrt(2200000/(w*h)));
    for(const mat of materials) mat.uniforms.pixelRatio.value=currentRatio;
    renderer.setPixelRatio(currentRatio);renderer.setSize(w,h,false);
    if(study==='profile') camera.setViewOffset(w,h,0,Math.min(120,h*.15),w,h);
    else if(study==='relief') camera.setViewOffset(w,h,0,Math.min(65,h*.085),w,h);
    else {
      camera.aspect=w/h;
      camera.clearViewOffset();
    }
    request();
  }
  async function start() {
    renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'});
    renderer.setClearColor(0xe8ede2,1);scene=new THREE.Scene();
    camera=new THREE.PerspectiveCamera(46,1,.035,450);
    const [high,fine,china,detailColor,mainStem,yellowStem,reliefBandsImage]=await Promise.all(
      ['chinaHeight','detailHeight','chinaColor','detailColor','riverDistance','yellowRiverMask','reliefMask'].map(k=>imageFor(assets[k])));
    chinaGrid=gridFrom(high,[60,0,150,60]);
    detailGrid=gridFrom(fine,[80,25,115,39]);
    const chinaMaterial=material(china,detailColor,mainStem,yellowStem);
    const reliefTexture=mapTexture(reliefBandsImage);
    reliefTexture.anisotropy=1;
    chinaMaterial.uniforms.reliefMask.value=reliefTexture;
    for(let bottom=0;bottom<60;bottom+=15) for(let left=60;left<150;left+=15) {
      const span=left>=75 && left<120 && bottom>=15 && bottom<45 ? 7.5 : 15;
      const base=span===7.5?48:64;
      for(let y=bottom;y<bottom+15;y+=span) for(let x=left;x<left+15;x+=span) {
        const geo=terrainMesh(x,y,x+span,y+span,base,base);
        const mesh=new THREE.Mesh(geo,chinaMaterial);scene.add(mesh);
        chunks.push({bottom:y,left:x,span,base,mesh,geometry:{[base]:geo},res:base});
      }
    }
    initializeBasinObservations();
    for(const p of places) pins.push(mapPin(p));
    controls();wireGestures();ready=true;resize();Object.assign(pose,nationalView());draw(performance.now());
    $('loading').hidden=true;root.dataset.state='ready';
    const destination=entry.get('place');
    if(destination) {
      const place=places.find(p=>p.id===destination);
      if(place) readPlace(place,true);
      else if(Object.hasOwn(studies,destination)) studies[destination].open();
    }
    new ResizeObserver(resize).observe(root);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden) request()});
    canvas.addEventListener('webglcontextlost',e=>{
      e.preventDefault();ready=false;root.dataset.state='lost';$('error').hidden=false;
    });
    canvas.addEventListener('webglcontextrestored',()=>location.reload());
    setTimeout(quiet,13000);
  }
  /*SHELF_SCRIPT*/
  /*STUDY_SCRIPTS*/
  start().catch(e=>{
    console.error(e);$('loading').hidden=true;$('error').hidden=false;$('retry').onclick=()=>location.reload();root.dataset.state='error';
  });
})();
