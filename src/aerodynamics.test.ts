import { expect, it } from "vitest";
import { Quaternion } from "three";
import { squad } from "./engine";
import { bowlingPose, seamFrame } from "./bowlingMotion";
import { shotBoundary, radius } from "./field";
import {
  acceleration,
  airborne,
  flightRotation,
  flightSpin,
  gravity,
  radius as ballRadius,
  spinLength,
  trace,
  type Air,
  type Triple,
} from "./aerodynamics";
import {
  deliver,
  atDepth,
  sample,
  strike,
  timeTo,
  shotSample,
  shotRotation,
} from "./physics";

const pace = squad(1)[7],
  spin = squad(1)[8];
const air: Air = {
  cd: 0.43,
  damping: 0.1,
  density: 1.2,
  roughness: 0,
  seam: 0,
  sideForce: 0,
};
const rest: Triple = [0, 0, 0];

it("recovers the vacuum parabola and quadratic, density-dependent drag", () => {
  const a = trace(
    { ...air, density: 0 },
    {
      start: { x: 0, y: 2, z: 0, u: 0, v: 1, w: 30 },
      omega: [0, 140, 0],
      duration: 0.43,
    },
  );
  expect(a.last.x).toBe(0);
  expect(a.last.y).toBeCloseTo(2 + 0.43 - 0.5 * gravity * 0.43 ** 2, 9);
  expect(a.last.z).toBeCloseTo(30 * 0.43, 9);
  const drag = acceleration(air, rest, 0, 0, 0, 18)[2];
  expect(drag).toBeLessThan(0);
  expect(acceleration(air, rest, 0, 0, 0, 36)[2]).toBeCloseTo(drag * 4, 9);
  expect(
    acceleration({ ...air, density: 0.6 }, rest, 0, 0, 0, 18)[2],
  ).toBeCloseTo(drag * 0.5, 9);
});
it("topspin dips, backspin lifts and spin drift reverses with the axis", () => {
  const force = (x: number, y: number) =>
    acceleration(air, [x, y, 0], 0, 0, 0, 28);
  expect(force(120, 0)[1]).toBeLessThan(-gravity);
  expect(force(-120, 0)[1]).toBeGreaterThan(-gravity);
  expect(force(0, 120)[0]).toBeGreaterThan(0);
  expect(force(0, -120)[0]).toBeCloseTo(-force(0, 120)[0]);
  const [x, y, z] = acceleration(
    { ...air, cd: 0, seam: 0.2, sideForce: 0.6 },
    [120, 25, 40],
    0.2,
    2,
    -4,
    30,
  );
  expect(2 * x - 4 * (y + gravity) + 30 * z).toBeCloseTo(0, 8);
});
it("reverses fast swing on a worn ball while slower stock deliveries retain conventional swing", () => {
  const fast = (age: number, v = 5) => deliver(pace, v, 0, 0, age, 1, false, 0);
  expect(fast(0).swing).toBeGreaterThan(0.15);
  expect(fast(0, 4).swing).toBeLessThan(-0.15);
  expect(fast(48).swing).toBeLessThan(-0.1);
  expect(fast(48, 4).swing).toBeGreaterThan(0.1);
  expect(fast(48).flight.air.cd).toBeGreaterThan(fast(0).flight.air.cd);
  expect(fast(48, 3).flight.reverse).toBe(false);
  expect(fast(0, 6).breakAngle).toBeLessThan(0);
  expect(fast(0, 7).breakAngle).toBeGreaterThan(0);
});
it("keeps the selected landing point and reconstructs the exact trajectory after seeking or reloading", () => {
  for (const p of [pace, spin])
    for (const left of [true, false])
      for (const length of [0.65, 5, 9.1]) {
        const d = deliver(
          p,
          5,
          8,
          2,
          42,
          1,
          left,
          0.3,
          undefined,
          0,
          length,
          true,
        );
        const bounce = sample(d, d.bounceAt);
        expect(bounce.x).toBeCloseTo(8 / 24, 6);
        expect(bounce.height).toBe(0);
        expect(atDepth(d, -1.12).z).toBeCloseTo(d.span + 1.12, 6);
        const copy = JSON.parse(JSON.stringify(d));
        for (const fraction of [1, 0.53, 0, 0.21, 0.85]) {
          const t = d.seconds * fraction;
          const live = sample(d, t),
            replay = sample(copy, t);
          expect(replay.x).toBeCloseTo(live.x, 6);
          expect(replay.height).toBeCloseTo(live.height, 6);
          expect(replay.z).toBeCloseTo(live.z, 6);
        }
      }
});
it("shares angular velocity with the visible seam from release through the pitch impulse", () => {
  for (const p of [pace, spin])
    for (const left of [false, true]) {
      const d = deliver(p, 4, 0, 0, 0, 1, left, 0);
      const f = d.flight,
        t = d.bounceAt;
      const orientation = (s: number) =>
        flightRotation(f, s, d.side, new Quaternion());
      const release = seamFrame(
        d.action,
        bowlingPose(d.action, 0, false),
        0,
        new Quaternion(),
      );
      expect(orientation(0).angleTo(release)).toBeLessThan(1e-6);
      expect(orientation(t - 1e-7).angleTo(orientation(t + 1e-7))).toBeLessThan(
        0.0001,
      );
      expect(spinLength(flightSpin(f, t - 0.001))).toBeLessThan(
        spinLength(f.pre.omega),
      );
      expect(airborne(f, t - 1e-6).v).toBeLessThan(0);
      expect(airborne(f, t).v).toBeGreaterThan(0);
      for (const s of [t * 0.5, t + 0.01]) {
        const speed =
          orientation(s).angleTo(orientation(s + 0.00001)) / 0.00001;
        expect(speed).toBeCloseTo(spinLength(flightSpin(f, s)), 2);
      }
    }
});
it("carries bat spin into the curved catch, rope and rolling clocks", () => {
  const path = strike(40, 0.64, 1, [0, -10], 0, [45, 145, 0]);
  const rope = shotBoundary(path, 0);
  const crossing = shotSample(path, timeTo(path, rope));
  expect(crossing.position[0]).toBeLessThan(-1);
  expect(Math.hypot(...crossing.position)).toBeCloseTo(radius, 4);
  expect(path.carry).toBeLessThan(path.horizontal * path.airborne);
  for (const r of [0.1, 0.5, 0.9, 1]) {
    const dist = path.distance * r;
    expect(shotSample(path, timeTo(path, dist)).distance).toBeCloseTo(dist, 5);
  }
});
it("rolls the visible seam one radian per ball radius travelled then comes to rest", () => {
  const path = strike(25, 0.12, 0.5, [0, -10], 0.4, [54, 80, -30]);
  const t = path.airborne;
  const pose = (s: number) => shotRotation(path, s, -1, new Quaternion());
  const dt = 0.001;
  expect(pose(t).angleTo(pose(t + dt))).toBeCloseTo(
    (dt * (path.rollSpeed - 0.5 * path.friction * dt)) / ballRadius,
    7,
  );
  expect(pose(20).angleTo(pose(50))).toBeLessThan(1e-6);
});
it("produces more seam off grass, more turn on dry turf and less bounce on a flipper", () => {
  const seam = (surface: number) =>
    deliver(pace, 0, 0, surface, 0, 1, false, 0.5);
  const spinner = (v: number, surface: number) =>
    deliver(spin, v, 0, surface, 0, 1, false, 0, undefined, 0, 4.4);
  expect(seam(1).breakAngle).toBeGreaterThan(seam(2).breakAngle);
  expect(spinner(3, 2).breakAngle).toBeGreaterThan(spinner(3, 1).breakAngle);
  expect(spinner(6, 0).flight.skid).toBe(true);
  expect(atDepth(spinner(6, 0), 0).height).toBeLessThan(
    atDepth(spinner(4, 0), 0).height,
  );
});
