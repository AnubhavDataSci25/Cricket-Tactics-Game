import * as T from "three";
import { paint, random, pi } from "./world";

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
  const rng = random(881);
  const map = paint(256, 512, (c) => {
    c.fillStyle = "#efc98f";
    c.fillRect(0, 0, 256, 512);
    for (let i = 0; i < 350; i++) {
      const x = rng() * 256;
      c.strokeStyle = i % 4 ? "#99602b26" : "#ffffd945";
      c.lineWidth = 0.2 + rng() * 1.6;
      c.beginPath();
      c.moveTo(x, 0);
      c.bezierCurveTo(x + 6, 150, x - 4, 350, x, 512);
      c.stroke();
    }
  });
  const normalMap = reliefMap(
    128,
    128,
    (x, y) =>
      0.07 * Math.sin(220 * x + 0.3 * Math.sin(6.28 * y)) + 0.035 * rng(),
  );
  return new T.MeshStandardMaterial({ map, normalMap, roughness: 0.62 });
}
export function leather() {
  const rng = random(64);
  const normalMap = reliefMap(512, 256, (u, v) => {
    const d = Math.abs(v - 0.5),
      seam = Math.max(0, 1 - d / 0.046);
    const ridge = Math.cos(d * 2 * pi * 65) * 0.5 + 0.5;
    return (
      0.15 * rng() +
      seam * (1.15 + ridge * (1 + Math.cos((u + 0.42 * d) * pi * 144)))
    );
  });
  const map = paint(1024, 512, (c) => {
    c.fillStyle = "#dadada";
    c.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 14000; i++) {
      c.fillStyle = i % 2 ? "#ffffff33" : "#2015101c";
      c.fillRect(rng() * 1024, rng() * 512, 2, 2);
    }
    for (let i = -3; i <= 3; i++) {
      c.fillStyle = "#fff";
      for (let x = 0; x < 1024; x += 12) c.fillRect(x, 254 + i * 6, 9, 3);
    }
  });
  return new T.MeshPhysicalMaterial({
    map,
    normalMap,
    roughness: 0.25,
    clearcoat: 1,
    clearcoatRoughness: 0.22,
    envMapIntensity: 1.3,
  });
}
export function sharpen(material: T.Material, anisotropy: number) {
  for (const map of [...Object.values(material), material.userData.relief]) {
    if (map instanceof T.Texture && !map.isRenderTargetTexture)
      map.anisotropy = anisotropy;
  }
}
