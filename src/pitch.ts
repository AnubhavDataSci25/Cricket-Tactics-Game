import * as T from "three";
import { mat, mesh, vec, random, pi, batch, box } from "./world";
import { finish, surfaceMaps } from "./surfaceMaps";
import { bakeBounce } from "./lightmaps";
import { bakeStands } from "./shadows";
import { radius } from "./field";
import dirt from "./assets/brown_mud_dry_diff_1k.jpg";
import relief from "./assets/brown_mud_dry_disp_1k.jpg";
import normal from "./assets/brown_mud_dry_nor_gl_1k.jpg";
import grass from "./assets/Ground037_1K-JPG_Color.jpg";

export function turf(scene: T.Scene, invalidate: () => void) {
  function load(src: string, color = false) {
    const t = new T.TextureLoader().load(src, invalidate);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = 4;
    if (color) t.colorSpace = T.SRGBColorSpace;
    return t;
  }

  const rng = random(338);
  const green = load(grass, true);
  green.repeat.set(42, 42);
  const grassLight = bakeBounce(false),
    clayLight = bakeBounce(true);
  const turfMaps = surfaceMaps("turf"),
    soilMaps = surfaceMaps("clay");
  const stands = [bakeStands(false), bakeStands(true)];
  const mask = { value: stands[0] },
    shade = { value: 0.74 };
  function shadeGround(
    s: T.WebGLProgramParametersWithUniforms,
    strip: boolean,
  ) {
    s.uniforms.standMask = mask;
    s.uniforms.standShade = shade;
    s.fragmentShader =
      "uniform sampler2D standMask;uniform float standShade;\n" +
      s.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
      vec2 fieldUV=${strip ? "(vLightMapUv-.5)*vec2(3.05,24.4)/156.+.5" : "vLightMapUv"};
      float occlusion=standShade*texture2D(standMask,fieldUV).a;
      outgoingLight-=occlusion*(reflectedLight.directDiffuse+.12*reflectedLight.indirectDiffuse);
      #include <opaque_fragment>`,
      );
  }
  const grassMat = mat("#ffffff", {
    map: green,
    roughness: 1,
    normalMap: turfMaps.normalMap,
    roughnessMap: turfMaps.orm,
    aoMap: turfMaps.orm,
    lightMap: grassLight[0],
    lightMapIntensity: 0.54,
    normalScale: new T.Vector2(0.4, 0.4),
  });
  grassMat.onBeforeCompile = (s) => {
    shadeGround(s, false);
    // Grass blades scatter grazing light. Suppress the broad plastic highlight.
    s.fragmentShader = s.fragmentShader.replace(
      "#include <opaque_fragment>",
      `
      outgoingLight-=.91*(reflectedLight.directSpecular+reflectedLight.indirectSpecular);
      #include <opaque_fragment>`,
    );
    s.fragmentShader = s.fragmentShader.replace(
      "#include <map_fragment>",
      `
 vec3 scan=texture2D(map,vMapUv).rgb;
 float grain=clamp(dot(scan,vec3(.39,.95,.26)),.0,.8);
 float speckle=fract(52.982*fract(dot(floor(vMapUv*350.),vec2(.06711,.00584))));
 float mow=smoothstep(-.12,.12,sin(vMapUv.y*1.95));
 float checker=smoothstep(-.1,.1,sin(vMapUv.x*1.95));
 diffuseColor.rgb=vec3(.061,.216,.047)*(.84+grain*.92+.11*speckle)*(.79+mow*.22+checker*.105);
 `,
    );
  };
  grassMat.userData.lightmaps = [...grassLight, ...stands];
  const field = mesh(scene, new T.CircleGeometry(78, 128), grassMat);
  field.rotation.x = -pi / 2;
  field.receiveShadow = true;
  const albedo = load(dirt, true),
    height = load(relief),
    norm = load(normal);
  albedo.repeat.set(1.45, 11.7);
  norm.repeat.copy(albedo.repeat);
  const pitch = mat("#ffffff", {
    map: albedo,
    normalMap: norm,
    normalScale: new T.Vector2(0.36, 0.36),
    roughness: 1,
    roughnessMap: soilMaps.orm,
    aoMap: soilMaps.orm,
    lightMap: clayLight[0],
    lightMapIntensity: 0.54,
  });
  pitch.userData.lightmaps = clayLight;
  pitch.onBeforeCompile = (s) => {
    shadeGround(s, true);
    s.uniforms.heightMap = { value: height };
    s.fragmentShader =
      "uniform sampler2D heightMap;\n" +
      s.fragmentShader
        .replace(
          "#include <map_fragment>",
          `
 // Tangent frame of the horizontal pitch is +X, -Z, +Y.
 vec3 eye=inverseTransformDirection(normalize(vViewPosition),viewMatrix);
 vec2 stepUV=vec2(eye.x,-eye.z)*.0025/(max(.16,eye.y)*14.);
 vec2 uvP=vMapUv;float depth=0.;float surface=1.-texture2D(heightMap,uvP).r;
 for(int j=0;j<14;j++){
   if(depth>=surface)break;
   uvP-=stepUV;depth+=1./14.;surface=1.-texture2D(heightMap,uvP).r;
 }
 float prev=1.-texture2D(heightMap,uvP+stepUV).r-(depth-1./14.);
 uvP+=stepUV*clamp((depth-surface)/max(.0001,prev+depth-surface),0.,1.);
 vec3 soil=texture2D(map,uvP).rgb;
 diffuseColor.rgb*=mix(vec3(.67,.53,.34),soil*1.85,.47);
 `,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          T.ShaderChunk.roughnessmap_fragment.replaceAll(
            "vRoughnessMapUv",
            "uvP",
          ),
        )
        .replace(
          "#include <aomap_fragment>",
          T.ShaderChunk.aomap_fragment.replaceAll("vAoMapUv", "uvP"),
        )
        .replace(
          "#include <normal_fragment_maps>",
          T.ShaderChunk.normal_fragment_maps.replaceAll("vNormalMapUv", "uvP"),
        );
  };
  pitch.userData.relief = height;
  const strip = mesh(scene, new T.PlaneGeometry(3.05, 24.4), pitch, 0, 0.007);
  strip.rotation.x = -pi / 2;
  strip.receiveShadow = true;
  const white = mat("#fffef3");

  const markings = batch(scene, box, white, 350);
  for (const side of [-1, 1]) {
    markings.add(vec(0, 0.015, side * 9), vec(3.55, 0.01, 0.045), "white");
    markings.add(vec(0, 0.015, side * 10.22), vec(2.66, 0.01, 0.043), "white");
    for (const x of [-1.32, 1.32])
      markings.add(
        vec(x, 0.016, 10.52 * side),
        vec(0.043, 0.01, 3.05),
        "white",
      );
  }
  for (let i = 0; i < 156; i++) {
    const a = (i * 2 * pi) / 156;
    markings.add(
      vec(
        27.5 * Math.cos(a),
        0.012,
        27.5 * Math.sin(a) + 10 * Math.sign(Math.sin(a)),
      ),
      vec(0.72, 0.012, 0.092),
      "white",
      pi / 2 - a,
    );
  }
  for (let i = -9; i <= 9; i += 2)
    for (const x of [-27.5, 27.5])
      markings.add(vec(x, 0.012, i), vec(0.065, 0.01, 0.64), "white");
  markings.obj.receiveShadow = true;
  const rope = mesh(
    scene,
    new T.TorusGeometry(radius, 0.065, 10, 384),
    finish("rope", "#fff7de"),
    0,
    0.065,
  );
  rope.rotation.x = pi / 2;
  const scuffs = batch(
    scene,
    new T.CircleGeometry(1, 10),
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    }),
    640,
  );
  for (const end of [-1, 1])
    for (const side of [-1, 1]) {
      for (let i = 0; i < 145; i++) {
        const landing = i < 85;
        const x = side * (landing ? 0.83 : 0.29) + (rng() - 0.5) * 0.56,
          z = end * ((landing ? 8.45 : 9.55) + (rng() - 0.5) * 1.02);
        const s = 0.01 + rng() ** 3 * 0.085;
        scuffs.add(
          vec(x, 0.013, z),
          vec(s * 0.58, s, 1),
          rng() > 0.46 ? "#543418" : "#ffe6bf",
          rng() - 0.5,
          -pi / 2,
        );
      }
    }
  const blades = batch(
    scene,
    new T.PlaneGeometry(1, 1),
    new T.MeshLambertMaterial({ side: T.DoubleSide }),
    6800,
  );
  for (let i = 0; i < 6800; i++) {
    const x = (rng() - 0.5) * 16;
    if (Math.abs(x) < 1.54) continue;
    blades.add(
      vec(x, 0.012, 1 + 14 * rng()),
      vec(0.007, 0.014 + rng() * 0.022, 1),
      rng() > 0.5 ? "#95bf54" : "#6e9f44",
      rng() * pi,
      0,
      rng() - 0.5,
    );
  }
  const marks = batch(
    scene,
    new T.CircleGeometry(1, 6),
    new T.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.31,
      depthWrite: false,
    }),
    900,
  );
  let old = "";
  return (surface: number, patches: number[], night = false) => {
    grassMat.lightMap = grassLight[+night];
    pitch.lightMap = clayLight[+night];
    mask.value = stands[+night];
    shade.value = night ? 0.25 : 0.74;
    const key = surface + ":" + patches.join();
    if (key === old) return;
    old = key;
    pitch.color.set(["#fff0d9", "#c3d885", "#e6b384", "#efd6b1"][surface]);
    const r = random(198);
    marks.obj.count = 0;
    patches.forEach((v, i) => {
      for (let j = 0; j < 90; j++) {
        const x = ((i % 3) - 1) * 0.44 + (r() - 0.5) * 0.47,
          z = [8.4, 5.5, 2.9][Math.floor(i / 3)] + (r() - 0.5) * 2.3;
        const size = r() * 0.06;
        if (j < v * 90)
          marks.add(
            vec(x, 0.014, z),
            vec(size * 0.65, size, 1),
            "#5f3926",
            r() * pi,
            -pi / 2,
          );
      }
    });
    marks.obj.instanceMatrix.needsUpdate = true;
    if (marks.obj.instanceColor) marks.obj.instanceColor.needsUpdate = true;
    marks.obj.frustumCulled = false;
  };
}

