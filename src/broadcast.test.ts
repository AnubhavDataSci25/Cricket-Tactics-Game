import { expect, test } from "vitest";
import { innings, score, squad, type Ball, type Inn } from "./engine";
import { batImpact, callFor, contextFor } from "./broadcast";
import type { Read } from "./tactics";
import type { Contact } from "./contact";

function call(ball: Ball, boundary = false, free = false, balls = 0) {
  const before = { ...innings(), free, balls };
  return callFor(ball, before, score(before, ball), boundary);
}

test("distinguish a boundary from runs between the wickets", () => {
  expect(call({ runs: 6 }, true)).toBe("six");
  expect(call({ runs: 4 }, true)).toBe("four");
  expect(call({ runs: 4 })).toBeUndefined();
});
test("honour extras and protected wickets", () => {
  expect(call({ runs: 0, extra: "Wd" })).toBe("wide");
  expect(call({ runs: 0, extra: "Nb", out: "Caught" })).toBe("noBall");
  expect(call({ runs: 0, out: "Caught" }, false, true)).toBe("dot");
  expect(call({ runs: 0, out: "Run out" }, false, true)).toBe("runOut");
});
test("choose the actual dismissal ahead of the over call", () => {
  expect(call({ runs: 0, out: "Bowled" }, false, false, 5)).toBe("bowled");
  expect(call({ runs: 0, out: "LBW" })).toBe("wicket");
  expect(call({ runs: 0, out: "Caught" })).toBe("caught");
  expect(call({ runs: 0 }, false, false, 5)).toBe("over");
  expect(call({ runs: 1 })).toBe("single");
  expect(call({ runs: 1, extra: "B" })).toBeUndefined();
});

function line(s: Inn, ball: Ball, target = 0, previous?: Partial<Read>) {
  return contextFor(
    {
      s,
      bat: squad(0)[0],
      f: 2,
      target,
      history: previous ? [previous as Read] : [],
      level: 1,
    },
    score(s, ball),
    ball,
    ball.runs >= 4,
  );
}
test("results take priority over the shot and personal milestones", () => {
  const s = { ...innings(), balls: 11, runs: 46 };
  expect(line(s, { runs: 4 }, 50)).toBe("won");
  expect(line(s, { runs: 0, out: "Bowled" }, 47)).toBe("tie");
  expect(line(s, { runs: 1 }, 49)).toBe("defended");
  expect(line(s, { runs: 0, extra: "Wd" }, 47)).toBe("won");
});
test("react to milestones, wickets and partnerships across overs", () => {
  const s = innings();
  expect(line(s, { runs: 0, out: "LBW" })).toBe("first");
  expect(
    line({ ...s, w: 1 }, { runs: 0, out: "Caught" }, 0, { wicket: true }),
  ).toBe("double");
  expect(line({ ...s, reset: true }, { runs: 6 }, 0, { boundary: true })).toBe(
    "consecutive",
  );
  expect(line({ ...s, runs: 49 }, { runs: 2 })).toBe("fifty");
  expect(line({ ...s, runs: 96 }, { runs: 6 })).toBe("hundred");
  s.bat[0].runs = 47;
  expect(line({ ...s, runs: 82 }, { runs: 4 })).toBe("personal");
});
test("chase tension only changes on a relevant ball", () => {
  const s = { ...innings(), balls: 10, runs: 20 };
  expect(line(s, { runs: 1 }, 22)).toBe("one");
  expect(line(s, { runs: 0 }, 26)).toBe("last");
  expect(line(s, { runs: 0, extra: "Nb" }, 26)).toBe("freeHit");
  expect(
    line({ ...s, balls: 11 }, { runs: 0, extra: "Wd" }, 26),
  ).toBeUndefined();
  expect(line({ ...s, balls: 7 }, { runs: 1 }, 22)).toBe("level");
});
test("distinguish dot streaks and a scoreless over", () => {
  const s = { ...innings(), balls: 2, over: ["0", "0"] };
  expect(line(s, { runs: 0 })).toBe("pressure");
  expect(
    line({ ...s, balls: 5, over: ["0", "0", "0", "0", "0"] }, { runs: 0 }),
  ).toBe("maiden");
  expect(
    line({ ...s, balls: 5, over: ["0", "0", "0", "1", "0"] }, { runs: 0 }),
  ).toBe("finalOver");
});
test("no willow sound on a miss, different timbres for edges and powerful strokes", () => {
  const c = { exitSpeed: 34, label: "Sweet spot" } as Contact;
  expect(batImpact(c)).toBe("crack");
  expect(batImpact({ ...c, exitSpeed: 12 })).toBe("drive");
  expect(batImpact({ ...c, edge: true })).toBe("edge");
  expect(batImpact({ ...c, miss: true })).toBeUndefined();
});
