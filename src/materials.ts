import * as T from 'three'
export function enamel(color: string, reflection: T.CubeTexture) {
  const material = new T.MeshPhysicalMaterial({
    color,
    metalness: 0.22,
    roughness: 0.36,
    clearcoat: 1,
    clearcoatRoughness: 0.17,
  });
  material.onBeforeCompile = (s) => {
    s.uniforms.stadiumMap = { value: reflection };
    s.vertexShader =
      "varying vec3 localP;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nlocalP=position;",
      );
    s.fragmentShader =
      "varying vec3 localP;uniform samplerCube stadiumMap;\n" +
      s.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
 vec3 ref=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
 vec3 env=textureCube(stadiumMap,ref).rgb;
 float fres=pow(1.-max(dot(normalize(vViewPosition),normal),0.),3.);
 float grain=fract(sin(dot(floor(localP*125.),vec3(35.32,11.2,73.52)))*4257.);
 float sparkle=smoothstep(.95,1.,grain)*pow(max(dot(ref,normalize(vec3(-.6,.5,-.5))),0.),6.);
 outgoingLight+=env*(.14+.48*fres)+vec3(.78,.9,1.)*sparkle;
 #include <opaque_fragment>`,
      );
  };
  return material;
}
