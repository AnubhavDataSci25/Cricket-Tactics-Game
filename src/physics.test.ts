import { expect, it } from "vitest";
import { squad } from "./engine";
import {
  deliver,
  sample,
  stroke,
  strike,
  timeTo,
  travelAt,
  surfaces,
  variations,
} from "./physics";
const team = squad(0),
  pace = team[7],
  spin = team[8];
for (const [index, pitch] of surfaces.entries()) {
  it("resolves all lengths continuously on " + pitch.name, () => {
    for (const player of [pace, spin])
      for (const variation of variations(player).keys())
        for (const noise of [-1, 0, 1]) {
          const d = deliver(player, variation, 0, index, 6, 0.8, false, noise);
          expect(sample(d, 0).height).toBeCloseTo(d.h);
          expect(sample(d, d.bounceAt).height).toBeCloseTo(0);
          expect(sample(d, d.bounceAt).z).toBeCloseTo(d.land);
          const before = sample(d, d.bounceAt - 0.00001),
            after = sample(d, d.bounceAt + 0.00001);
          expect(Math.abs(before.x - after.x)).toBeLessThan(0.001);
          expect(after.height).toBeGreaterThan(0);
          expect(d.outgoing).toBeLessThan(d.speed);
          expect(sample(d, d.seconds).z).toBeCloseTo(d.span);
        }
  });
}
it("swings opposite ways and loses movement with age", () => {
  const ball = (v: number, age = 0) => deliver(pace, v, 0, 0, age, 1, false, 0);
  const ins = ball(4),
    outs = ball(5);
  expect(sample(ins, ins.seconds).x).toBeLessThan(0);
  expect(sample(outs, outs.seconds).x).toBeGreaterThan(0);
  expect(ball(5, 40).swing).toBeLessThan(outs.swing);
});
it("models turn, drift and handedness", () => {
  const ball = (v: number, p: number, left = false) =>
    deliver(spin, v, 0, p, 10, 1, left, 0);
  const off = ball(0, 2),
    leg = ball(3, 2);
  expect(off.breakAngle).toBeLessThan(0);
  expect(leg.breakAngle).toBeGreaterThan(0);
  expect(leg.breakAngle).toBeGreaterThan(ball(3, 1).breakAngle);
  expect(ball(3, 2, true).breakAngle).toBeCloseTo(-leg.breakAngle);
  expect(stroke(off, 0, 0)).toBe("Sweep");
});
it("distinguishes a yorker, a bouncer and blocks", () => {
  const ball = (v: number) => deliver(pace, v, 0, 3, 0, 1, false, 0);
  const short = ball(2),
    full = ball(1);
  expect(sample(short, short.seconds).height).toBeGreaterThan(1.2);
  expect(sample(full, full.seconds).height).toBeLessThan(0.35);
  expect(stroke(short, 1, 0)).toBe("Hook");
  expect(stroke(full, 2, 0)).toBe("Forward defence");
  expect(stroke(short, 2, 0)).toBe("Back-foot block");
});
it("checks rolling distance against the interception clock", () => {
  for (const angle of [0.03, 0.12, 0.79]) {
    const path = strike(26, angle);
    for (const fraction of [0.1, 0.65, 0.9, 1]) {
      const distance = path.distance * fraction;
      expect(travelAt(path, timeTo(path, distance)).distance).toBeCloseTo(
        distance,
      );
    }
    expect(travelAt(path, 100).distance).toBeCloseTo(path.distance);
  }
});
