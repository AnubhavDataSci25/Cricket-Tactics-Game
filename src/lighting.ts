import * as T from "three";
import { pylons } from "./lightmaps";
import { CSM } from "three/examples/jsm/csm/CSM.js";
import { vec, mesh, radial } from "./world";
import { keyRay, depthSpan, shadowSizes } from "./shadows";

// Soft PCF with one centre blocker estimate. Penumbra is computed in
// shadow texels from receiver separation, light angle and cascade width.
// Keep the replacement local to this ground's materials (DRS has its own sun).
const softPCF = T.ShaderChunk.shadowmap_pars_fragment
  .replace(
    "shadowCoord.z += shadowBias;",
    "if(shadowIntensity<=0.) return 1.; shadowCoord.z += shadowBias;",
  )
  .replace(
    /#elif defined\( SHADOWMAP_TYPE_PCF_SOFT \)[\s\S]*?#elif defined\( SHADOWMAP_TYPE_VSM \)/,
    `
 #elif defined( SHADOWMAP_TYPE_PCF_SOFT )
   vec2 size=shadowMapSize;
   vec2 grid=shadowCoord.xy*size-.5;
   vec2 nearest=floor(grid+.5);
   vec2 shift=grid-nearest;
   vec2 center=(nearest+.5)/size;
   float blocker=unpackRGBAToDepth(texture2D(shadowMap,center));
   float spread=clamp((shadowCoord.z-blocker)*shadowRadius,0.,1.);
   float radius=1.17+spread*.41;
   float sum=0.;
   float visibility=0.;
   for(int sy=-1;sy<=1;sy++)for(int sx=-1;sx<=1;sx++){
     vec2 d=vec2(float(sx),float(sy));
     vec2 r=abs(d-shift);
     vec2 weights=1.-smoothstep(vec2(.07),vec2(radius),r);
     float w=weights.x*weights.y;
     visibility+=w*texture2DCompare(shadowMap,center+d/size,shadowCoord.z);
     sum+=w;
   }
   shadow=visibility/max(.001,sum);
 #elif defined( SHADOWMAP_TYPE_VSM )`,
  );

export function tuneShadows(csm: CSM, night: boolean, projected: boolean) {
  const ray = csm.lightDirection;
  const x = vec(-ray.z, 0, ray.x).normalize(),
    y = vec().crossVectors(x, ray);
  for (let i = 0; i < csm.lights.length; i++) {
    const sun = csm.lights[i],
      s = sun.shadow;
    s.intensity = projected ? 0 : night ? 0.71 : 0.88;
    if (projected) {
      // With no depth pass the CSM helper does not position the lights.
      // Preserve the same sun angle and the night preset in this path.
      sun.position.copy(ray).negate();
      sun.target.position.setScalar(0);
      continue;
    }
    const texel = (2 * s.camera.right) / s.mapSize.x;
    // Correct the helper's shared snap grid for lower-resolution cascades.
    for (const axis of [x, y]) {
      const d = axis.dot(sun.position);
      const offset = Math.round(d / texel) * texel - d;
      sun.position.addScaledVector(axis, offset);
      sun.target.position.addScaledVector(axis, offset);
    }
    s.bias = -Math.min(0.022, 0.002 + texel * 0.19) / depthSpan;
    s.normalBias = Math.min(0.037, 0.002 + texel * 0.4);
    s.radius = ((night ? 0.017 : 0.009) * depthSpan) / texel;
  }
}

export function sunlight(
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  materials: Set<T.Material>,
  lowPower = false,
) {
  const csm = new CSM({
    camera,
    parent: scene,
    cascades: lowPower ? 1 : 3,
    maxFar: 128,
    lightMargin: 58,
    lightFar: depthSpan,
    shadowMapSize: shadowSizes[0],
    mode: "custom",
    customSplitsCallback: (count, _near, far, breaks) => {
      if (count > 1) breaks.push(16 / far, 44 / far);
      breaks.push(1);
    },
    lightDirection: keyRay(false),
    lightIntensity: 4.6,
    shadowBias: -0.00008,
  });
  for (const [i, sun] of csm.lights.entries()) {
    sun.castShadow = !lowPower;
    sun.shadow.mapSize.setScalar(shadowSizes[i]);
    sun.color.set("#ffbb78");
    sun.shadow.normalBias = 0.014;
  }
  if (lowPower) return csm;
  for (const m of materials) {
    if (!(
      m instanceof T.MeshStandardMaterial || m instanceof T.MeshLambertMaterial
    ))
      continue;
    const custom = m.onBeforeCompile,
      key = custom.toString();
    csm.setupMaterial(m);
    const cascades = m.onBeforeCompile;
    m.onBeforeCompile = function (shader, r) {
      cascades.call(this, shader, r);
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <shadowmap_pars_fragment>",
        softPCF,
      );
      custom.call(this, shader, r);
    };
    m.customProgramCacheKey = () => key;
  }
  return csm;
}

