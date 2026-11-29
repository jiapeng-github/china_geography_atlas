  const compassSize = {width:1280, height:720};
  const compassDirection = ['上方','左上','左边','左下','下方','右下','右边','右上'];
  const compassSamples = [
    [.09,.17],[.5,.17],[.91,.17],[.91,.5],[.91,.88],[.5,.88],[.09,.88],[.09,.5]
  ];
  const compassPoint = new V();
  const compassCorner = new V();
  let compassReference, compassOrigin, compassOriginFlight, compassShownHeading;

  // Matches the centered north-up camera used to render the bundled locator image.
  function buildCompassReference() {
    const reference=new THREE.PerspectiveCamera(camera.fov,compassSize.width/compassSize.height,camera.near,camera.far);
    const center=surface(national.lon,national.lat,new V());
    const pitch=national.pitch*rad;
    reference.position.copy(center);
    reference.position.y+=national.range*Math.sin(pitch);
    reference.position.z+=national.range*Math.cos(pitch);
    const under=geographic(reference.position.x,reference.position.z);
    reference.position.y=Math.max(reference.position.y,ground(under.lon,under.lat).relief+.28);
    reference.lookAt(center);
    reference.updateMatrixWorld();
    return reference;
  }

  function compassMapPoint(lon,lat) {
    const point=surface(lon,lat,compassPoint).project(compassReference);
    return [(point.x+1)*compassSize.width/2,(1-point.y)*compassSize.height/2];
  }

  function updateCompassMap() {
    const [x,y]=compassMapPoint(pose.lon,pose.lat);
    const {width,height}=compassSize;
    const locator=$('compassLocator'), footprint=$('compassFootprint'), insetSpot=$('compassInsetSpot');
    const onMap=Number.isFinite(x+y) && x>18 && x<width-18 && y>18 && y<height-18;
    // The offline inset is cropped from the equirectangular texture in pack.py.
    const onInset=pose.lon>=105 && pose.lon<=124 && pose.lat>=2 && pose.lat<=24;
    locator.style.display=onMap?'':'none';
    footprint.style.display=onMap && pose.range<38?'':'none';
    if(onMap){
      locator.setAttribute('cx',x.toFixed(1));
      locator.setAttribute('cy',y.toFixed(1));
      if(pose.range<38){
        const corners=compassSamples.map(([u,v])=>{
          const point=onFocusPlane(w*u,h*v,compassCorner);
          if(!point) return null;
          // Very shallow views can intersect the plane beyond the scene.
          if(point.distanceTo(focus)>pose.range*2.8) point.sub(focus).setLength(pose.range*2.8).add(focus);
          const {lon,lat}=geographic(point.x,point.z);
          const [px,py]=compassMapPoint(limit(lon,60,150),limit(lat,0,60));
          return limit(px,1,width-1).toFixed(1)+','+limit(py,1,height-1).toFixed(1);
        }).filter(Boolean);
        footprint.setAttribute('points',corners.length>=3?corners.join(' '):'');
      }
    }
    insetSpot.hidden=onMap || !onInset;
    if(!insetSpot.hidden){
      const container=insetSpot.parentElement, image=$('compassInsetImage');
      const px=image.offsetLeft+image.clientWidth*(pose.lon-105)/19;
      const py=image.offsetTop+image.clientHeight*(24-pose.lat)/22;
      container.style.setProperty('--inset-x',px+'px');
      container.style.setProperty('--inset-y',py+'px');
    }
    return onMap?'main':onInset?'inset':'offMap';
  }

  function closeCompassCard(restoreFocus=true) {
    if($('compassCard').hidden) return false;
    $('compassCard').hidden=true;
    $('north').setAttribute('aria-expanded','false');
    if(restoreFocus) $('north').focus({preventScroll:true});
    request();
    return true;
  }

  function clearCompassOrigin() {
    compassOrigin=null;
    compassOriginFlight=null;
    $('compassOrigin').hidden=true;
  }

  function updateCompassOrigin() {
    if(!compassOrigin) return;
    if(flight && flight===compassOriginFlight) return;
    if(flight || !sameView(pose,nationalView())) {clearCompassOrigin();return}
    const marker=$('compassOrigin');
    const point=compassPoint.copy(compassOrigin).project(camera);
    const x=(point.x+1)*w/2,y=(1-point.y)*h/2;
    if(point.z<=-1 || point.z>=1 || x<45 || x>w-45 || y<30 || y>h-42) {
      marker.hidden=true;
      return;
    }
    marker.style.transform='translate('+x.toFixed(1)+'px,'+y.toFixed(1)+'px) translateX(-50%)';
    marker.hidden=false;
  }

  function updateCompassCard() {
    const trigger=$('north'), angle=((Math.round(pose.heading)%360)+360)%360;
    trigger.title='当前朝向 '+angle+'°，'+(study?'点按恢复正北':'点按查看方向和位置');
    trigger.setAttribute('aria-label',study?'恢复正北方向':'查看方向和位置');
    updateCompassOrigin();
    const card=$('compassCard');
    if(card.hidden) return;
    const location=updateCompassMap();
    const side=Math.round(angle/45)%8;
    const direction=side===0?(angle===0?'北方朝上。':'北方大致朝上。'):'北方在'+compassDirection[side]+'。';
    const status=direction+(location==='main'?'橙点是眼前的位置。':location==='inset'?'请看南海诸岛小图。':'眼前的位置在小图范围外。');
    if(status!==compassShownHeading) {
      $('compassCardNote').textContent=status;
      compassShownHeading=status;
    }
    const top=trigger.getBoundingClientRect().top-root.getBoundingClientRect().top;
    card.style.top=limit(top,8,Math.max(8,h-card.offsetHeight-8))+'px';
  }

  function wireCompassCard() {
    const trigger=$('north'), card=$('compassCard'), origin=$('compassOrigin');
    trigger.setAttribute('aria-controls',card.id);
    trigger.setAttribute('aria-expanded','false');
    $('compassMapImage').src=assets.compassNational;
    $('compassInsetImage').src=assets.southInset;
    trigger.onclick=event=>{
      quiet();
      if(study) {travel({heading:0},380);return}
      if(closeCompassCard()) return;
      if(!compassReference) compassReference=buildCompassReference();
      card.hidden=false;
      trigger.setAttribute('aria-expanded','true');
      updateCompassCard();
      request();
      if(event.detail===0) $('compassAlign').focus({preventScroll:true});
    };
    $('compassDismiss').onclick=()=>closeCompassCard();
    $('compassAlign').onclick=()=>{
      if(Math.abs(pose.heading)>.1) travel({heading:0},380);
    };
    $('compassNational').onclick=()=>{
      const target=nationalView();
      const previous=snapshot();
      closeCompassCard();
      clearCompassOrigin();
      if(sameView(pose,target)) return;
      compassOrigin=surface(previous.pose.lon,previous.pose.lat,new V());
      jumpTo(target,null,previous);
      compassOriginFlight=flight;
    };
    origin.onclick=()=>{
      clearCompassOrigin();
      returnToPrevious();
    };
    const dismissOutside=event=>{
      if(!trigger.contains(event.target) && !card.contains(event.target)){
        closeCompassCard(false);
        if(compassOrigin && !origin.contains(event.target)) clearCompassOrigin();
      }
    };
    document.addEventListener('pointerdown',dismissOutside,true);
    document.addEventListener('wheel',dismissOutside,{passive:true,capture:true});
    document.addEventListener('click',event=>{if(event.detail===0) dismissOutside(event)},true);
  }
