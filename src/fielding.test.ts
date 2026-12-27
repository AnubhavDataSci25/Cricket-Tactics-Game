import { expect, it } from "vitest";
import { squad } from "./engine";
import { intercept, lineup, preset, type Point } from "./field";
import { chase, route, ballAt, runningTime, Runs, type Shot } from "./live";
import { available, workload, rested } from "./fitness";
const team = squad(0).slice(0, 11),
  players = lineup(team, 7),
  points = preset(1, true).points;
const shot: Shot = {
  inPlay: true,
  ball: { runs: 0 },
  dive: true,
  speed: 20,
  loft: false,
  dx: 0,
  dy: 1,
  read: {
    striker: 0,
    variation: 0,
    line: 0,
    angle: 0,
    runs: 0,
    wicket: false,
    mode: 0,
    stop: 0,
    travel: 35,
  },
  reason: undefined,
};
it("uses a dive for marginal horizontal reach and needs time to recover", () => {
  const p = { ...team[0], speed: 60, reaction: 60 };
  const cover = (x: number) => intercept([[x, 25]], 0, 20, 5, 60, false, [p]);
  expect(cover(8).dive).toBe(false);
  expect(cover(11)).toMatchObject({ dive: true, index: 0 });
  expect(cover(13).index).toBe(-1);
  const field: Point[] = [[11, 25], ...points.slice(1)];
  const c = chase(shot, field, [p, ...players.slice(1)], () => 0.5);
  expect(c.pickup).toBeCloseTo(35 / 17.6);
  expect(c.release - c.pickup).toBeGreaterThan(1);
});
it("routes long throws through a reachable teammate and keeps short throws direct", () => {
  const from: Point = [60, 10];
  const field: Point[] = [from, [29, 10]];
  const pair = [{ ...team[0], arm: 55, throwing: 60 }, team[1]];
  expect(route(from, 0, 2, field, pair, () => 0.5).relay?.i).toBe(1);
  expect(route([25, 10], 0, 2, field, pair, () => 0.5).relay).toBeNull();
  expect(route(from, 0, 2, [from, [-50, 0]], pair, () => 0.5).relay).toBeNull();
});
it("samples both relay legs and the scoring deadline on one timeline", () => {
  const pair = [{ ...team[0], arm: 55, throwing: 60 }, team[1], team[2]];
  const c = chase(
    {
      ...shot,
      dive: false,
      read: { ...shot.read, angle: Math.PI / 2, travel: 60 },
    },
    [
      [60, -10],
      [29, -10],
      [24, -15],
    ],
    pair,
    () => 0.5,
  );
  expect(c.relay).toBeTruthy();
  expect(ballAt(c, c.relay!.receive, false).position).toEqual(c.relay!.point);
  expect(ballAt(c, c.deadline, false).position).toEqual(c.arm.end);
  expect(c.deadline).toBeCloseTo(c.relay!.release + c.arm.duration);
});
it("charges sprints and dives to the correct players and recovers on breaks", () => {
  const field: Point[] = [[11, 25], ...points.slice(1)];
  const ch = chase(shot, field, players, () => 0.5);
  const live = {
    ch,
    runs: new Runs(3),
    time: ch.deadline,
    loft: false,
    angle: 0,
  };
  const bat = squad(1);
  live.runs.call(0);
  live.runs.advance(3);
  const load = workload({}, team[7], bat[0], bat[1], live, false);
  expect(load[ch.player.name]).toBeGreaterThan(6);
  expect(load[bat[1].name]).toBeGreaterThan(0);
  expect(load[team[7].name]).toBeGreaterThan(0);
  expect(rested(load, 12)[team[7].name]).toBe(0);
  expect(
    workload(load, team[7], bat[0], bat[1], null, true)[ch.player.name],
  ).toBeLessThan(load[ch.player.name]);
});
it("affects running, bowling and fielding without changing base skills or eligibility", () => {
  const p = team[7],
    fatigued = available(p, { [p.name]: 65 });
  expect(fatigued.energy).toBe(35);
  for (const key of [
    "speed",
    "throwing",
    "agility",
    "reaction",
    "bowl",
    "arm",
  ] as const)
    expect(fatigued[key]).toBeLessThan(p[key]);
  expect(runningTime(fatigued, fatigued)).toBeGreaterThan(runningTime(p, p));
  expect(available(team[0], { [team[0].name]: 65 }).bowl).toBe(0);
  expect(available(p, {})).toEqual(p);
});
