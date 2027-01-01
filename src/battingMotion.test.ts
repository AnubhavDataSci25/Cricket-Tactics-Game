import { expect, it } from "vitest";
import { battingPose, strokes } from "./battingMotion";
import { shots, choices, contact, aimedShot, stockPower } from "./contact";
import { deliver, strike } from "./physics";
import { squad } from "./engine";
import { blade, ballCentre } from "./blade";
import { vec } from "./world";
import { tracks, sequence } from "./battingSequence";
const p = squad(0)[0];
const d = deliver(squad(1)[7], 0, 0, 0, 0, 1, false, 0, undefined, 0, 4);
it("leads with hips, transfers weight and delays the wrists for every clip", () => {
  expect(Object.keys(tracks).sort()).toEqual(Object.keys(strokes).sort());
  for (const name of Object.keys(strokes)) {
    const pressure = sequence(name, 0.7, -0.21, 0.115, 0.75, null);
    expect(pressure.foot).toBe(1);
    expect(Math.abs(pressure.hipLead)).toBeGreaterThan(0);
    expect(pressure.shoulders).toBe(0);
    const lag = sequence(name, 0.91, -0.056, 0.115, 0.75, null);
    expect(lag.hands).toBeGreaterThan(lag.release);
    const impact = sequence(name, 1, 0, 0.115, 0.75, null);
    expect(impact.release).toBeCloseTo(1);
    expect(impact.end).toBe(0);
    expect(sequence(name, 2, 0.85, 0.115, 0.75, null).settle).toBe(1);
  }
});
it("distinguishes a leave, duck, idle tap and defensive block", () => {
  const m = { ...stroke("Forward defence", 2), swingAt: -1 };
  const high = battingPose(
    {
      ...m,
      delivery: deliver(
        squad(1)[7],
        2,
        0,
        3,
        0,
        1,
        false,
        0,
        undefined,
        0,
        9.1,
      ),
    },
    9.76,
  );
  const low = battingPose(
    { ...m, delivery: deliver(squad(1)[7], 1, 0, 0, 0, 1, false, 0) },
    9.76,
  );
  expect(high.duck).toBeGreaterThan(0.8);
  expect(high.sink).toBeGreaterThan(low.sink);
  expect(low.leave).toBeGreaterThan(0.9);
  expect(low.through).toBe(0);
  const rest = { ...m, t: -1 };
  expect(battingPose(rest, 9.76, 0).grip.y).toBeLessThan(
    battingPose(rest, 9.76, 0.5).grip.y,
  );
  expect(
    battingPose(stroke("Forward defence", 2), 9.76).direction.y,
  ).toBeLessThan(-0.9);
});
it("reacts to the resolved edge after the contact marker", () => {
  const m = stroke("Flick", 0);
  const pose = (label: string, follow: number) =>
    battingPose(
      {
        ...m,
        follow,
        contact: { ...m.contact, miss: false, edge: true, label },
      },
      9.76,
    );
  expect(pose("Inside edge", 0.1).grip).toEqual(pose("Outside edge", 0.1).grip);
  expect(pose("Inside edge", 0.16).wrist).toBeGreaterThan(
    pose("Outside edge", 0.16).wrist,
  );
  expect(pose("Top edge", 0.16).grip.y).toBeGreaterThan(
    pose("Bottom edge", 0.16).grip.y,
  );
});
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
    const c = m.contact;
    const pose = battingPose({ ...m, follow: c.impactAt }, 9.76);
    const impact = c.collision!;
    const face = vec()
      .fromArray(impact.local)
      .add(vec(0, -blade.centre, 0))
      .applyQuaternion(pose.orientation)
      .add(pose.grip)
      .add(vec(-0.46, 0, 9.76));
    expect(face.distanceTo(ballCentre(d, c.ball.time)), name).toBeCloseTo(
      blade.radius,
      5,
    );
    expect(face.distanceTo(vec().fromArray(impact.point)), name).toBeLessThan(
      0.00001,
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
it("preserves stock power, increases carry, and deflects edges and keeps defence independent of power", () => {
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
  expect(
    contact(d, p, 1, "Lofted drive", 0, 0, 0, undefined, 0, {
      power: stockPower,
    }),
  ).toEqual(base);
  const carry = [0, 25, 50, 75, 100].map(
    (n) => strike(play(n).exitSpeed, play(n).elevation).carry,
  );
  for (let n = 1; n < carry.length; n++)
    expect(carry[n]).toBeGreaterThan(carry[n - 1]);
  expect(play(100, 2)).toEqual(play(0, 2));
  const edge = Array.from({ length: 32 }, (_, n) =>
    play(100, 1, (n - 16) / 100),
  ).find((hit) => hit.edge)!;
  expect(edge.collision!.restitution).toBeLessThan(base.collision!.restitution);
  expect(Math.abs(edge.angle - 0.25)).toBeGreaterThan(0.4);
  const soft = stroke("Lofted drive", 1, 10);
  const hard = stroke("Lofted drive", 1, 100);
  expect(battingPose({ ...soft, follow: 0.36 }, 9.76).grip.y).toBeLessThan(
    battingPose({ ...hard, follow: 0.36 }, 9.76).grip.y,
  );
});
