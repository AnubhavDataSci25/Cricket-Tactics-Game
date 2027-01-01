import { describe, it, expect } from "vitest";
import * as T from "three";
import { surfaceMaps, finish, type Finish } from "./surfaceMaps";
import { bakeBounce } from "./lightmaps";
import { cricketBall, sharpen } from "./textures";

function range(t: T.DataTexture, c: number) {
  let lo = 255,
    hi = 0;
  const { data } = t.image;
  for (let i = c; i < data.length; i += 4) {
    lo = Math.min(lo, data[i]);
    hi = Math.max(hi, data[i]);
  }
  return hi - lo;
}
describe("match materials", () => {
  it("keeps print colours in sRGB and relief and packed channels linear", () => {
    const kinds: Finish[] = [
      "knit",
      "pads",
      "glove",
      "shoe",
      "grip",
      "rope",
      "shell",
      "steel",
      "willow",
      "ash",
      "seam",
      "leather",
      "turf",
      "clay",
    ];
    for (const kind of kinds) {
      const maps = surfaceMaps(kind);
      expect(surfaceMaps(kind)).toBe(maps);
      const { map, normalMap, orm } = maps;
      expect(map.colorSpace).toBe(T.SRGBColorSpace);
      expect(normalMap.colorSpace).toBe(T.NoColorSpace);
      expect(orm.colorSpace).toBe(T.NoColorSpace);
      const m = finish(kind, "#ffffff");
      expect(m.roughnessMap).toBe(m.aoMap);
      expect(m.metalness).toBe(kind === "steel" ? 1 : 0);
      expect(range(orm, 0)).toBeGreaterThan(0);
      expect(range(orm, 1)).toBeGreaterThan(0);
      expect(range(normalMap, 0) + range(normalMap, 1)).toBeGreaterThan(0);
      sharpen(m, 8);
      for (const tex of [map, orm, normalMap]) {
        expect(tex.anisotropy).toBe(8);
        expect(tex.generateMipmaps).toBe(true);
        expect(tex.minFilter).toBe(T.LinearMipmapLinearFilter);
        expect(tex.repeat.equals(map.repeat)).toBe(true);
      }
    }
  });
  it("carries a single raised stitch batch with the spinning ball in both scene scales", () => {
    for (const radius of [1, 0.036]) {
      const { ball, stitches } = cricketBall(new T.Scene(), radius);
      expect(stitches.parent).toBe(ball);
      expect(ball.children.length).toBe(1);
      const p = stitches.geometry.getAttribute("position");
      const rows = new Set<number>();
      const v = new T.Vector3();
      for (let i = 0; i < p.count; i += 30) {
        const top = v.fromBufferAttribute(p, i + 12);
        expect(top.length() * stitches.scale.x).toBeGreaterThan(radius);
        expect(top.length()).toBeLessThan(1.03);
        rows.add(Math.round((top.y / 0.031) * 2));
        expect(v.fromBufferAttribute(p, i).length()).toBeLessThanOrEqual(1.001);
      }
      expect([...rows].sort((a, b) => a - b)).toEqual([-5, -3, -1, 1, 3, 5]);
    }
  });
  it("bakes different unclipped linear irradiance for the strip and oval in each preset", () => {
    for (const strip of [true, false]) {
      const [day, night] = bakeBounce(strip);
      for (const t of [day, night]) {
        expect(t.channel).toBe(0);
        expect(t.colorSpace).toBe(T.LinearSRGBColorSpace);
        expect(range(t, 1)).toBeGreaterThan(1);
        expect(t.repeat.toArray()).toEqual([1, 1]);
      }
      const mid = (day.image.width + 1) * day.image.width * 2;
      expect(day.image.data[mid]).toBeGreaterThan(night.image.data[mid]);
    }
  });
});
