import { expect, it } from "vitest";
import { innings, squad } from "./engine";
import {
  intercept,
  invalid,
  names,
  preset,
  bestGap,
  type Point,
} from "./field";
import { batPlan, delivery, pickBowler, setField, type Match } from "./tactics";
import { simulate } from "./simulation";
const team = squad(1).slice(0, 11);
const match: Match = {
  s: innings(),
  f: 5,
  bat: squad(0)[0],
  target: 0,
  level: 2,
  history: [],
};
const repeat = {
  striker: 0,
  line: 6,
  angle: 0.35,
  mode: 0,
  variation: 0,
  runs: 4,
  wicket: false,
  stop: -1,
};
for (const pp of [true, false])
  names.forEach((n, i) =>
    it(n + " pp=" + pp, () =>
      expect(invalid(preset(i, pp).points, pp)).toBe(""),
    ),
  );
it("checks field limits and keeper", () => {
  const p = preset(1, false).points;
  expect(invalid(p, true)).toMatch(/Powerplay/);
  p[9] = [12, 5];
  expect(invalid(p, false)).toMatch(/keeper/);
  p[9] = [0, -22];
  p[3] = [-12, -30];
  p[2] = [-23, -17];
  expect(invalid(p, false)).toMatch(/behind square/);
});
it("moving a fielder stops the same boundary", () => {
  const p = preset(1, true).points;
  const drive = () =>
    simulate(
      match,
      team[7],
      true,
      1,
      0,
      0,
      0,
      p,
      1,
      0,
      () => 0.58,
      undefined,
      undefined,
      "Straight drive",
      0,
      false,
      { power: 100 },
    );
  expect(drive().ball.runs).toBe(4);
  p[2] = [1, 25];
  expect(invalid(p, true)).toBe("");
  expect(drive().read.stop).toBe(2);
  expect(drive().ball.runs).toBeLessThan(4);
});
it("loft clears close cover but can be caught at landing", () => {
  const pts: Point[] = [
    [0, 10],
    [0, 45],
  ];
  expect(intercept(pts, 0, 27, 55, 80, true)).toMatchObject({
    index: 1,
    caught: true,
  });
});
it("targets the opposite gap when coverage mirrors", () => {
  const pts: Point[] = [
    [12, 8],
    [16, -9],
    [2, 27],
  ];
  expect(bestGap(pts, 0, false)).toBeLessThan(0);
  expect(
    bestGap(
      pts.map(([x, y]) => [-x, y]),
      0,
      false,
    ),
  ).toBeGreaterThan(0);
});
it("adapts to repeat scoring and changes line after a boundary", () => {
  const m = { ...match, history: [repeat, repeat] };
  const plan = setField(m, team[7]);
  expect(plan.reason).toContain("moved");
  expect(invalid(plan.field.points, true)).toBe("");
  expect(delivery(m, team[7], () => 0.6).line).toBe(-6);
});
it("selects spin against a weak spin player", () => {
  const equal = team.map((p) => ({ ...p, bowl: 80 }));
  expect(pickBowler([7, 8], equal, match)).toBe(8);
});
it("increases risk in a tough chase and reads repetition", () => {
  const plan = (target: number) =>
    batPlan(
      {
        ...match,
        s: { ...match.s, balls: 2 },
        target,
        history: [repeat, repeat],
      },
      preset(1, true).points,
      team[7],
      6,
      0,
      () => 0.5,
    );
  expect(plan(16).mode).toBe(0);
  expect(plan(72)).toMatchObject({ mode: 1, predictable: true });
});
