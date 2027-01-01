import { expect, it } from "vitest";
import { strike, deliver } from "./physics";
import { contact } from "./contact";
import { squad } from "./engine";
import { boundary, radius } from "./field";
import {
  liveDistance,
  shotDistance,
  releaseKph,
  wagonShots,
} from "./shotMetrics";
import type { Read } from "./tactics";

const d = deliver(squad(0)[7], 0, 0, 0, 0, 1, false, 0);
const c = contact(d, squad(1)[0], 0, "Straight drive", 0, 0, 0);
const read: Read = {
  striker: 0,
  variation: 0,
  line: 0,
  angle: 0,
  runs: 1,
  travel: 22,
  wicket: false,
  mode: 0,
  stop: 1,
  contact: { ...c, miss: false },
};

it("converts release speed and counts distance only up to the stop", () => {
  expect(releaseKph(37.5)).toBe(135);
  const path = strike(30, 0.3);
  expect(liveDistance(path, -1, 22)).toBe(0);
  expect(liveDistance(path, 0.5, 22)).toBeLessThan(path.horizontal * 0.5);
  expect(liveDistance(path, 9, 22)).toBe(22);
});
it("omits byes, misses, and pad contacts from the wheel", () => {
  const bye = { ...read, contact: { ...c, miss: true }, travel: 55 };
  expect(shotDistance(bye)).toBeUndefined();
  expect(wagonShots([bye, { ...read, travel: 0 }, read])).toHaveLength(1);
});
it("displays projected six carry but plots the boundary from the crease", () => {
  for (const angle of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
    const [shot] = wagonShots([
      { ...read, angle, travel: boundary(angle), runs: 6, carry: 102 },
    ]);
    expect(shot.distance).toBe(102);
    expect(Math.hypot(shot.x, shot.y)).toBeCloseTo(radius);
    expect(shot.type).toBe("6");
  }
});
it("keeps leg and off separate and includes runs hit off a no-ball without its penalty", () => {
  const shots = wagonShots([
    read,
    { ...read, angle: -1, runs: 0 },
    { ...read, angle: 1, runs: 0, batRuns: 4 },
  ]);
  expect(shots.map((s) => s.side)).toEqual(["Straight", "Leg", "Off"]);
  expect(shots.map((s) => s.type)).toEqual(["1", "Dot", "4"]);
  expect(shots[0].y).toBe(-12);
  expect(shots[1].x).toBeLessThan(0);
  expect(shots[2].x).toBeGreaterThan(0);
});
