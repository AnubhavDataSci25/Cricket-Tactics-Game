import { it, expect } from "vitest";
import {
  blade,
  bladeFrame,
  separation,
  pointVelocity,
  impactImpulse,
  sweep,
  region,
  ballCentre,
  type BladePath,
} from "./blade";
import { vec } from "./world";
import { contact } from "./contact";
import { squad } from "./engine";
import { deliver, strike, travelAt } from "./physics";

const fixed: BladePath = {
  time: 0,
  grip: [0, blade.sweet, 0],
  rotation: [0, 0, 0, 1],
  linear: [0, 0, 0],
  angular: [0, 0, 0],
};
const ball = (t: number) => vec(0, 0, 70 * t - 0.55);
const depth = blade.thickness / 2 + blade.radius;
it("finds the first face crossing even when a ball clears the entire blade inside one frame", () => {
  for (const hz of [24, 30, 60, 144, 240, 1000]) {
    let hit;
    for (let i = 0; i < 6 + hz * 0.02 && !hit; i++)
      hit = sweep(fixed, ball, i / hz, (i + 1) / hz, 70).hit;
    expect(hit!.time).toBeCloseTo((0.55 - depth) / 70, 6);
    expect(hit!.normal.toArray()).toEqual([0, 0, -1]);
    expect(region(hit!, false)).toBe("Sweet spot");
  }
});
it("detects rotation alone and keeps a 0.1 mm near miss clear", () => {
  const rotating = { ...fixed, time: 0.008, angular: [28, 0, 0] };
  const still = () => vec();
  for (const t of [0, 0.016])
    expect(separation(rotating, t, still()).gap).toBeGreaterThan(0);
  const { hit } = sweep(rotating, still, 0, 0.016, 0);
  expect(hit!.time).toBeCloseTo(0.008 - Math.asin(depth / blade.sweet) / 28, 6);
  expect(
    sweep(fixed, (t) => ball(t).setX(0.0901), 0, 0.016, 70).hit,
  ).toBeUndefined();
  expect(
    sweep(fixed, (t) => ball(t).setX(0.0899), 0, 0.016, 70).hit,
  ).toBeDefined();
});
it("resolves back, shoulder, toe, off-centre and both edges from local geometry", () => {
  for (const [x, y, z, name] of [
    [0, 0, depth, "Back"],
    [0, 0.24, -depth, "Shoulder"],
    [0, -0.18, -depth, "Toe"],
    [0.036, 0, -depth, "Off centre"],
    [-0.075, 0, -0.055, "Inside edge"],
    [0.075, 0, -0.055, "Outside edge"],
  ] as const) {
    const s = separation(fixed, 0, vec(x, y, z));
    expect(region(s, false)).toBe(name);
    expect(s.normal.length()).toBeCloseTo(1, 8);
  }
});
it("adds rotational speed to translation, transfers linear and angular momentum and loses power at the edge", () => {
  const moving = { ...fixed, linear: [0, 0, -5], angular: [20, 0, 0] };
  expect(pointVelocity(moving, 0, vec()).z).toBeCloseTo(-16);
  const incoming = vec(0, 0, 34);
  const play = (x: number, spin = 0) => {
    const s = sweep(
      moving,
      (t) => vec(x, 0, -depth + t * 34),
      -0.008,
      0.008,
      34,
    ).hit!;
    return impactImpulse(moving, s, incoming, vec(0, spin, 0), 0.8);
  };
  const clean = play(0),
    left = play(-0.077),
    right = play(0.077);
  expect(clean.outgoing.z).toBeLessThan(-30);
  expect(left.outgoing.x).toBeLessThan(0);
  expect(right.outgoing.x).toBeCloseTo(-left.outgoing.x, 5);
  expect(right.effectiveMass).toBeLessThan(clean.effectiveMass);
  expect(right.outgoing.length()).toBeLessThan(clean.outgoing.length());
  const spun = play(0, 150);
  expect(spun.outgoing.x).toBeLessThan(0);
  expect(spun.rotation.y).toBeLessThan(150);
  expect(
    spun.outgoing
      .clone()
      .sub(incoming)
      .multiplyScalar(blade.mass)
      .distanceTo(spun.impulse),
  ).toBeLessThan(1e-8);
  expect(spun.rotation.y - 150).toBeCloseTo(
    spun.impulse.x / (0.4 * blade.mass * blade.radius),
    3,
  );
});
it("retains impact position and orientation in a saved replay and never hits on a leave", () => {
  const d = deliver(squad(1)[7], 0, 0, 0, 0, 1, false, 0, undefined, 0, 4);
  const hit = (delay: number) =>
    contact(d, squad(0)[0], 1, "Lofted drive", 0, 0, delay);
  const c = hit(0);
  const copy = JSON.parse(JSON.stringify(c));
  expect(bladeFrame(copy.track, copy.ball.time)).toEqual(
    bladeFrame(c.track!, c.ball.time),
  );
  const s = separation(copy.track, c.ball.time, ballCentre(d, c.ball.time));
  expect(Math.abs(s.gap)).toBeLessThan(0.000003);
  expect(s.point.toArray()).toEqual(c.collision!.point);
  expect(hit(1)).toMatchObject({
    miss: true,
    track: null,
    collision: null,
    exitSpeed: 0,
  });
});
it("starts downward deflections at the blade and reaches the pitch before rolling", () => {
  const path = strike(18, -0.24, 0.92, [0.15, -9.4]);
  expect(travelAt(path, 0)).toEqual({ distance: 0, height: 0.92 });
  expect(path.airborne).toBeGreaterThan(0);
  expect(travelAt(path, path.airborne).height).toBeCloseTo(0, 8);
  expect(travelAt(path, path.airborne + 0.1).distance).toBeGreaterThan(
    path.carry,
  );
});
