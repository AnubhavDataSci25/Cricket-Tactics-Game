import { expect, it } from "vitest";
import {
  STUMP_CLEAR_X,
  STUMP_CLEAR_Z,
  clampBatterOffset,
  clampPitchTarget,
  lengthZone,
  targetToWorld,
  worldToTarget,
} from "./crease";
import { deliver, freshPitch } from "./physics";
import { squad } from "./engine";

it("prevents the batter from touching or clipping the wickets", () => {
  for (const sign of [1, -1]) {
    for (let x = -14; x <= 14; x += 1) {
      for (let y = -10; y <= 10; y += 2) {
        const pos = clampBatterOffset(x, y, sign);
        expect(Number.isFinite(pos.worldX)).toBe(true);
        expect(Number.isFinite(pos.worldZ)).toBe(true);
        if (Math.abs(pos.worldX) < STUMP_CLEAR_X) {
          expect(pos.worldZ).toBeLessThanOrEqual(STUMP_CLEAR_Z);
        }
      }
    }
  }
});

it("moves the batter forward when y is negative and back when positive", () => {
  const forward = clampBatterOffset(-4, -6, 1);
  const neutral = clampBatterOffset(-4, 0, 1);
  const back = clampBatterOffset(-4, 6, 1);
  expect(forward.worldZ).toBeLessThan(neutral.worldZ);
  expect(neutral.worldZ).toBeLessThanOrEqual(back.worldZ);
});

it("round-trips pitch target coordinates and classifies length zones", () => {
  for (const sign of [1, -1]) {
    const world = targetToWorld(4.5, 5.2, sign);
    const back = worldToTarget(world.x, world.z, sign);
    expect(back.line).toBeCloseTo(4.5, 4);
    expect(back.length).toBeCloseTo(5.2, 4);
  }
  const clamped = clampPitchTarget(25, -5);
  expect(clamped.line).toBe(10);
  expect(clamped.length).toBe(0.65);

  expect(lengthZone(1.1).label).toBe("Yorker");
  expect(lengthZone(3.2).label).toBe("Full");
  expect(lengthZone(5.1).label).toBe("Good");
  expect(lengthZone(7.8).label).toBe("Short");
});

it("deliver() honors customLength when noise is zero", () => {
  const bowler = squad(1)[7];
  const d = deliver(bowler, 0, 2, 0, 0, 1, false, 0, freshPitch(), 0, 2.3);
  expect(d.length).toBeCloseTo(2.3, 4);
});
