import { expect, it } from "vitest";
import { score, innings, squad, type Ball } from "./engine";
import {
  Runs,
  throwPlan,
  chase,
  runningTime,
  autoCall,
  type Shot,
} from "./live";
import { lineup, preset, intercept, type Point } from "./field";
const team = squad(0).slice(0, 11),
  players = lineup(team, 7),
  points = preset(1, true).points;
const shot = (): Shot => ({
  inPlay: true,
  dive: false,
  ball: { runs: 0 },
  speed: 25,
  loft: false,
  dx: 0,
  dy: 0,
  reason: undefined,
  read: {
    angle: 0.2,
    travel: 46,
    stop: -1,
    runs: 0,
    striker: 0,
    mode: 0,
    line: 0,
    variation: 0,
    wicket: false,
  },
});
const base = chase(shot(), points, players, () => 0.5);
function resolve(r: Runs, deadline: number, end: number) {
  const ball: Ball = { runs: 0 };
  const s = innings();
  r.finish(ball, s, { ...base, deadline, arm: { ...base.arm, end: [0, end] } });
  return score(s, ball);
}
it("assigns the keeper, never duplicates the bowler", () => {
  expect(players[9].role).toBe("WK");
  expect(players).not.toContain(team[7]);
  expect(new Set(players).size).toBe(10);
});
it("lets fast defenders reach a shot others miss", () => {
  const p: Point[] = [[13, 25]];
  const cover = (n: number) =>
    intercept(p, 0, 20, 5, 60, false, [{ ...team[0], speed: n, reaction: n }]);
  expect(cover(95).index).toBe(0);
  expect(cover(60).index).toBe(-1);
});
it("uses the slower runner and permits a safe single with a cancelled second", () => {
  const r = new Runs(3);
  r.call(0);
  r.call(1);
  r.stop();
  expect(resolve(r, 4, 10)).toMatchObject({ runs: 1, w: 0, striker: 1 });
  expect(runningTime(team[0], team[1])).toBe(runningTime(team[1], team[0]));
});
it("credits completed runs before a run-out on the second", () => {
  const r = new Runs(3);
  r.call(0);
  r.call(0.2);
  const s = resolve(r, 5, 10);
  expect(s).toMatchObject({ runs: 1, w: 1, striker: 0, other: 2 });
  expect(s.bat[0].runs).toBe(1);
  expect(s.bat[1].out).toBe("Run out");
  expect(s.bowl[7].w).toBe(0);
});
it("breaks the correct wicket either side of crossing", () => {
  for (const [t, end, out] of [
    [1, -10, 0],
    [1, 10, 1],
    [2, -10, 1],
    [2, 10, 0],
  ]) {
    const r = new Runs(3);
    r.call(0);
    expect(resolve(r, t, end).bat[out].out).toBe("Run out");
  }
});
it("stops a chase at the winning run", () => {
  const r = new Runs(3, 1);
  r.call(0);
  r.call(0.2);
  expect(resolve(r, 5, 10)).toMatchObject({ runs: 1, w: 0 });
});
it("distinguishes direct hits and missed throws with recovery time", () => {
  const fast = throwPlan({ ...team[0], throwing: 98, arm: 95 }, [50, 10], 0.97);
  const loose = throwPlan(
    { ...team[0], throwing: 62, arm: 62 },
    [50, 10],
    0.97,
  );
  expect(fast.wide).toBe(false);
  expect(loose.wide).toBe(true);
  expect(loose.duration + loose.recovery).toBeGreaterThan(
    fast.duration + fast.recovery,
  );
  expect(throwPlan(team[0], [50, 10], 0.5).direct).toBe(true);
});
it("makes dropped catches playable", () => {
  const s = shot();
  s.ball.out = "Caught";
  const c = chase(s, points, players, () => 0.999);
  expect(c.drop).toBe(true);
  expect(s.ball.out).toBeUndefined();
  expect(c.release).toBeGreaterThan(base.release + 1);
});
it("AI declines a short return and takes a safe single", () => {
  const r = new Runs(3);
  autoCall(r, { ...base, arrival: 2 }, 0, 0);
  expect(r.start).toBe(Infinity);
  autoCall(r, { ...base, arrival: 4 }, 0, 0);
  expect(r.start).toBe(0);
});
it("no call scores a dot and catches override completed runs", () => {
  expect(resolve(new Runs(3), 5, -10).runs).toBe(0);
  const r = new Runs(3);
  r.call(0);
  r.advance(4);
  const b = { runs: 0, out: "Caught" };
  r.finish(b, innings(), { ...base, caught: true });
  expect(b.runs).toBe(0);
});
