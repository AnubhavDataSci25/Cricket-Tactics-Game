import { expect, test } from "vitest";
import * as T from "three";
import { Runs } from "./live";
import { captureHighlight, sampleHighlight } from "./highlights";
import { directHighlight } from "./replayCamera";
import type { motion } from "./ground";

// Only the clock, path and return wicket are needed to sample the run-out cut.
function finishAt(end: number) {
  const runs = new Runs(3);
  runs.call(2);
  const state = {
    delivery: { seconds: 0.84 },
    contact: { miss: false },
    strikerName: "Striker",
    live: {
      runs,
      time: 4,
      ch: { deadline: 4, arm: { end: [0, end] }, player: { name: "Cover" } },
    },
    t: 2,
    sign: 1,
    showTarget: true,
  } as unknown as typeof motion;
  const clip = captureHighlight(state, { out: "Run out", runs: 0 }, true)!;
  runs.advance(6);
  return clip;
}

test.each([-10, 10])(
  "run-out replay breaks the bails at the correct end %i",
  (end) => {
    const h = finishAt(end);
    expect(h.shot.live!.runs.completed).toBe(0);
    const frame = sampleHighlight(h, 4300)!;
    expect(frame.cut).toBe("finish");
    expect(frame.motion.live!.time).toBeGreaterThan(4);
    const camera = new T.PerspectiveCamera(),
      ball = new T.Mesh();
    let struck = 0;
    directHighlight(frame, camera, ball, [], (age, side) => {
      if (age > 0) struck = side!;
    });
    expect(struck).toBe(-Math.sign(end));
    expect(Math.sign(camera.position.z)).toBe(struck);
    expect(h.shot.live!.time).toBe(4);
    expect(sampleHighlight(h, 4400)).toBeUndefined();
  },
);

test("the replay slows through contact and never changes the original delivery", () => {
  const h = finishAt(-10);
  const at = (ms: number) => sampleHighlight(h, ms)!.motion;
  expect(at(1581).progress).toBeCloseTo(1);
  expect(at(1631).follow - at(1531).follow).toBeLessThan(
    at(100).follow - at(0).follow,
  );
  expect(at(1581).live).toBeNull();
  expect(h.shot.t).toBe(2);
  expect(h.shot.showTarget).toBe(false);
});

test("a rejected dismissal or running four does not trigger a highlight", () => {
  const m = finishAt(10).shot;
  expect(
    captureHighlight(m, { out: "Caught", runs: 0 }, false),
  ).toBeUndefined();
  expect(captureHighlight(m, { runs: 4 }, false)).toBeUndefined();
});
