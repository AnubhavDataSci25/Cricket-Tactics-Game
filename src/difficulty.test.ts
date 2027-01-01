import { expect, it } from "vitest";
import { innings, squad } from "./engine";
import { deliver } from "./physics";
import { preset } from "./field";
import { simulate } from "./simulation";
import { batPlan, delivery, type Match, type Read } from "./tactics";
import { meterPosition, timingQuality } from "./tempo";
import { recordDelivery } from "./matchStats";

const bowler = squad(1)[7],
  bat = squad(0)[0];
const field = preset(1, true).points;
const base: Match = {
  s: innings(),
  f: 5,
  target: 0,
  level: 1,
  history: [],
  bat,
};
const flight = deliver(bowler, 0, 0, 0, 0, 0.95, false, 0);
const stock: Read = {
  striker: 0,
  line: 0,
  angle: 0.4,
  variation: 0,
  mode: 1,
  runs: 6,
  wicket: false,
  stop: -1,
  releaseKph: Math.round(flight.speed * 3.6),
  delivery: recordDelivery(base.s, { ...base.s, runs: 6, balls: 1 }, flight, {
    runs: 6,
  }),
};
const afterTwo: Match = {
  ...base,
  s: { ...base.s, balls: 2 },
  history: [stock, stock],
};

it("narrows batting timing around the same target and preserves defence", () => {
  const hit = (level: number, delay: number, mode = 1) =>
    simulate(
      { ...base, level },
      bowler,
      true,
      1,
      mode,
      0,
      0,
      field,
      0,
      0,
      () => 0.7,
      undefined,
      flight,
      "Auto",
      delay,
    );
  for (const level of [1, 2]) {
    expect(meterPosition(1, level)).toBe(50);
    expect(meterPosition(0.97, level)).toBeLessThan(
      meterPosition(0.97, level - 1),
    );
    expect(timingQuality(0.97, level)).toBeLessThan(
      timingQuality(0.97, level - 1),
    );
    expect(hit(level, 0).speed).toBe(hit(0, 0).speed);
    expect(hit(level, 0.065, 2).speed).toBe(hit(0, 0.065, 2).speed);
    const early = hit(level, -0.035);
    expect(early.read.contact).toMatchObject({ edge: false, miss: false });
    expect(early.speed).toBeLessThan(hit(level - 1, -0.035).speed);
  }
  // At 45 ms early the same harder swing now clips the inside edge.
  expect(hit(2, -0.045).read.contact.label).toBe("Inside edge");
  expect(hit(1, -0.045).read.contact.edge).toBe(false);
});

it("counters consecutive lofts per batter, with Expert responding more often", () => {
  const count = (level: number) =>
    Array.from({ length: 100 }, (_, i) => {
      const rolls = [0.5, i / 100, 0.25];
      return delivery(
        { ...afterTwo, level },
        bowler,
        () => rolls.shift() ?? 0.5,
      );
    }).filter((d) => d.variation === 1 && d.line === 0).length;
  expect(count(2)).toBeGreaterThan(count(1));
  expect(count(1)).toBeGreaterThan(50);
  const fresh = { ...afterTwo, s: { ...afterTwo.s, striker: 1, other: 0 } };
  expect(delivery(fresh, bowler, () => 0.5).variation).toBe(0);
});

it("recognises a disguised change of length even with the same delivery type and line", () => {
  const plan = (level: number, length: number, accuracy: number) =>
    batPlan({ ...afterTwo, level }, field, bowler, 0, 0, () => 0.56, {
      ...flight,
      length,
      accuracy,
    });
  expect(plan(1, flight.length, 0.95)).toMatchObject({
    predictable: true,
    surprise: 0,
  });
  expect(plan(2, flight.length, 0.95)).toMatchObject({ mode: 1, punish: true });
  expect(plan(1, 1, 0.95)).toMatchObject({ predictable: false, surprise: 1 });
  expect(plan(1, 1, 0.5)).toMatchObject({ surprise: 0, punish: true });
  expect(plan(0, 1, 0.95)).toMatchObject({ surprise: 0, punish: false });
});

it("rewards a well-released yorker after two stock balls without bypassing free hits", () => {
  const yorker = deliver(bowler, 1, 0, 0, 2, 0.98, false, 0, undefined, 0, 1);
  function dismissals(level: number, free: boolean) {
    let wickets = 0;
    for (let i = 0; i < 100; i++) {
      const rolls = [0.7, 0.5, 0.5, 0.5, 0.5, (i + 0.5) / 100];
      const play = simulate(
        { ...afterTwo, level, s: { ...afterTwo.s, free } },
        bowler,
        false,
        1,
        0,
        0,
        0,
        field,
        1,
        0,
        () => rolls.shift() ?? 0.5,
        undefined,
        yorker,
      );
      if (play.ball.out === "Bowled" || play.ball.out === "LBW") wickets++;
    }
    return wickets;
  }
  expect(dismissals(1, false)).toBeGreaterThan(dismissals(2, false));
  expect(dismissals(2, false)).toBeGreaterThan(0);
  expect(dismissals(1, true)).toBe(0);
});
