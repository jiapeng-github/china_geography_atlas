
  // Geographic coordinates are interpolated on the terrain triangles. Derivatives
  // keep the line and cursor readable without making them float above the relief.
  const profileShader = [
    'if(profileCursor.x>0.){',
    '  vec2 screenLon=vec2(dFdx(lonLat.x),dFdy(lonLat.x))*pixelRatio;',
    '  vec2 screenLat=vec2(dFdx(lonLat.y),dFdy(lonLat.y))*pixelRatio;',
    '  if(lonLat.x>=90. && lonLat.x<=120.){',
    '    float lineDistance=abs(lonLat.y-profileCursor.y)/max(length(screenLat),.000001);',
    '    float lineRim=1.-smoothstep(2.,3.3,lineDistance);',
    '    float lineCore=1.-smoothstep(.60,1.7,lineDistance);',
    '    rgb=mix(rgb,vec3(.99,.96,.85),lineRim*.96);',
    '    rgb=mix(rgb,vec3(.58,.26,.12),lineCore);',
    '  }',
    '  float determinant=screenLon.x*screenLat.y-screenLon.y*screenLat.x;',
    '  if(abs(determinant)>.00000001){',
    '    vec2 delta=lonLat-profileCursor;',
    '    vec2 offset=vec2(screenLat.y*delta.x-screenLon.y*delta.y,screenLon.x*delta.y-screenLat.x*delta.x)/determinant;',
    '    float distance=length(offset);',
    '    float cursorRim=1.-smoothstep(7.6,9.0,distance);',
    '    float cursorCore=1.-smoothstep(4.,5.2,distance);',
    '    rgb=mix(rgb,vec3(.99,.95,.82),cursorRim);',
    '    rgb=mix(rgb,vec3(.60,.25,.11),cursorCore);',
    '  }',
    '}'
  ];
