import { expect, it } from "vitest";
import { Quaternion } from "three";
import {
  bowlingPose,
  bowlingRoot,
  releaseSocket,
  seamFrame,
  type Action,
  spinNames,
} from "./bowlingMotion";
import { deliver, sample } from "./physics";
import { squad } from "./engine";
import { defaultLengthForVariation } from "./crease";
import { runUpMs } from "./tempo";

const pace: Action = { style: "Fast", arm: 1, variation: 0 };
const spin: Action = { style: "Spin", arm: 1, variation: 0 };
const pose = (a: Action, t: number) => bowlingPose(a, t, false);
it("accelerates through the approach and slows after the brace", () => {
  const speed = (t: number) =>
    (pose(pace, t + 0.001).z - pose(pace, t).z) * 1000;
  expect(speed(-1.23)).toBeCloseTo(0);
  expect(speed(-0.94)).toBeLessThan(speed(-0.63));
  expect(speed(-0.4)).toBeGreaterThan(6);
  expect(speed(0.41)).toBeLessThan(speed(0.05));
  expect(speed(0.7)).toBeLessThan(1);
  expect(pose(pace, -1.251).z).toBeLessThan(pose(spin, -1.251).z);
  const phases = [-1.25, -0.96, -0.29, -0.18, -0.045, 0.18].map(
    (t) => pose(pace, t).phase,
  );
  expect(phases).toEqual([
    "mark",
    "approach",
    "bound",
    "back",
    "brace",
    "recovery",
  ]);
  expect(
    Math.abs(pose({ ...pace, style: "Side-on" }, -0.16).yaw),
  ).toBeGreaterThan(Math.abs(pose({ ...pace, style: "Front-on" }, -0.16).yaw));
  expect(releaseSocket({ ...pace, style: "Sling" }).y).toBeLessThan(
    releaseSocket(pace).y - 0.15,
  );
});
it("keeps the seam continuous across the release marker on both match clocks", () => {
  for (const arm of [-1, 1] as const)
    for (const batting of [true, false]) {
      for (const style of ["Fast", "Spin", "Sling"] as const) {
        const a = { arm, style, variation: 3 };
        const before = bowlingPose(a, -0.000001, batting);
        const now = bowlingPose(a, 0, batting);
        expect(before.held).toBe(true);
        expect(now.held).toBe(false);
        expect(
          bowlingRoot(a, now, 0.49).distanceTo(bowlingRoot(a, before, 0.49)),
        ).toBeLessThan(0.00001);
        const hand = seamFrame(a, before, 0, new Quaternion());
        const release = seamFrame(a, now, 0, new Quaternion());
        expect(hand.angleTo(release)).toBeLessThan(0.0001);
        expect(
          release.angleTo(seamFrame(a, now, 0.004, new Quaternion())),
        ).toBeGreaterThan(0.12);
        expect(bowlingPose(a, -runUpMs(batting) * 0.001, batting).phase).toBe(
          "mark",
        );
      }
    }
});
it("gives eight spin deliveries distinct wrist and finger actions while respecting the pitch target", () => {
  const shots = new Set<string>();
  for (const [v, name] of spinNames.entries()) {
    const action = { ...spin, variation: v };
    const b = pose(action, 0);
    const d = deliver(
      squad(0)[8],
      v,
      4,
      0,
      0,
      1,
      false,
      0,
      undefined,
      0,
      defaultLengthForVariation(true, v),
      true,
    );
    expect(d.name).toBe(name);
    expect(sample(d, d.bounceAt).x).toBeCloseTo(4 / 24, 6);
    expect(d.h).toBeCloseTo(releaseSocket(action).y - 0.043, 6);
    expect(pose(action, 0.05).curl).toBeLessThan(pose(action, -0.03).curl);
    shots.add([b.twist, b.digit, b.seam, b.spinRate].join());
  }
  expect(shots.size).toBe(8);
  expect(pose(spin, 0.13).feet[0].yaw).toBeGreaterThan(
    pose(pace, 0.13).feet[0].yaw,
  );
});
