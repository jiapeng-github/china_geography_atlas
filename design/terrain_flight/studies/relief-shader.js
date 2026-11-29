  // The mask packs the detail grid above the nationwide grid, with 8-pixel borders.
  // RGB channels encode the three land-only bands so filtering feathers their edges.
  const reliefShader = [
    'if(reliefBand>0){',
    '  vec2 atlasSize=vec2(2467.,2214.);',
    '  vec2 reliefUv=(vec2(8.5)+tex*vec2(1800.,1200.))/atlasSize;',
    '  if(edge>0.){',
    '    reliefUv=(vec2(8.5,1225.5)+xy/vec2(35.,14.)*vec2(2450.,980.))/atlasSize;',
    '  }',
    '  vec3 reliefClass=texture2D(reliefMask,reliefUv).rgb;',
    '  float land=min(dot(reliefClass,vec3(1.)),1.);',
    '  float selected=reliefBand==1 ? reliefClass.r : reliefBand==2 ? reliefClass.g : reliefClass.b;',
    '  vec3 tint=reliefBand==1 ? vec3(.14,.40,.28) : reliefBand==2 ? vec3(.69,.43,.16) : vec3(.55,.25,.13);',
    '  rgb=mix(rgb,vec3(.975,.953,.875),.59*max(0.,land-selected));',
    '  rgb=mix(rgb,tint,.27*selected);',
    '}'
  ];
