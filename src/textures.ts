import * as T from "three";
import { mesh, pi } from "./world";
import { finish, surfaceMaps } from "./surfaceMaps";

// Derive tangent normals with wrapped central differences. No runtime fetches.
export function reliefMap(
  w: number,
  h: number,
  height: (u: number, v: number) => number,
) {
  const data = new Float32Array(w * h),
    pixels = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) data[y * w + x] = height(x / w, y / h);
  const at = (x: number, y: number) => data[((y + h) % h) * w + ((x + w) % w)];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = at(x - 1, y) - at(x + 1, y),
        dy = at(x, y - 1) - at(x, y + 1),
        s = 127 / Math.hypot(dx, dy, 1),
        i = (y * w + x) * 4;
      pixels[i] = 128 + dx * s;
      pixels[i + 1] = 128 + dy * s;
      pixels[i + 2] = 128 + s;
      pixels[i + 3] = 255;
    }
  const t = new T.DataTexture(pixels, w, h);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.magFilter = T.LinearFilter;
  t.needsUpdate = true;
  return t;
}
export function willow() {
  return finish("willow", "#ffedd2");
}

// Six rows of cotton thread. Each stitch bows above the leather at its
// midpoint and disappears into it at both ends. Batch the whole seam.
export function raisedSeam() {
  const points: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  const count = 72,
    sides = 5;
  for (const sign of [-1, 1])
    for (let row = 0; row < 3; row++)
      for (let k = 0; k < count; k++) {
        const start = points.length / 3;
        for (let i = 0; i <= 4; i++) {
          const t = i / 4;
          const a = (2 * pi * (k + 0.16 * row + 0.82 * t)) / count;
          const lat = sign * ((row + 0.5) * 0.031 + 0.006 + 0.008 * (t - 0.5));
          const r = 0.988 + (0.024 - 0.003 * row) * Math.sin(pi * t);
          for (let j = 0; j <= sides; j++) {
            const v = (j * 2 * pi) / sides;
            const y = Math.sin(lat) * r + 0.012 * Math.sin(v);
            const rho = Math.cos(lat) * r + 0.012 * Math.cos(v);
            points.push(rho * Math.cos(a), y, rho * Math.sin(a));
            uv.push(t, j / sides);
            if (i < 4 && j < sides) {
              const b = start + i * (sides + 1) + j,
                c = b + sides + 1;
              indices.push(b, b + 1, c, b + 1, c + 1, c);
            }
          }
        }
      }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
export function cricketBall(scene: T.Scene, radius = 1) {
  const { map, normalMap, orm } = surfaceMaps("leather");
  const skin = new T.MeshPhysicalMaterial({
    map,
    normalMap,
    roughness: 1,
    roughnessMap: orm,
    aoMap: orm,
    color: "#b60922",
    clearcoat: 0.84,
    clearcoatRoughness: 0.24,
    envMapIntensity: 1.16,
  });
  const ball = mesh(scene, new T.SphereGeometry(radius, 64, 40), skin);
  const thread = finish("seam", "#fff1cc");
  const stitches = mesh(ball, raisedSeam(), thread);
  stitches.scale.setScalar(radius);
  return { ball, thread, stitches };
}
export function sharpen(material: T.Material, anisotropy: number) {
  for (const map of [
    ...Object.values(material),
    material.userData.relief,
    ...(material.userData.lightmaps ?? []),
  ]) {
    if (map instanceof T.Texture && !map.isRenderTargetTexture)
      map.anisotropy = anisotropy;
  }
}
