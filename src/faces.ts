import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import model from "./assets/LeePerrySmith.glb?url";
import skin from "./assets/Map-COL.jpg";
import normal from "./assets/Infinite-Level_02_Tangent_SmoothUV.jpg";
import { mat } from "./world";

// Infinite, 3D Head Scan, Lee Perry-Smith (CC BY 3.0). Cut the bust at the
// neck and vary the jaw, nose and cheek proportions for the fictional squads.
export function faces(refresh: (texture?: T.Texture) => void) {
  const geometry = new T.BufferGeometry();
  const loader = new T.TextureLoader();
  const map = loader.load(skin, refresh),
    normalMap = loader.load(normal, refresh);
  map.colorSpace = T.SRGBColorSpace;
  new GLTFLoader().load(model, (gltf) => {
    const scan = (gltf.scene.getObjectByName("LeePerrySmith") as T.Mesh)
      .geometry;
    const pos = scan.attributes.position,
      ix = scan.index!,
      index: number[] = [];
    for (let j = 0; j < ix.count; j += 3) {
      const a = ix.getX(j),
        b = ix.getX(j + 1),
        c = ix.getX(j + 2);
      if (Math.min(pos.getY(a), pos.getY(b), pos.getY(c)) > -0.97)
        index.push(a, b, c);
    }
    geometry.copy(scan);
    geometry.setIndex(index);
    geometry.translate(0, -1.67, -0.24);
    geometry.scale(0.055, 0.055, 0.055);
    geometry.computeBoundingSphere();
    scan.dispose();
    refresh();
  });
  function face() {
    const material = mat("#fff", {
      map,
      normalMap,
      normalScale: new T.Vector2(0.58, 0.58),
      roughness: 0.77,
    });
    const structure = { value: new T.Vector4() },
      iris = { value: new T.Color() },
      jaw = { value: 0 },
      stubble = { value: 0 },
      brow = { value: 0 };
    material.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { jaw, stubble, brow, structure, iris });
      s.vertexShader =
        "varying vec3 localFace;uniform float jaw,brow;uniform vec4 structure;\n" +
        s.vertexShader.replace(
          "#include <begin_vertex>",
          `
 #include <begin_vertex>
 localFace=position/.055+vec3(0.,1.67,.24);
 transformed.x*=1.+jaw*(1.-smoothstep(-.105,-.015,position.y));
 transformed.z+=brow*.007*smoothstep(.083,.127,position.z);
 float cheek=exp(-pow(abs(position.y+.038)*26.,2.));
 transformed.x*=1.+structure.x*.085*cheek;
 transformed.y+=structure.y*.01*(1.-smoothstep(-.12,-.063,position.y));
 transformed.z+=structure.z*.009*cheek*smoothstep(.024,.056,abs(position.x));
 transformed.x+=structure.w*.0033*sign(position.x)*smoothstep(.055,.09,position.z);
 `,
        );
      // Reopen the scan's closed eyes, with a limbal ring, shaded lids and catchlight.
      s.fragmentShader =
        "varying vec3 localFace;uniform float stubble;uniform vec3 iris;\n" +
        s.fragmentShader.replace(
          "#include <map_fragment>",
          `
 #include <map_fragment>
 vec2 q=vec2(abs(vMapUv.x-.5),1.-vMapUv.y);
 float beard=(1.-smoothstep(.09,.15,q.x))*smoothstep(.39,.56,q.y)*(1.-smoothstep(.63,.69,q.y));
 float whisker=fract(sin(dot(floor(q*1370.),vec2(17.12,31.87)))*1428.);
 diffuseColor.rgb*=1.-stubble*beard*(.55+.36*whisker);
 vec2 p=(localFace.xy-vec2(localFace.x<0.?-.754:.534,1.714))*.127;
 p.y-=.057*abs(p.x);
 float lid=abs(p.y)*1.42+.014*pow(abs(p.x)/.032,1.65);
 vec3 eye=mix(vec3(.31,.24,.19),vec3(.07,.04,.027),smoothstep(.006,.015,lid));
 float r=length(p-vec2(.001,.003));
 eye=mix(eye,iris*(1.-.5*smoothstep(.009,.013,r)),1.-smoothstep(.012,.014,r));
 eye=mix(eye,vec3(.004),1.-smoothstep(.005,.007,r));
 eye+=.6*(1.-smoothstep(.001,.0026,length(p-vec2(.004,.004))));
 float visible=smoothstep(1.52,1.68,localFace.z);
 diffuseColor.rgb*=1.-.6*visible*(1.-smoothstep(.014,.021,lid));
 float openEye=visible*(1.-smoothstep(.011,.014,lid));
 diffuseColor.rgb=mix(diffuseColor.rgb,eye,openEye);
 totalEmissiveRadiance+=.14*eye*openEye;
 `,
        );
      s.fragmentShader = s.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
 outgoingLight=mix(outgoingLight,eye,openEye*.78);
 #include <opaque_fragment>`,
      );
    };
    return {
      material,
      set(n: number) {
        structure.value.set(
          Math.sin(5 * n + 0.2),
          Math.cos(7 * n + 2),
          Math.cos(n * 2.8),
          Math.sin(n * 2.3),
        );
        iris.value.set(
          ["#402713", "#211b18", "#614627", "#293931", "#44321f"][n % 5],
        );
        jaw.value = ((n % 5) - 2) * 0.052;
        brow.value = Math.sin(n * 4);
        stubble.value = [0.95, 0.48, 0.17, 0.72][n % 4];
        material.color.set(
          (n % 40 < 20
            ? ["#cda17a", "#bc8967", "#dcad8e", "#ab795a"]
            : ["#f3cead", "#cf966e", "#ae7e65", "#ffe4cc"])[n % 4],
        );
      },
    };
  }
  return { geometry, face };
}
export type Faces = ReturnType<typeof faces>;
