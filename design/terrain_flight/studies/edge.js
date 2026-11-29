  const edgeCamera = {lon:114.42,lat:38.02,range:3.6};
  const edgeAngles = {
    oblique: {heading:-6,pitch:36,story:'西边是起伏的山地，东边展开成开阔的平原。'},
    overhead: {heading:0,pitch:80,story:'从上面看，山地和平原贴在一起，两个点还在原来的地方。'}
  };
  // These two field positions are used by both camera views and the design review.
  const edgeSites = [
    {id:'ridge',lon:113.86,lat:38.08,story:'西边的山脊一条接一条，山脊之间夹着谷地。'},
    {id:'plain',lon:114.98,lat:38.08,story:'往东越过山脚，地面慢慢变得开阔、平缓。'}
  ];
  const edgeProjection=new V();
  let edgeCameraMode='oblique',edgeSelectedSite=null;

  function showEdgeStudyNote() {
    $('edgeStudyNote').textContent=edgeSelectedSite?.story ?? edgeAngles[edgeCameraMode].story;
  }
  function selectEdgeStudySite(site) {
    edgeSelectedSite=site;
    for(const item of edgeSites) item.button.setAttribute('aria-pressed',String(item===site));
    showEdgeStudyNote();
  }
  function setEdgeStudyCamera(mode) {
    edgeCameraMode=mode;
    const {heading,pitch}=edgeAngles[mode];
    // Reframe the same study area each time, even after the child pans to look nearby.
    const range=edgeCamera.range*Math.max(1,1.22*h/w);
    travel({...edgeCamera,heading,pitch,range},480);
    updateEdgeCameraButtons();
    showEdgeStudyNote();
  }
  function updateEdgeCameraButtons() {
    for(const button of $('edgeStudy').querySelectorAll('[data-edge-camera]')) {
      button.setAttribute('aria-pressed',String(button.dataset.edgeCamera===edgeCameraMode));
    }
  }
  function openEdgeStudy() {
    if(!startStudy('edge')) return;
    $('edgeStudy').hidden=false;
    selectEdgeStudySite(null);
    setEdgeStudyCamera('oblique');
  }
  function closeEdgeStudy() {
    $('edgeStudy').hidden=true;
    finishStudy('edge');
  }

  function edgeSurfacePoint(site) {
    const tile=chunks.find(tile=>site.lon>=tile.left && site.lon<tile.left+tile.span &&
      site.lat>=tile.bottom && site.lat<tile.bottom+tile.span);
    const mesh=tile.mesh.geometry;
    if(site.mesh!==mesh) {
      // Interpolate the displayed triangle. At lower detail levels its position
      // is slightly different from the elevation sampled from the grid.
      const n=tile.res,u=(site.lon-tile.left)/tile.span*n,v=(tile.bottom+tile.span-site.lat)/tile.span*n;
      const i=Math.min(n-1,Math.floor(u)),j=Math.min(n-1,Math.floor(v));
      const dx=u-i,dy=v-j,a=j*(n+1)+i,b=a+n+1;
      const vertices=mesh.getAttribute('position');
      const weights=dx+dy<=1 ? [[a,1-dx-dy],[b,dy],[a+1,dx]] : [[b+1,dx+dy-1],[a+1,1-dy],[b,1-dx]];
      site.point.set(0,0,0);
      for(const [index,weight] of weights) {
        edgeProjection.fromBufferAttribute(vertices,index);
        site.point.addScaledVector(edgeProjection,weight);
      }
      site.point.y+=.005;
      site.mesh=mesh;
    }
    return site.point;
  }
  function updateEdgeStudy() {
    if($('edgeStudy').hidden) return;
    const deck=$('edgeStudy').querySelector('.edge-study-deck');
    const tools=$('stage').querySelector('.maptools');
    const bounds=root.getBoundingClientRect(),header=$('studyHeader').getBoundingClientRect();
    const blockers=[header,tools.getBoundingClientRect(),deck.getBoundingClientRect()];
    const points=edgeSites.map(site=>{
      const point=edgeSurfacePoint(site);
      const screen=edgeProjection.copy(point).project(camera);
      return {site,x:(1+screen.x)*w/2,y:(1-screen.y)*h/2,depth:screen.z};
    });
    // Put labels on the outer side of the two dots while the camera rotates.
    const low=points[0].x<=points[1].x?points[0]:points[1];
    for(const item of points) {
      const {site,x,y,depth}=item;
      const button=site.button;
      if(depth<=-1 || depth>=1 || x<22 || x>w-22 || y<45 || y>h-22 || pose.range>22 ||
         (pose.range<16 && terrainOccludesPoint(site.point))) {
        button.hidden=true;continue;
      }
      button.hidden=false;
      const label=button.firstElementChild;
      const leftFirst=item===low;
      const side=[leftFirst,!leftFirst].find(left=>{
        const lx=(left?x-label.offsetWidth-14:x+14)+bounds.left;
        const ly=y-label.offsetHeight-9+bounds.top;
        const rect={left:Math.min(lx,x+bounds.left-22),right:Math.max(lx+label.offsetWidth,x+bounds.left+22),
          top:ly,bottom:y+bounds.top+22};
        return rect.left>=bounds.left+3 && rect.right<=bounds.right-3 && rect.top>=bounds.top+3 &&
          !blockers.some(b=>b.width!==0 && rect.left<b.right+3 && rect.right>b.left-3 && rect.top<b.bottom+3 && rect.bottom>b.top-3);
      });
      if(side===undefined) {button.hidden=true;continue}
      button.dataset.side=side?'left':'right';
      button.style.transform='translate3d('+(x-22).toFixed(1)+'px,'+(y-22).toFixed(1)+'px,0)';
    }
  }

  for(const site of edgeSites) {
    site.point=new V();
    site.button=$('edgeStudyMarks').querySelector('[data-edge-site="'+site.id+'"]');
    site.button.onclick=()=>selectEdgeStudySite(site);
  }
  for(const button of $('edgeStudy').querySelectorAll('[data-edge-camera]')) {
    button.onclick=()=>setEdgeStudyCamera(button.dataset.edgeCamera);
  }
