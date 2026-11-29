
  const profileTransect = {latitude:32, west:90, east:120, step:.125};
  const profileChart = {width:960, top:5, bottom:95, ceiling:6000};
  const profileSamples = [];

  function buildProfilePlot() {
    if(profileSamples.length) return;
    const {latitude,west,east,step}=profileTransect;
    const sampleCount=Math.round((east-west)/step);
    for(let i=0;i<=sampleCount;i++) profileSamples.push(ground(west+i*step,latitude).z);
    const chart=profileChart;
    const segments=profileSamples.map((meters,index)=>{
      const x=chart.width*index/sampleCount;
      const y=profileChartY(meters);
      return x.toFixed(2)+','+y.toFixed(2);
    });
    const trace='M'+segments.join(' L');
    $('profileLine').setAttribute('d',trace);
    $('profileArea').setAttribute('d',trace+' L'+chart.width+','+chart.bottom+' L0,'+chart.bottom+' Z');
    const range=$('profileRange');
    range.max=sampleCount;
    range.addEventListener('input',updateProfileReading);
    range.addEventListener('keydown',event=>{
      if(event.key!=='Escape') return;
      event.preventDefault();event.stopPropagation();closeProfile();
    });
  }
  function profileChartY(meters) {
    const chart=profileChart;
    return chart.bottom-(chart.bottom-chart.top)*meters/chart.ceiling;
  }
  function updateProfileReading() {
    const range=$('profileRange'),i=range.valueAsNumber;
    const {west,step,latitude}=profileTransect;
    const longitude=west+i*step,meters=profileSamples[i];
    const x=profileChart.width*i/(profileSamples.length-1);
    const needle=$('profileNeedle'),dot=$('profileDot');
    needle.setAttribute('x1',x);needle.setAttribute('x2',x);
    dot.setAttribute('cx',x);dot.setAttribute('cy',profileChartY(meters));
    const coordinates='东经 '+longitude+'°';
    const altitude='约 '+(Math.round(meters/10)*10).toLocaleString('zh-CN')+' 米';
    $('profileLon').textContent=coordinates;
    $('profileElevation').textContent=altitude;
    range.setAttribute('aria-valuetext',coordinates+'，海拔'+altitude);
    for(const mat of materials) mat.uniforms.profileCursor.value.set(longitude,latitude);
    request();
  }
  function openProfile() {
    if(!startStudy('profile')) return false;
    buildProfilePlot();
    $('profileStudy').hidden=false;
    updateProfileReading();
    return true;
  }
  function closeProfile() {
    if($('profileStudy').hidden) return false;
    $('profileStudy').hidden=true;
    for(const mat of materials) mat.uniforms.profileCursor.value.set(0,0);
    return finishStudy('profile');
  }
