import * as T from 'three';

export function twilight(scene, renderer) {
  const horizon = new T.Color(0x5a6489);
  scene.fog = new T.FogExp2(horizon, .0041);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  scene.add(new T.HemisphereLight(0xb9c7ff, 0x978678, .93));
  const sun = new T.DirectionalLight(0xf6c8a4, .76);
  sun.position.set(-14, 96, -91);
  sun.target.position.set(80, 0, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {left:-142,right:142,top:97,bottom:-97,near:1,far:350});
  sun.shadow.normalBias = .22;
  sun.shadow.bias = -.0002;
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun, sun.target);

  const sky = new T.Mesh(new T.SphereGeometry(1, 32, 16), new T.ShaderMaterial({
    side:T.BackSide, depthWrite:false, fog:false,
    uniforms:{
      horizon:{value:horizon},
      zenith:{value:new T.Color(0x202f61)},
      cloudColor:{value:new T.Color(0x74789c)},
      time:{value:0}
    },
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec3 ray;
      uniform vec3 horizon, zenith, cloudColor;
      uniform float time;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
          mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
      }
      void main(){
        vec3 d=normalize(ray);
        float height=max(d.y,0.);
        vec3 color=mix(horizon,zenith,pow(height,.52));
        vec2 p=d.xz/(height+.14)*vec2(1.3,2.3)+vec2(12.4+time,6.6);
        float billow=noise(p)*.58+noise(p*2.03)*.25+noise(p*4.13)*.12+noise(p*8.15)*.05;
        float clouds=smoothstep(.52,.71,billow)*smoothstep(.025,.24,height);
        vec3 cloud=mix(horizon*.80,cloudColor,smoothstep(.53,.81,billow));
        color=mix(color,cloud,clouds*.34);
        // Sample direction space so stars stay fixed when the camera turns.
        vec2 stars=d.xz/(1.+height)*380.;
        vec2 cell=floor(stars);
        vec2 offset=vec2(hash(cell),hash(cell+19.7))*.72+.14;
        float radius=length(fract(stars)-offset);
        float star=(1.-smoothstep(.04,.19,radius))*step(.992,hash(cell+61.1));
        color+=vec3(.60,.70,.92)*star*smoothstep(.04,.24,height)*(1.-clouds);
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  sky.scale.setScalar(380);
  sky.frustumCulled=false;
  sky.renderOrder=-1;
  scene.add(sky);
  return sky;
}
