function surfaceFinish(material, key, finish) {
  material.customProgramCacheKey = () => key;
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 masonryPoint; varying vec3 masonryNormal;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `
      vec4 masonryPosition=vec4(transformed,1.);
      vec3 masonryDirection=normal;
      #ifdef USE_INSTANCING
        masonryPosition=instanceMatrix*masonryPosition;
        masonryDirection=mat3(instanceMatrix)*masonryDirection;
      #endif
      masonryPoint=(modelMatrix*masonryPosition).xyz;
      masonryNormal=normalize(mat3(modelMatrix)*masonryDirection);
      #include <project_vertex>
    `);
    shader.fragmentShader = `
      varying vec3 masonryPoint;
      varying vec3 masonryNormal;
      float materialGrain(vec3 p) {
        return sin(dot(p,vec3(.83,1.91,1.27))) * sin(dot(p,vec3(1.43,-.63,.72)));
      }
    ` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float surfaceRelief = 0.;
      ${finish}
    `).replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      vec3 sx = dFdx(-vViewPosition);
      vec3 sy = dFdy(-vViewPosition);
      vec3 rx = cross(sy,normal);
      vec3 ry = cross(normal,sx);
      float determinant = dot(sx,rx) * faceDirection;
      vec3 gradient = sign(determinant) * (dFdx(surfaceRelief)*rx + dFdy(surfaceRelief)*ry);
      normal = normalize(max(abs(determinant),1e-8)*normal-gradient);
    `);
  };
}

// World-space masonry keeps the pattern the same size on the arch and wings.
export function addMasonry(material, fine = false) {
  surfaceFinish(material, fine ? 'fine-masonry' : 'masonry', `
      vec2 wall=vec2(abs(masonryNormal.x)>abs(masonryNormal.z)?masonryPoint.z:masonryPoint.x,masonryPoint.y);
      vec2 grid=wall/vec2(${fine ? ".24,.079" : ".43,.17"});
      grid.x+=mod(floor(grid.y),2.)*.5;
      vec2 cell=fract(grid);
      float variation=fract(sin(dot(floor(grid),vec2(12.9898,78.233)))*43758.5453);
      vec2 edge=min(cell,1.-cell);
      vec2 width=max(fwidth(grid),vec2(.001));
      float joint=(1.-smoothstep(.032-width.y,.032+width.y,edge.y))+
                  (1.-smoothstep(.014-width.x,.014+width.x,edge.x));
      float visible=(1.-smoothstep(.07,${fine ? ".58" : ".28"},max(width.x,width.y)))*(1.-abs(masonryNormal.y));
      vec3 blocks=diffuseColor.rgb*mix(.84,1.13,variation);
      vec3 mortar = ${fine ? "vec3(.42,.36,.28)" : "vec3(.57,.45,.34)"};
      float grain=materialGrain(masonryPoint*42.)*(1.-smoothstep(.045,.26,max(width.x,width.y)));
      float seam=clamp(joint,0.,1.);
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(blocks*(1.+.055*grain),mortar,seam*${fine ? ".76" : ".65"}),visible);
      surfaceRelief=visible*(-.0018*seam+.00065*grain*(1.-seam));
  `);
}

export function addLimestone(material) {
  surfaceFinish(material, 'limestone', `
    vec3 p = masonryPoint;
    float detail = 1.-smoothstep(.025,.16,length(fwidth(p)));
    float roughGrain = materialGrain(p*38.)*detail;
    float mottling = materialGrain(p*4.)*.045+roughGrain*.044;
    diffuseColor.rgb *= 1.+mottling;
    surfaceRelief = roughGrain*.0007;
  `);
}

export function addClayTile(material) {
  surfaceFinish(material, 'clay-tile', `
    vec3 plane = normalize(cross(dFdx(masonryPoint),dFdy(masonryPoint)));
    vec2 slope = plane.xz * sign(plane.y);
    float pitch = length(slope);
    slope = pitch > .12 ? slope/pitch : vec2(1.,0.);
    vec2 p = vec2(dot(masonryPoint.xz,vec2(-slope.y,slope.x)),dot(masonryPoint.xz,slope));
    vec2 grid = p/vec2(.25,.34);
    vec2 w = max(fwidth(grid),vec2(.001));
    float detail = (1.-smoothstep(.12,.54,max(w.x,w.y)))*smoothstep(.68,.89,abs(plane.y));
    vec2 cell = fract(grid);
    float roll = .5-.5*cos(cell.x*6.283185);
    float lap = smoothstep(.03-w.y,.10+w.y,cell.y);
    float tile = fract(sin(dot(floor(grid),vec2(12.9898,78.233)))*43758.5453);
    diffuseColor.rgb *= 1.+detail*(roll*.18+(tile-.5)*.16+.10*lap-.19);
    surfaceRelief = detail*(roll*.012+lap*.0025);
  `);
}
