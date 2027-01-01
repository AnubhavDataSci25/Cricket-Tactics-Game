import { expect, it } from "vitest";
import { squad } from "./engine";
import { contact, choices, selectStroke, shotTargets } from "./contact";
import { atDepth, deliver, freshPitch, scuff, wearLevel } from "./physics";

const batter = squad(0)[0],
  team = squad(1),
  pacer = team[7],
  spinner = team[6];
const yorker = deliver(pacer, 1, 0, 0, 0, 1, false, 0);
const hit = (step: number, delay = 0) =>
  contact(yorker, batter, 0, "Straight drive", 0, step, delay);
it.each([0, 1])(
  "plays seven distinct sectors off a good ball in mode %i",
  (mode) => {
    const d = deliver(pacer, 0, 0, 0, 0, 1, false, 0, undefined, 0, 4);
    const sectors = [-2.36, -1.48, -0.91, 0, 0.81, 1.48, 2.36];
    for (const [i, target] of shotTargets.slice(1).entries()) {
      const shot = target[mode + 1];
      expect(selectStroke(d, mode, 0, shot, true)).toBe(shot);
      const c = contact(d, batter, mode, shot, 0, 0, 0);
      expect(c.miss || c.edge, shot).toBe(false);
      expect(Math.abs(c.angle - sectors[i]), shot).toBeLessThan(0.38);
    }
  },
);
it("uses the ball relative to the stance and varies consecutive straight drives", () => {
  const ball = (line: number) =>
    deliver(pacer, 0, line, 0, 0, 1, false, 0, undefined, 0, 4);
  expect(selectStroke(ball(7), 1, 0, "Auto")).toBe("Inside-out drive");
  expect(selectStroke(ball(-7), 1, 0, "Auto")).toBe("Pick-up shot");
  const d = ball(0);
  const offset = (atDepth(d, 0).x - 0.08) * 29;
  expect(selectStroke(d, 1, offset, "Auto")).toBe("Lofted drive");
  expect(selectStroke(d, 1, offset, "Auto", true)).toBe("Inside-out drive");
  expect(selectStroke(d, 0, offset, "Auto", true)).toBe("Cover drive");
  expect(selectStroke(d, 1, offset, "Lofted drive", true)).toBe("Lofted drive");
});
it("uses blade geometry for a middle, glancing edge and a miss", () => {
  const good = hit(0),
    edge = hit(-6, -0.14),
    miss = hit(-6, -0.22);
  expect(good.label).toBe("Sweet spot");
  expect(hit(-6, -0.08).label).toBe("Toe");
  expect(edge.label).toBe("Inside edge");
  expect(edge.exitSpeed).toBeLessThan(good.exitSpeed);
  expect(miss.miss).toBe(true);
  expect(miss.exitSpeed).toBe(0);
});
it("front foot meets a yorker earlier and transfers more energy", () => {
  const front = hit(-6),
    back = hit(6);
  expect(front.ball.time).toBeLessThan(back.ball.time);
  expect(front.exitSpeed).toBeGreaterThan(back.exitSpeed);
  expect(contact(yorker, batter, 0, "Pull", 0, 6, 0).miss).toBe(true);
});
it("manual selection respects the mode and reverses sweep direction", () => {
  const d = deliver(spinner, 0, 0, 2, 0, 0.95, false, 0);
  expect(selectStroke(d, 0, 0, "Late cut")).toBe("Late cut");
  expect(selectStroke(d, 2, 0, "Late cut")).toBe("Forward defence");
  const play = (shot: string) => contact(d, batter, 0, shot, 0, -6, 0);
  expect(play("Sweep").angle).toBeLessThan(0);
  expect(play("Reverse sweep").angle).toBeGreaterThan(0);
  for (const [mode, opts] of choices.entries())
    for (const option of opts) {
      const c = contact(
        d,
        batter,
        mode,
        selectStroke(d, mode, 0, option),
        0,
        0,
        0,
      );
      expect(Number.isFinite(c.exitSpeed)).toBe(true);
    }
});
it("keeps rough patches through an innings change with a fresh ball", () => {
  const fresh = freshPitch();
  const ball = (wear: number[], end = 0) =>
    deliver(spinner, 3, 0, 2, 0, 0.9, false, 0.1, wear, end);
  const first = ball(fresh);
  let wear = fresh;
  for (let i = 0; i < 20; i++) wear = scuff(wear, ball(wear));
  const worn = ball(wear);
  expect(worn.rough).toBeGreaterThan(0.5);
  expect(wearLevel(wear, 0)).toBeGreaterThan(wearLevel(wear, 1));
  expect(wearLevel(fresh, 0)).toBe(0);
  expect(worn.swing).toBe(first.swing);
  expect(worn.breakAngle).toBeGreaterThan(first.breakAngle);
  expect(worn.outgoing).toBeLessThan(first.outgoing);
  expect(atDepth(worn, 0).height).not.toBeCloseTo(atDepth(first, 0).height, 3);
});
it("tracks lanes in physical coordinates when the batter changes hands", () => {
  const right = deliver(spinner, 0, 6, 2, 0, 1, false, 0);
  const left = deliver(spinner, 0, -6, 2, 0, 1, true, 0);
  expect(right.cell).toBe(left.cell);
  expect(deliver(spinner, 0, 6, 2, 6, 1, false, 0).cell).toBe(right.cell + 9);
});
