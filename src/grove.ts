import * as T from "three";
import { batch, mat, paint, pi, radial, random, vec } from "./world";
import { reliefMap } from "./textures";

// Brush a layered, cut-out cluster once and reuse it across every tree.
function cluster() {
  const rnd = random(93);
  return paint(256, 256, (c) => {
    for (let i = 0; i < 900; i++) {
      const angle = rnd() * pi * 2;
      const radius = Math.sqrt(rnd()) * (96 + 17 * Math.cos(5 * angle));
      const x = 128 + Math.cos(angle) * radius;
      const y = 128 + Math.sin(angle) * radius;
      const shade = Math.floor(95 + 90 * rnd() + (128 - y) * 0.45);
      c.fillStyle = `rgb(${shade},${shade + 20},${shade - 30})`;
      c.beginPath();
      c.ellipse(x, y, 6 + rnd() * 8, 3 + rnd() * 4, angle + rnd(), 0, pi * 2);
      c.fill();
    }
  });
}

export function grove(
  scene: T.Scene,
  time: { value: number },
  night: { value: number },
) {
  const rnd = random(809);
  const bark = reliefMap(
    128,
    128,
    (x, y) =>
      0.22 * Math.cos(pi * 58 * x + Math.sin(pi * 4 * y)) + 0.13 * rnd(),
  );
  const trunk = batch(
    scene,
    new T.CylinderGeometry(0.18, 0.49, 1, 7),
    mat("#725742", {
      roughness: 0.97,
      normalMap: bark,
    }),
    112,
  );
  const leaves = mat("#ffffff", {
    map: cluster(),
    side: T.DoubleSide,
    alphaTest: 0.37,
    roughness: 0.91,
  });
  leaves.onBeforeCompile = (s) => {
    s.uniforms.gustTime = time;
    s.uniforms.dusk = night;
    s.vertexShader =
      "uniform float gustTime;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        `
      #include <begin_vertex>
      vec3 origin = instanceMatrix[3].xyz;
      float wave = sin(gustTime*1.5 + origin.x*.32 + origin.z*.19);
      transformed.x += uv.y * (.07*wave + .024*sin(gustTime*3.2+origin.y));
      transformed.y += .025*cos(gustTime*2.+origin.x*.4+uv.x*2.)*uv.y;
      `,
      );
    s.fragmentShader =
      "uniform float dusk;\n" +
      s.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
      vec3 lightDir = normalize(mat3(viewMatrix)*vec3(-.315,.218,-1.));
      float forward = pow(max(dot(normalize(vViewPosition),lightDir),0.),5.);
      outgoingLight += diffuseColor.rgb * mix(vec3(.32,.39,.09) +
        vec3(1.7,1.46,.34)*forward,vec3(.12,.2,.32),dusk);
      #include <opaque_fragment>`,
      );
  };
  const crowns = batch(scene, new T.PlaneGeometry(), leaves, 112 * 24);

  // Integrate a soft spherical volume along the view ray using its chord.
  // Streaks across the volume simulate sunlight filtered by moving branches.
  const mist = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    uniforms: { time, night },
    vertexShader: `
      varying vec3 world,centre;
      void main(){
        centre=instanceMatrix[3].xyz;
        world=(instanceMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader: `
      uniform float time,night;
      varying vec3 world,centre;
      void main(){
        vec3 ray=normalize(world-cameraPosition);
        vec3 p=world-centre;
        vec3 q=p-dot(p,ray)*ray;
        float depth=sqrt(max(0.,1.-dot(q,q)/49.));
        float beam=q.x+q.z*.3+q.y*.58;
        float ripple=sin(beam*3.2+.38*sin(time+centre.x)+sin(beam*.7));
        float gaps=.24+.76*smoothstep(.15,.97,ripple);
        float faceSun=pow(max(0.,dot(ray,normalize(vec3(-.315,.218,-1.)))),6.);
        float brightness=mix(.045+.19*faceSun,.074,night);
        gl_FragColor=vec4(mix(vec3(1.,.68,.27),vec3(.53,.71,1.),night),
          depth*depth*depth*gaps*brightness);
      }`,
  });
  const haze = batch(scene, new T.SphereGeometry(7, 12, 8), mist, 28);
  for (let n = 0; n < 112; n++) {
    const a = (n * 2 * pi) / 112;
    const p = radial(a, 94 + rnd() * 4, 10.5 + 6.8 * rnd());
    trunk.add(vec(p.x, p.y / 2, p.z), vec(1, p.y, 1), "white");
    for (let k = 0; k < 8; k++) {
      const b = k * 2.4;
      const r = k < 6 ? 2.45 + rnd() : rnd();
      const point = p
        .clone()
        .add(
          vec(
            Math.cos(b) * r,
            k < 6 ? rnd() * 2 : 2 + rnd() * 2,
            Math.sin(b) * r,
          ),
        );
      const tint = k < 6 ? (n % 3 ? "#54822a" : "#366d32") : "#80a53d";
      for (let j = 0; j < 3; j++)
        crowns.add(
          point,
          vec(5 + rnd() * 2, 5 + rnd() * 2, 1),
          tint,
          b + (j * pi) / 3,
          rnd() - 0.5,
          rnd() - 0.5,
        );
    }
    if (n % 4 === 0) haze.add(radial(a, 89, p.y + 0.2), vec(1, 1, 1), "white");
  }
}
