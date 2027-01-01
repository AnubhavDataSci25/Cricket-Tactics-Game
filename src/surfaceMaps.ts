import * as T from "three";
import { random } from "./world";

// Fixed, seamless UV tiles shared by the actors. Only the printed colour
// layer of a jersey needs to differ from player to player.
const profiles = {
  knit: [128, 5, 3, 0.91, 0.18],
  pads: [128, 1, 1, 0.69, 0.29],
  glove: [128, 1, 1, 0.61, 0.33],
  shoe: [128, 1, 2, 0.77, 0.33],
  grip: [128, 2, 6, 0.84, 0.58],
  rope: [128, 720, 2, 0.87, 0.72],
  shell: [128, 2, 1, 0.39, 0.027],
  steel: [64, 7, 1, 0.41, 0.06],
  willow: [256, 1, 1, 0.68, 0.16],
  ash: [128, 1, 1, 0.76, 0.18],
  seam: [64, 2, 1, 0.83, 0.21],
  leather: [512, 1, 1, 0.28, 0.18],
  turf: [128, 42, 42, 0.89, 0.46],
  clay: [128, 1.45, 11.7, 0.97, 0.25],
} as const;
export type Finish = keyof typeof profiles;
const tau = Math.PI * 2;
const wave = (x: number) => Math.cos(tau * x);
const unit = (x: number) => Math.min(1, Math.max(0, x));
const ridge = (x: number) => Math.pow(0.5 + 0.5 * wave(x), 6);

