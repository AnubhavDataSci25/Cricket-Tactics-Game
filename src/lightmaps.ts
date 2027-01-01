import * as T from "three";
import { pi, radial } from "./world";

// Shared layout for the stand meshes and the static lighting bake.
export const sections = 80;
export const pylons = [-0.42, 0.42, pi - 0.42, pi + 0.42];
export function section(i: number) {
  const a = (2 * pi * i) / sections;
  const gap = (i + 5) % 20 < 3;
  return { a, gap, height: gap ? 5 : 13 + Math.cos(a * 4) * 1.5 };
}

const walls = Array.from({ length: sections }, (_, i) => {
  const { a, height } = section(i);
  const { x, z } = radial(a, 80, 0);
  // A sun-facing tier returns more warm light to the playing surface.
  const sun = Math.max(0, (0.315 * x + z) / 84);
  const flood = pylons.reduce(
    (sum, angle) => sum + Math.max(0, Math.cos(a - angle)) ** 14,
    0,
  );
  return { x, z, h2: height * height, sun, flood };
});

function irradiance(data: Uint8Array, size: number, name: string) {
  const t = new T.DataTexture(data, size, size);
  t.colorSpace = T.LinearSRGBColorSpace;
  t.name = name;
  t.generateMipmaps = true;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.magFilter = T.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// Integrate the sky and reflected stand radiance once in world space.
// The projected solid angle of a wall spans sin²(elevation) of its
// azimuthal sector. Dynamic shadows and direct light remain separate.
export function bakeBounce(strip: boolean) {
  const size = strip ? 32 : 128;
  const day = new Uint8Array(size * size * 4),
    night = new Uint8Array(day.length);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      let x = ((i + 0.5) / size - 0.5) * (strip ? 3.05 : 156);
      let z = (0.5 - (j + 0.5) / size) * (strip ? 24.4 : 156);
      const scale = Math.min(1, 75 / Math.max(0.01, Math.sqrt(x * x + z * z)));
      x *= scale;
      z *= scale;
      let blocked = 0,
        warm = 0,
        cool = 0;
      for (const w of walls) {
        const d2 = (x - w.x) ** 2 + (z - w.z) ** 2;
        const azimuth = (6400 - x * w.x - z * w.z) / (sections * d2);
        const weight = (azimuth * w.h2) / (w.h2 + d2);
        blocked += weight;
        warm += weight * w.sun;
        cool += weight * w.flood;
      }
      const index = 4 * (j * size + i);
      const open = 1 - blocked;
      const turf = strip ? 0.14 + 0.1 * (x / 1.525) ** 4 : 0;
      day[index] = 121 * open + 119 * warm + 31 * blocked + 36 * turf;
      day[index + 1] = 151 * open + 78 * warm + 28 * blocked + 92 * turf;
      day[index + 2] = 185 * open + 42 * warm + 27 * blocked + 25 * turf;
      night[index] = 32 * open + 145 * cool + 45 * blocked + 24 * turf;
      night[index + 1] = 51 * open + 164 * cool + 56 * blocked + 66 * turf;
      night[index + 2] = 87 * open + 194 * cool + 80 * blocked + 34 * turf;
      day[index + 3] = night[index + 3] = 255;
    }
  const label = strip ? "pitch" : "outfield";
  return [
    irradiance(day, size, label + " daylight"),
    irradiance(night, size, label + " floodlights"),
  ];
}