export function wickets(scene: T.Scene, flying: T.Mesh[] = []) {
  const paint = finish("ash", "#ffebcb"),
    ivory = finish("ash", "#fffff8");
  const stumps = new T.CylinderGeometry(0.019, 0.02, 0.718, 12);
  const bails = new T.CylinderGeometry(0.013, 0.013, 0.111, 10);
  const leds = finish("ash", "#ffdac0");
  leds.emissive.set("#ff2100");
  leds.emissiveIntensity = 0;
  const glow = mesh(
    scene,
    new T.SphereGeometry(0.24, 10, 8),
    new T.MeshBasicMaterial({
      color: "#ff4512",
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
    0,
    0.72,
    10.22,
  );
  for (const end of [-1, 1]) {
    const z = end * 10.22;
    for (const x of [-0.096, 0, 0.096]) {
      const post = mesh(scene, stumps, paint, x, 0.37, z);
      post.castShadow = true;
      post.receiveShadow = true;
      for (const h of [0.11, 0.16, 0.6, 0.65])
        mesh(
          post,
          new T.CylinderGeometry(0.021, 0.021, 0.018, 10),
          ivory,
          0,
          h - 0.37,
          0,
        );
    }
    for (const x of [-0.048, 0.048]) {
      const bail = mesh(scene, bails, end === 1 ? leds : ivory, x, 0.742, z);
      bail.castShadow = bail.receiveShadow = true;
      bail.rotation.z = pi / 2;
      flying.push(bail);
    }
  }
  return (t: number, end = 1) => {
    leds.emissiveIntensity = t > 0 ? 8 : 0;
    glow.position.z = end * 10.22;
    glow.visible = t > 0 && t < 0.18;
    glow.material.opacity = 0.34 * (1 - t / 0.18);
    flying.forEach((b, i) => {
      const side = i % 2 ? 1 : -1;
      const z = i < 2 ? -1 : 1;
      const age = z === end ? t : 0;
      b.material = age > 0 ? leds : ivory;
      b.position.set(
        side * (0.048 + age * 1.6),
        Math.max(0.03, 0.742 + age * (2.6 - 4.9 * age)),
        z * (10.22 + age * 2.8),
      );
      b.rotation.z = pi / 2 + side * age * 11;
    });
  };
}
export function particles(scene: T.Scene) {
  const rng = random(858);
  const dirt = batch(
    scene,
    new T.IcosahedronGeometry(1, 0),
    new T.MeshBasicMaterial({ color: 0xffffff }),
    52,
  );
  const speeds = Array.from({ length: 52 }, () =>
    vec((rng() - 0.5) * 2, rng() * 2.5, rng() * 2.4 - 1),
  );
  dirt.obj.frustumCulled = false;
  // Include the per-instance colour variant in the initial shader warmup.
  dirt.obj.setColorAt(0, new T.Color("#d4b37a"));
  return (x: number, z: number, t: number, dive = false) => {
    dirt.obj.count = 0;
    if (t <= 0 || t > 0.56) return;
    speeds.forEach((v, i) => {
      const y = 0.02 + v.y * t - 4.9 * t * t;
      if (y < 0.015) return;
      const s = (1 - t / 0.56) * (dive ? 0.063 : 0.02);
      dirt.add(
        vec(x + v.x * t, y, z + v.z * t),
        vec(0.68 * s, s, s),
        dive ? "#a8c451" : i % 2 ? "#d4b37a" : "#97693f",
        v.y * t * 8,
      );
    });
    dirt.obj.instanceMatrix.needsUpdate = true;
    if (dirt.obj.instanceColor) dirt.obj.instanceColor.needsUpdate = true;
  };
}
