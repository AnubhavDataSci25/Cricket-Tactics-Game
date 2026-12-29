import { test, expect } from "vitest";
import {
  runUpMs,
  flightMsFor,
  bowlTarget,
  timingQuality,
  meterPosition,
} from "./tempo";
import { capture, type Clip } from "./capture";

test.each([0, 1, 2])(
  "speeds marker travel by ten percent around the ideal press at level %i",
  (level) => {
    const oldTravel = 10 * (1 + 0.26 * level);
    expect(meterPosition(0.93, level)).toBeCloseTo(50 - oldTravel * 1.1);
    expect(meterPosition(1.07, level)).toBeCloseTo(50 + oldTravel * 1.1);
    expect(timingQuality(1, level)).toBe(1);
  },
);
test("batting and bowling targets arrive one eighth sooner with a shorter green window", () => {
  for (const seconds of [0.46, 0.72, 0.97]) {
    const previous = 720 + 1280 * seconds;
    const current = runUpMs(true) + flightMsFor(seconds);
    expect(current).toBeCloseTo(previous * 0.875);
    expect(timingQuality(1 + 65 / current)).toBeLessThan(
      timingQuality(1 + 65 / previous),
    );
  }
  expect(Math.abs(bowlTarget - 1220 * 0.875)).toBeLessThan(1);
  expect(runUpMs(false) - bowlTarget).toBeGreaterThan(150);
  expect(meterPosition(1)).toBe(50);
  expect(timingQuality(1)).toBe(1);
  expect(timingQuality(-1)).toBe(0);
});
test.each<Clip>(["swing", "pitch", "run", "pickup", "catch"])(
  "%s motion track has finite changing joint positions",
  (name) => {
    const start = capture(name, 0);
    const middle = capture(name, 0.5);
    expect(middle.joint(2, 1).distanceTo(start.joint(2, 1))).toBeGreaterThan(
      0.04,
    );
    for (let i = 0; i <= 100; i++) {
      const pose = capture(name, i / 100);
      expect(pose.height).toBeGreaterThan(0.35);
      for (let limb = 0; limb < 5; limb++)
        for (const side of [-1, 1])
          expect(pose.joint(limb, side).length()).toBeLessThan(1.45);
    }
  },
);