// The same height field drives relief, cavity occlusion and fibre colour.
function heightAt(kind: Finish, u: number, v: number, noise: number) {
  switch (kind) {
    case "knit":
      return (
        0.4 * wave(16 * u + 0.17 * wave(22 * v)) +
        0.27 * wave(22 * v + 0.19 * wave(16 * u)) +
        0.13 * noise
      );
    case "pads":
      return (
        0.27 * wave(5 * u) -
        0.63 * ridge(5 * u + 0.5) -
        0.19 * ridge(2 * v) +
        0.09 * noise
      );
    case "glove":
      return (
        0.19 * noise -
        0.42 * ridge(9 * u) * ridge(11 * v) -
        0.32 * ridge(2 * u) * (0.68 + 0.32 * wave(18 * v))
      );
    case "shoe":
      return (
        0.28 * wave(12 * u + 8 * v) * wave(12 * u - 8 * v) -
        0.65 * ridge(8 * u) * ridge(8 * v) +
        0.11 * noise
      );
    case "grip":
      return (
        0.58 * wave(6 * v + 3 * Math.abs(2 * u - 1)) +
        0.19 * wave(16 * u) * wave(12 * v) +
        0.06 * noise
      );
    case "rope":
      return (
        0.41 * wave(4 * u + 2 * v) +
        0.32 * wave(4 * u - 2 * v) +
        0.13 * wave(12 * u + 6 * v) +
        0.08 * noise
      );
    case "steel":
      return 0.34 * wave(v * 23) + noise * 0.19;
    case "shell":
      return 0.36 * noise;
    case "willow":
    case "ash": {
      const grain = u + 0.006 * wave(v) + 0.0016 * wave(v * 3 + 2 * u);
      return (
        0.22 * wave(grain * 14) +
        0.14 * wave(grain * 31) +
        0.19 * wave(grain * 51) +
        0.12 * noise
      );
    }
    case "leather": {
      const d = Math.abs(v - 0.5);
      return (
        0.31 * noise +
        0.13 * wave(54 * u + wave(19 * v)) * wave(44 * v) +
        0.48 * unit(1 - d / 0.035) -
        1.3 * unit(1 - d / 0.004)
      );
    }
    case "seam":
      return 0.38 * wave(8 * u + 3 * v) + 0.15 * noise;
    case "turf":
      return 0.47 * noise;
    case "clay":
      return 0.48 * noise + 0.25 * wave(9 * v + wave(13 * u));
  }
}
function tile(
  data: Uint8Array,
  size: number,
  rx: number,
  ry: number,
  label: string,
) {
  const t = new T.DataTexture(data, size, size);
  t.name = label;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.generateMipmaps = true;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.magFilter = T.LinearFilter;
  t.needsUpdate = true;
  return t;
}
function bake(kind: Finish) {
  const [size, rx, ry, roughness, strength] = profiles[kind];
  const rng = random(3921 + kind.charCodeAt(0) * 11 + kind.length);
  const n = size * size;
  const heights = new Float32Array(n);
  const albedo = new Uint8Array(n * 4),
    normal = new Uint8Array(n * 4),
    orm = new Uint8Array(n * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      heights[y * size + x] = heightAt(kind, x / size, y / size, 2 * rng() - 1);
    }
  const get = (x: number, y: number) =>
    heights[((y + size) % size) * size + ((x + size) % size)];
  // Vary the lie of the cut blades without imposing another periodic
  // stripe pattern on the scanned grass at grazing camera angles.
  if (kind === "turf") {
    const fibres = new Float32Array(n);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const lean = get(x, y) > 0 ? 1 : -1;
        fibres[y * size + x] =
          get(x, y) + 0.38 * get(x, y - 1) + 0.26 * get(x + lean, y - 2);
      }
    heights.set(fibres);
  }
  const wood = kind === "willow" || kind === "ash";
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (x + y * size) * 4,
        h = get(x, y);
      const l = get(x - 1, y),
        r = get(x + 1, y),
        b = get(x, y - 1),
        t = get(x, y + 1);
      const dx = (l - r) * strength,
        dy = (b - t) * strength;
      const z = 127 / Math.sqrt(1 + dx * dx + dy * dy);
      normal[i] = 128 + dx * z;
      normal[i + 1] = 128 + dy * z;
      normal[i + 2] = 128 + z;
      const cavity = unit((l + r + b + t) * 0.25 - h);
      const joint =
        kind === "leather"
          ? 0.44 * unit(1 - Math.abs((y + 0.5) / size - 0.5) / 0.004)
          : 0;
      const shade = unit(
        0.958 + (wood ? 0.107 : 0.058) * h - 0.095 * cavity - joint,
      );
      albedo[i] = 255 * shade;
      albedo[i + 1] = 255 * shade * (wood ? 0.91 + 0.035 * h : 1);
      albedo[i + 2] = 255 * shade * (wood ? 0.735 + 0.065 * h : 1);
      // Three samples ambient occlusion in R, roughness in G and metalness in B.
      orm[i] = 255 * unit(0.99 - 0.49 * cavity - 0.08 * Math.max(0, -h));
      orm[i + 1] = 255 * unit(roughness + 0.12 * cavity - 0.083 * h);
      orm[i + 2] = kind === "steel" ? Math.round(202 + 35 * shade) : 0;
      albedo[i + 3] = normal[i + 3] = orm[i + 3] = 255;
    }
  const map = tile(albedo, size, rx, ry, kind + " albedo");
  map.colorSpace = T.SRGBColorSpace;
  return {
    map,
    normalMap: tile(normal, size, rx, ry, kind + " normal"),
    orm: tile(orm, size, rx, ry, kind + " ORM"),
  };
}
const library = new Map<Finish, ReturnType<typeof bake>>();
export function surfaceMaps(kind: Finish) {
  let maps = library.get(kind);
  if (!maps) {
    maps = bake(kind);
    library.set(kind, maps);
  }
  return maps;
}
export function finish(kind: Finish, color: string) {
  const { map, normalMap, orm } = surfaceMaps(kind);
  const metal = kind === "steel";
  const material = new T.MeshStandardMaterial({
    map,
    color,
    normalMap,
    roughness: 1,
    aoMap: orm,
    roughnessMap: orm,
    metalness: metal ? 1 : 0,
    metalnessMap: metal ? orm : null,
  });
  material.name = kind;
  return material;
}
