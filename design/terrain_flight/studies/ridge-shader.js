  const ridgeBandShader = [
    'if(ridgeBandVisible){',
    '  vec2 ridgeUv=(lonLat-vec2(106.96,33.36))/vec2(3.50,1.57);',
    '  if(all(greaterThanEqual(ridgeUv,vec2(0.))) && all(lessThanEqual(ridgeUv,vec2(1.)))){',
    '    float highland=texture2D(ridgeBand,ridgeUv).r;',
    '    vec3 warmth=min(vec3(1.),rgb*vec3(1.19,1.02,.62)+vec3(.21,.065,.008));',
    '    rgb=mix(rgb,warmth,highland*.87);',
    '  }',
    '}',
  ];
