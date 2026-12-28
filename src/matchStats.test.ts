import { expect, it } from "vitest";
import { innings, score, squad, type Ball } from "./engine";
import { deliver, sample } from "./physics";
import {
  deliveries,
  partnerships,
  progression,
  recordDelivery,
  scoringZones,
} from "./matchStats";
import type { Read } from "./tactics";
import { contact } from "./contact";
const flight = deliver(squad(0)[7], 0, 0, 0, 0, 1, false, 0);
const hit = contact(flight, squad(1)[0], 0, "Straight drive", 0, 0, 0);
function match(balls: Ball[]) {
  let s = innings();
  const history: Read[] = balls.map((ball, i) => {
    const before = s;
    s = score(s, ball);
    return {
      striker: before.striker,
      delivery: recordDelivery(before, s, flight, ball),
      wicket: s.w > before.w,
      contact: { ...hit, miss: false },
      variation: 0,
      angle: (i * Math.PI) / 4,
      travel: 30,
      runs: ball.extra ? 0 : ball.runs,
      batRuns: !ball.extra || ball.extra === "Nb" ? ball.runs : 0,
      mode: 0,
      line: 0,
      stop: 0,
      boundary: ball.runs >= 4,
    };
  });
  return { history, s };
}
it("records actual bounce, and separates team runs and legal balls in both graphs", () => {
  const { history, s } = match([
    { runs: 4, extra: "Nb" },
    { runs: 2, extra: "Lb" },
    ...Array(5).fill({ runs: 1 }),
    { runs: 0, extra: "Wd" },
    { runs: 0, out: "Bowled" },
  ]);
  const { points, overs } = progression(history);
  expect(deliveries(history)[0].x).toBeCloseTo(
    sample(flight, flight.bounceAt).x,
  );
  expect(points[1]).toMatchObject({ score: 5, balls: 0 });
  expect(overs[0]).toMatchObject({ runs: 12, balls: 6 });
  expect(overs[1]).toMatchObject({ runs: 1, wickets: 1, balls: 7 });
  expect(points.at(-1)).toEqual({
    score: s.runs,
    balls: s.balls,
    wicket: true,
  });
});
it("separates stands at a non-striker run out, retains extras and follows strike", () => {
  const { history } = match([
    { runs: 0, extra: "Wd" },
    { runs: 1 },
    { runs: 2, out: "Run out", dismissed: 0 },
    { runs: 4, extra: "Nb" },
    { runs: 1, extra: "B" },
  ]);
  const stands = partnerships(history);
  expect(stands[0]).toMatchObject({
    runs: 4,
    balls: 2,
    extras: 1,
    ended: true,
    pair: [
      { id: 0, runs: 1 },
      { id: 1, runs: 2 },
    ],
  });
  expect(stands[1]).toMatchObject({
    runs: 6,
    balls: 1,
    extras: 2,
    ended: false,
    pair: [
      { id: 1, runs: 4, balls: 2 },
      { id: 2, runs: 0 },
    ],
  });
});
it("attributes eight directional sectors to bat runs only", () => {
  const { history } = match([
    { runs: 2, extra: "B" },
    { runs: 4, extra: "Nb" },
    { runs: 3 },
    { runs: 0 },
    { runs: 1 },
    { runs: 2 },
    { runs: 4 },
    { runs: 6 },
  ]);
  history[7].angle = -Math.PI / 4;
  const zones = scoringZones(history);
  expect(zones.map((z) => z.runs)).toEqual([0, 4, 3, 0, 1, 2, 4, 6]);
  expect(zones[7]).toMatchObject({ name: "Midwicket", boundaries: 1 });
});
it("does not invent delivery records in old saves", () => {
  const { history } = match([{ runs: 1 }]);
  delete history[0].delivery;
  expect(deliveries(history)).toEqual([]);
  expect(partnerships(history)).toEqual([]);
});
