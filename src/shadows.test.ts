import { expect, it } from "vitest";
import * as T from "three";
import {
  keyRay,
  onTurf,
  ballFootprint,
  groundShadows,
  shadowSizes,
} from "./shadows";
import { sunlight, tuneShadows } from "./lighting";
import { vec } from "./world";

it("projects the ball along the preset's light ray and softens it in flight", () => {
  for (const dark of [true, false]) {
    const ray = keyRay(dark),
      ball = vec(3, 2, -9);
    const shadow = onTurf(ball, ray, vec());
    expect(shadow.y).toBe(0);
    expect(shadow.z > ball.z).toBe(!dark);
    expect(shadow.clone().sub(ball).normalize().dot(ray)).toBeCloseTo(1);
    expect(onTurf(vec(2, 0, 8), ray, vec()).toArray()).toEqual([2, 0, 8]);
    const near = ballFootprint(0.043, ray, 0.036),
      high = ballFootprint(12, ray, 0.036);
    expect(high.softness).toBeGreaterThan(near.softness);
    expect(high.width).toBeGreaterThan(near.width);
    expect(high.alpha).toBeLessThan(near.alpha);
    expect(high.alpha).toBeGreaterThan(0.3);
    expect(ballFootprint(0.043, ray, 0.7).length).toBeLessThan(0.31);
  }
});
it("keeps projections attached to umpires and moving bails and drops a hidden ball", () => {
  const scene = new T.Scene(),
    ball = new T.Mesh(),
    bail = new T.Mesh(),
    group = new T.Group();
  const update = groundShadows(scene, [], [group], ball, [bail]);
  const mesh = scene.children[0] as T.InstancedMesh;
  const pos = (i: number) => {
    const m = new T.Matrix4();
    mesh.getMatrixAt(i, m);
    return vec().setFromMatrixPosition(m);
  };
  ball.scale.setScalar(0.036);
  ball.position.set(0, 2, 0);
  const ray = keyRay(false);
  update(ray, true, false);
  const n = mesh.count;
  expect(pos(n - 1).x).toBeCloseTo(onTurf(ball.position, ray, vec()).x);
  bail.position.set(1, 1, 2);
  group.position.x = 7;
  ball.visible = false;
  update(ray, true, false);
  expect(mesh.count).toBe(n - 1);
  expect(pos(0).x).toBeCloseTo(7);
  expect(pos(n - 2).z).toBeCloseTo(onTurf(bail.position, ray, vec()).z);
  update(ray, false, false);
  expect(mesh.count).toBe(3);
});

it("stabilizes cascade texels and suppresses the depth contribution for projections", () => {
  const camera = new T.PerspectiveCamera(36, 1.6, 0.12, 430);
  const csm = sunlight(new T.Scene(), camera, new Set());
  csm.update();
  tuneShadows(csm, false, false);
  expect(csm.lights.map((s) => s.shadow.mapSize.x)).toEqual(shadowSizes);
  const axis = vec(-csm.lightDirection.z, 0, csm.lightDirection.x).normalize();
  for (const sun of csm.lights) {
    const shadow = sun.shadow;
    const x =
      (sun.position.dot(axis) * shadow.mapSize.x) / (shadow.camera.right * 2);
    expect(x).toBeCloseTo(Math.round(x));
    expect(shadow.normalBias).toBeGreaterThan(0);
    expect(shadow.bias).toBeLessThan(0);
  }
  tuneShadows(csm, false, true);
  expect(csm.lights.every((s) => s.shadow.intensity === 0)).toBe(true);
  csm.remove();
  csm.dispose();
  const lite = sunlight(new T.Scene(), camera, new Set(), true);
  expect(lite.lights).toHaveLength(1);
  expect(lite.lights[0].castShadow).toBe(false);
  lite.lightDirection.copy(keyRay(true));
  tuneShadows(lite, true, true);
  const light = lite.lights[0];
  const direction = light.target.position
    .clone()
    .sub(light.position)
    .normalize();
  expect(direction.dot(keyRay(true))).toBeCloseTo(1);
  lite.remove();
  lite.dispose();
});
