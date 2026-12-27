import * as T from "three";
import { CSM } from "three/examples/jsm/csm/CSM.js";
import { vec, mesh, pi, radial, paint } from "./world";

// A single draw call anchors feet and the ball between shadow map updates.
export function contacts(scene: T.Scene, players: T.Group[], ball: T.Mesh) {
  const map = paint(96, 96, (c) => {
    const g = c.createRadialGradient(48, 48, 0, 48, 48, 48);
    g.addColorStop(0, "#160f08bd");
    g.addColorStop(0.34, "#160f0868");
    g.addColorStop(0.7, "#160f081a");
    g.addColorStop(1, "#160f0800");
    c.fillStyle = g;
    c.fillRect(0, 0, 96, 96);
  });
  const instances = new T.InstancedMesh(
    new T.PlaneGeometry(),
    new T.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
    players.length + 1,
  );
  instances.instanceMatrix.setUsage(T.DynamicDrawUsage);
  instances.frustumCulled = false;
  scene.add(instances);
  const obj = new T.Object3D();
  obj.rotation.x = -pi / 2;
  return () => {
    instances.count = 0;
    for (const group of players) {
      if (!group.visible) continue;
      const dive = Math.abs(Math.sin(group.rotation.x));
      obj.position.set(group.position.x, 0.026, group.position.z);
      obj.rotation.z = group.rotation.y;
      obj.scale.set(1.58, 1.05 + 1.1 * dive, 1);
      obj.updateMatrix();
      instances.setMatrixAt(instances.count++, obj.matrix);
    }
    if (ball.visible) {
      const r = ball.scale.x * (3.3 + Math.min(2, ball.position.y * 0.45));
      obj.position.set(ball.position.x, 0.028, ball.position.z);
      obj.scale.set(r, r, 1);
      obj.updateMatrix();
      instances.setMatrixAt(instances.count++, obj.matrix);
    }
    instances.instanceMatrix.needsUpdate = true;
  };
}
export const pylons = [-0.42, 0.42, pi - 0.42, pi + 0.42];
export function sunlight(
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  materials: Set<T.Material>,
) {
  const csm = new CSM({
    camera,
    parent: scene,
    cascades: 3,
    maxFar: 158,
    lightMargin: 95,
    lightFar: 460,
    shadowMapSize: 768,
    mode: "practical",
    lightDirection: vec(0.315, -0.218, 1).normalize(),
    lightIntensity: 4.6,
    shadowBias: -0.00008,
  });
  for (const sun of csm.lights) {
    sun.color.set("#ffbb78");
    sun.shadow.normalBias = 0.014;
  }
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
      fill.intensity = dark ? 1.05 : 1.48;
      lamps.forEach((l) => (l.intensity = dark ? 7200 : 0));
      csm.lightDirection
        .copy(dark ? vec(0.42, -0.54, -1) : vec(0.315, -0.218, 1))
        .normalize();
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