function atmosphere(scene: T.Scene, night: { value: number }) {
  const sky = new T.ShaderMaterial({
    uniforms: { night },
    side: T.BackSide,
    depthWrite: false,
    vertexShader: `varying vec3 ray;
 void main(){ray=position-cameraPosition;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float night; varying vec3 ray;
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.543);}
 float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
 }
 void main(){
 vec3 d=normalize(ray);
 float h=max(0.,d.y);
 vec3 col=mix(vec3(1.,.395,.115),vec3(.16,.28,.61),smoothstep(.1,.35,h));
 vec2 uv=d.xz/max(.035,h)*.46;
 float clouds=noise(uv)*.52+noise(uv*2.2)*.26+noise(uv*5.7)*.15+noise(uv*14.)*.07;
 col=mix(col,vec3(1.,.565,.31),smoothstep(.43,.7,clouds)*smoothstep(.0,.16,h)*.92);
 float sun=max(0.,dot(d,normalize(vec3(-.315,.218,-1.))));
 col+=vec3(1.,.42,.08)*(.7*pow(sun,16.)+.92*pow(sun,96.)+2.*pow(sun,920.));
 col+=vec3(2.,1.7,1.25)*smoothstep(.99968,.99975,sun);
 vec3 dusk=mix(vec3(.17,.094,.19),vec3(.006,.014,.061),smoothstep(.0,.32,h));
 dusk+=vec3(.072,.072,.12)*smoothstep(.45,.75,clouds);
 float stars=step(.9987,hash(floor(d.xy*880.)))*smoothstep(.16,.48,h);
 col=mix(col,dusk+stars*.5,night);
 // The lower hemisphere contributes reflected green light from the oval.
 col=mix(mix(vec3(.089,.16,.041),vec3(.018,.05,.028),night),col,smoothstep(-.2,.0,d.y));
#ifdef HDR_PROBE
 // Account for the dark band of seating between the grass and sky.
 float rim=.15+.021*cos(4.*atan(d.x,d.z));
 float stands=smoothstep(-.05,.01,d.y)*(1.-smoothstep(rim-.01,rim+.01,d.y));
 col=mix(col,mix(vec3(.24,.19,.16),vec3(.07,.086,.134),night),stands*.86);
 // Keep radiance above white until PMREM filters it for each roughness level.
 col+=vec3(39.,23.,8.)*smoothstep(.9988,.9999,sun)*(1.-night);
 vec3 lamp=normalize(vec3(.408,.264,.913));
 float align=dot(vec3(abs(d.x),d.y,abs(d.z)),lamp);
 col+=vec3(31.,36.,44.)*smoothstep(.998,.9998,align)*night;
#endif
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  });
  return mesh(scene, new T.SphereGeometry(310, 40, 20), sky);
}

export function lighting(scene: T.Scene, renderer: T.WebGLRenderer) {
  const night = { value: 0 },
    sky = atmosphere(scene, night);
  const fill = new T.HemisphereLight("#dceaff", "#a4bb83", 1.95);
  scene.add(fill);
  const lamps = pylons.map((a) => {
    const light = new T.SpotLight("#f4faff", 0, 176, 0.86, 0.65, 2);
    light.position.copy(radial(a, 91, 24));
    scene.add(light);
    return light;
  });
  const capture = new T.Scene();
  const probeSky = sky.clone();
  probeSky.material = sky.material.clone();
  probeSky.material.defines = { HDR_PROBE: 1 };
  probeSky.material.uniforms.night = night;
  probeSky.material.toneMapped = false;
  capture.add(probeSky);
  const pmrem = new T.PMREMGenerator(renderer);
  const env: T.WebGLRenderTarget[] = [];
  let preset = -1;
  return {
    set(dark: boolean, csm: CSM) {
      const key = +dark;
      if (key === preset) return;
      preset = night.value = key;
      if (!env[key])
        env[key] = pmrem.fromScene(capture, 0.015, 0.1, 420, { size: 128 });
      scene.environment = env[key].texture;
      scene.environmentIntensity = dark ? 0.78 : 0.54;
      scene.fog = new T.FogExp2(
        dark ? "#60496f" : "#ffc798",
        dark ? 0.006 : 0.004,
      );
      fill.color.set(dark ? "#8da1fb" : "#d6eaff");
      fill.groundColor.set(dark ? "#869096" : "#bfd19f");
      fill.intensity = dark ? 0.94 : 1.29;
      lamps.forEach((l) => (l.intensity = dark ? 7200 : 0));
      csm.lightDirection.copy(keyRay(dark));
      csm.lights.forEach((l) => {
        l.intensity = dark ? 1.65 : 5.15;
        l.color.set(dark ? "#cbddff" : "#ffc388");
      });
    },
    dispose() {
      scene.environment = null;
      env.forEach((target) => target.dispose());
      pmrem.dispose();
      probeSky.material.dispose();
      capture.clear();
      lamps.forEach((l) => l.dispose());
    },
  };
}
