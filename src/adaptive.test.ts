import { expect, it } from "vitest";
import { innings, score, squad } from "./engine";
import { contact } from "./contact";
import { deliver } from "./physics";
import { recordDelivery } from "./matchStats";
import { batPlan, delivery, type Match, type Read } from "./tactics";
import {
  adjustRelease,
  battingHabit,
  bowlingHabit,
  confidence,
  learn,
  memorySize,
  newMemory,
  pressure,
  readMatch,
  rhythm,
} from "./adaptive";
import { preset } from "./field";
import { simulate } from "./simulation";

const s = innings(),
  bat = squad(0)[0],
  bowler = squad(1)[7];
const m: Match = { f: 5, s, bat, level: 1, history: [], target: 0 };
const flight = deliver(bowler, 0, 0, 0, 0, 0.96, false, 0);
const d = recordDelivery(s, score(s, { runs: 0 }), flight, { runs: 0 });
const clean = {
  ...contact(flight, bat, 0, "Cover drive", 0, 0, 0),
  miss: false,
  edge: false,
  label: "Sweet spot",
  late: 0,
};
const stroke: Read = {
  striker: 0,
  angle: 1,
  travel: 76,
  mode: 0,
  line: 0,
  variation: 0,
  stop: -1,
  wicket: false,
  runs: 4,
  boundary: true,
  contact: clean,
  delivery: { ...d, total: 4 },
};
const miss: Read = {
  ...stroke,
  runs: 0,
  boundary: false,
  travel: 0,
  contact: { ...clean, miss: true, label: "Miss" },
  delivery: d,
};

it("separates roles, excludes Club and retains only recent swings", () => {
  const empty = newMemory();
  expect(learn(empty, stroke, true, 0, false)).toBe(empty);
  expect(learn(empty, { ...stroke, delivery: undefined }, true, 2, false)).toBe(
    empty,
  );
  expect(readMatch({ ...m, level: 0 }, 7, empty, true)).toBeUndefined();
  let memory = empty;
  for (let i = 0; i < 20; i++) memory = learn(memory, stroke, true, 2, false);
  expect(memory.batting).toHaveLength(memorySize);
  expect(memory.bowling).toHaveLength(0);
  expect(battingHabit(memory.batting, 2).side).toBe(1);
  for (let i = 0; i < 7; i++)
    memory = learn(memory, { ...stroke, angle: -1 }, true, 2, false);
  expect(battingHabit(memory.batting, 2).side).toBe(-1);
  expect(empty).toEqual(newMemory());
});

it("Expert counters repeated early off-side strokes sooner, with room for surprise", () => {
  let memory = newMemory();
  for (let i = 0; i < 3; i++)
    memory = learn(
      memory,
      { ...stroke, contact: { ...clean, late: -0.08 } },
      true,
      2,
      false,
    );
  expect(battingHabit(memory.batting, 1).note).toBe("");
  const expert = { ...m, level: 2 };
  const mind = readMatch(expert, 7, memory, true)!;
  expect(mind.batting).toMatchObject({ side: 1, timing: -1 });
  expect(delivery({ ...expert, mind }, bowler, () => 0.5)).toEqual({
    line: -3,
    variation: 3,
  });
  expect(delivery({ ...expert, mind }, bowler, () => 0.9)).toEqual({
    line: 0,
    variation: 0,
  });
});

it("learns a short then yorker sequence and can be wrong-footed", () => {
  let memory = newMemory();
  for (const length of [8, 1, 8, 1, 8])
    memory = learn(
      memory,
      { ...miss, delivery: { ...d, length, x: 0 } },
      false,
      2,
      false,
    );
  const expert = { ...m, level: 2, history: [miss] };
  const mind = readMatch(expert, 7, memory, false)!;
  expect(mind.bowling?.zone).toBe("Yorker");
  expect(
    readMatch({ ...expert, s: { ...s, reset: true } }, 7, memory, false)
      ?.bowling?.zone,
  ).not.toBe("Yorker");
  const plan = (length: number, line = 0) =>
    batPlan(
      { ...expert, mind },
      preset(1, true).points,
      bowler,
      line,
      0,
      () => 0.5,
      deliver(bowler, 0, line, 0, 0, 1, false, 0, undefined, 0, length),
    );
  expect(plan(1).anticipation).toBeLessThan(1);
  expect(plan(1, 7).anticipation).toBeGreaterThan(1);
  expect(plan(8).anticipation).toBeGreaterThan(1);
  expect(plan(8).expectedLength).toBe("Yorker");
  expect(
    bowlingHabit(
      memory.bowling.map((p) => ({ ...p, start: true })),
      2,
    ).zone,
  ).not.toBe("Yorker");
});

it("keeps confidence and rhythm personal and uses the official bowler wicket", () => {
  const cleanBowled = { runs: 0, out: "Bowled" };
  const runout = { runs: 0, out: "Run out" };
  const bowl = (ball: typeof runout) => ({
    ...miss,
    wicket: true,
    delivery: recordDelivery(s, score(s, ball), flight, ball),
  });
  expect(confidence([stroke, stroke], 0)).toBeGreaterThan(50);
  expect(confidence([miss, miss], 0)).toBeLessThan(50);
  expect(confidence([miss, miss], 1)).toBe(50);
  expect(rhythm([miss, miss], 7)).toBeGreaterThan(50);
  expect(rhythm([stroke, stroke], 7)).toBeLessThan(50);
  expect(rhythm([stroke, stroke], 8)).toBe(50);
  expect(rhythm([bowl(cleanBowled)], 7)).toBeGreaterThan(
    rhythm([bowl(runout)], 7),
  );
  const wide = {
    ...miss,
    delivery: { ...d, legal: false, extra: "Wd" as const },
  };
  expect(confidence([wide], 0)).toBe(50);
  expect(rhythm([wide], 7)).toBeLessThan(50);
});

it("pressure is side-specific and changes control and timing within bounds", () => {
  const close = { ...m, target: 42, s: { ...s, runs: 40, balls: 29, w: 6 } };
  const stress = pressure(close);
  expect(stress.bat).toBeGreaterThan(65);
  expect(stress.bowl).toBeGreaterThan(50);
  expect(pressure({ ...close, target: 46 }).bat).toBeGreaterThan(stress.bat);
  expect(pressure({ ...close, target: 41 }).bowl).toBeGreaterThan(stress.bowl);
  const mind = readMatch(close, 7, newMemory(), true)!;
  expect(mind.timing).toBeGreaterThan(1);
  expect(adjustRelease(0.9, mind)).toBeLessThan(0.9);
  expect(adjustRelease(0, mind)).toBe(0);
  const hit = (match: Match) =>
    simulate(
      { ...match, mind: readMatch(match, 7, newMemory(), true) },
      bowler,
      true,
      1,
      1,
      0,
      0,
      preset(1, true).points,
      0,
      0,
      () => 0.65,
      undefined,
      flight,
      "Auto",
      -0.045,
    );
  expect(hit(close).speed).toBeLessThan(hit(m).speed);
  expect(hit({ ...m, history: [stroke, stroke] }).speed).toBeGreaterThan(
    hit(m).speed,
  );
});
