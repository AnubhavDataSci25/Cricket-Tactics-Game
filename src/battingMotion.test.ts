import { expect, it } from "vitest";
import { battingPose, strokes } from "./battingMotion";
import { shots, choices, contact, aimedShot, stockPower } from "./contact";
import { deliver, strike } from "./physics";
import { squad } from "./engine";
import { deliveryZ } from "./crease";
const p = squad(0)[0];
const d = deliver(squad(1)[7], 0, 0, 0, 0, 1, false, 0, undefined, 0, 4);
function stroke(shot: string, mode: number, power = stockPower) {
  return {
    shot,
    t: 1,
    follow: 0.115,
    swingAt: 0,
    progress: 1,
    contact: contact(d, p, mode, shot, 0, 0, 0, undefined, 0, { power }),
    x: 0,
    sign: 1,
    effort: power,
    battingMode: mode,
  };
}
it("gives every selectable shot a distinct motion with the toe above the turf", () => {
  const names = [...new Set(choices.flat())].filter((x) => x !== "Auto");
  expect(Object.keys(strokes).sort()).toEqual(names.sort());
  expect(Object.keys(shots).sort()).toEqual(names);
  const poses = new Set<string>();
  for (const name of names) {
    const m = stroke(
      name,
      choices.findIndex((group) => group.includes(name)),
    );
    const finish = battingPose({ ...m, follow: 0.37 }, 9.76);
    poses.add(JSON.stringify([finish.direction, finish.grip, finish.turn]));
    for (let n = 0; n < 48; n++) {
      const pose = battingPose(
        { ...m, progress: n / 23, follow: (n - 23) * 0.016 + 0.115 },
        9.76,
      );
      expect(pose.direction.length(), name).toBeCloseTo(1);
      expect(pose.grip.y + pose.direction.y * 0.75, name).toBeGreaterThan(0);
      expect(
        Number.isFinite(pose.grip.length() + pose.turn + pose.roll),
        name,
      ).toBe(true);
    }
  }
  expect(poses.size).toEqual(names.length);
});
it("aligns the blade face with the simulated impact before following through", () => {
  for (const name of [
    "Straight drive",
    "Cover drive",
    "Slog sweep",
    "Leg glance",
    "Ramp",
    "Square drive",
  ]) {
    const m = stroke(
      name,
      choices.findIndex((group) => group.includes(name)),
    );
    const pose = battingPose(m, 9.76);
    const face = pose.grip.clone().addScaledVector(pose.direction, 0.55);
    expect(face.x, name).toBeCloseTo(0.46 + m.contact.faceX);
    expect(face.y, name).toBeCloseTo(0.043 + m.contact.faceH);
    expect(face.z, name).toBeCloseTo(
      deliveryZ(m.contact.ball.z) - 9.76 + 0.062,
    );
    expect(battingPose({ ...m, follow: 0.37, swingAt: -1 }, 9.76).through).toBe(
      0,
    );
  }
});
it.each([0, 1])(
  "aims continuously through all 360 degrees in mode %i",
  (mode) => {
    for (let deg = -180; deg <= 180; deg += 5) {
      const direction = (deg * Math.PI) / 180;
      const shot = aimedShot(direction, mode, "Auto");
      const hit = contact(d, p, mode, shot, 0, 0, 0, undefined, 0, {
        power: 65,
        direction,
      });
      expect(hit.miss || hit.edge, shot).toBe(false);
      expect(Math.cos(hit.angle - direction)).toBeGreaterThan(0.95);
    }
  },
);
it("preserves stock power, increases carry, and keeps edges and defence independent of aim", () => {
  const play = (power: number, mode = 1, delay = 0) =>
    contact(
      d,
      p,
      mode,
      mode === 2 ? "Forward defence" : "Lofted drive",
      0,
      0,
      delay,
      undefined,
      0,
      { power, direction: 0.25 },
    );
  const base = contact(d, p, 1, "Lofted drive", 0, 0, 0);
  expect(play(75).exitSpeed).toBeCloseTo(base.exitSpeed);
  const carry = [0, 25, 50, 75, 100].map(
    (n) => strike(play(n).exitSpeed, play(n).elevation).carry,
  );
  for (let n = 1; n < carry.length; n++)
    expect(carry[n]).toBeGreaterThan(carry[n - 1]);
  expect(play(100, 2)).toEqual(play(0, 2));
  const edge = Array.from({ length: 32 }, (_, n) =>
    play(100, 1, (n - 16) / 100),
  ).find((hit) => hit.edge)!;
  expect(Math.abs(edge.angle)).toBeGreaterThan(2);
  const soft = stroke("Lofted drive", 1, 10);
  const hard = stroke("Lofted drive", 1, 100);
  expect(battingPose({ ...soft, follow: 0.36 }, 9.76).grip.y).toBeLessThan(
    battingPose({ ...hard, follow: 0.36 }, 9.76).grip.y,
  );
});
