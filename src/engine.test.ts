import { expect, it } from "vitest";
import { score, innings, eligible, squad, finished } from "./engine";
for (const f of [2, 5, 10] as const)
  it("limits " + f, () => {
    let s = innings();
    for (let i = 0; i < f; i++) {
      const ids = eligible(s, squad(0).slice(0, 11), f);
      expect(ids).not.toContain(s.previous);
      s.bowler = ids[0];
      for (let j = 0; j < 6; j++) {
        expect(finished(s, f)).toBe(false);
        s = score(s, { runs: j === 0 ? 1 : 0 });
      }
      expect(s.over.length).toBe(6);
      expect(s.striker).toBe(0);
    }
    expect(finished(s, f)).toBe(true);
    expect(Math.max(...s.bowl.map((b) => b.balls))).toBe(f === 10 ? 12 : 6);
  });
it("extras and free hit", () => {
  let s = score(innings(), { runs: 4, extra: "Nb" });
  s = score(s, { runs: 0, extra: "Wd" });
  expect(s.free).toBe(true);
  expect(s.balls).toBe(0);
  s = score(s, { runs: 0, out: "Caught" });
  expect(s.w).toBe(0);
  expect(s.free).toBe(false);
  s = score(s, { runs: 1, extra: "Lb" });
  expect(s.bowl[7].runs).toBe(6);
  expect(s.bat[0].runs).toBe(4);
  expect(finished(s, 2, 7)).toBe(true);
});
it("all out", () => {
  let s = innings();
  for (let i = 0; i < 10; i++) s = score(s, { runs: 0, out: "Run out" });
  expect(finished(s, 5)).toBe(true);
  expect(s.bowl[7].w).toBe(0);
});
