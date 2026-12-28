import { describe, it, expect } from "vitest";
import { innings, squad, score, type Ball } from "./engine";
import { Runs, type Chase } from "./live";
import { batDistance, outAtCrease, runCheck, stumping } from "./thirdUmpire";
import { contact } from "./contact";
import { atDepth, deliver } from "./physics";
import { trackingTime, trackingPoint, edgeSignal } from "./replayClock";

const bat = squad(0)[0],
  keeper = squad(1)[2],
  bowler = squad(1)[8];
const d = deliver(bowler, 0, 2, 0, 0, 1, false, 0);
const miss = contact(d, bat, 0, "Straight drive", 0, -12, 1);
const start = innings();
function reviewed(deadline: number, end = -10) {
  const r = new Runs(3);
  const ball: Ball = { runs: 0 };
  const ch = {
    deadline,
    arm: { end: [0, end], direct: true, error: 0, duration: 0.6, recovery: 0 },
    point: [12, 14],
  } as Chase;
  r.call(0);
  r.advance(deadline);
  r.finish(ball, start, ch);
  return { ball, check: runCheck(r, ch, start, ball) };
}
describe("third umpire", () => {
  it("preserves the time of a completed run and shows tight safe calls", () => {
    const { ball, check } = reviewed(3.045);
    expect(ball).toEqual({ runs: 1 });
    expect(check!.margin).toBeCloseTo(-0.045);
    expect(batDistance(check!, 0)).toBeGreaterThan(0);
    expect(outAtCrease(check!)).toBe(false);
    expect(reviewed(3.25).check).toBeUndefined();
  });
  it("uses the actual runner and end on either side of crossing", () => {
    for (const t of [1.1, 2.95])
      for (const end of [10, -10]) {
        const { check, ball } = reviewed(t, end);
        expect(check!.end).toBe(end > 0 ? "Bowler" : "Striker");
        expect(check!.batter).toBe(ball.dismissed);
        expect(batDistance(check!, 0)).toBeLessThan(0);
        expect(outAtCrease(check!)).toBe(true);
      }
  });
  it("rules out stumpings on bat contact, no balls, free hits and a winning wide", () => {
    const play = (ball: Ball, free = false, target = 0, c = miss) =>
      stumping(d, c, bat, keeper, { ...start, free }, ball, target);
    expect(play({ runs: 0 })).toBeDefined();
    expect(play({ runs: 0, extra: "Nb" })).toBeUndefined();
    expect(play({ runs: 0 }, true)).toBeUndefined();
    expect(play({ runs: 0, extra: "Wd" }, false, 1)).toBeUndefined();
    expect(
      play({ runs: 0 }, false, 0, { ...miss, miss: false }),
    ).toBeUndefined();
  });
  it("credits a stumping on a wide without counting a legal ball", () => {
    const result = score(start, { runs: 0, extra: "Wd", out: "Stumped" });
    expect(result).toMatchObject({ balls: 0, w: 1, runs: 1 });
    expect(result.bowl[start.bowler].w).toBe(1);
    expect(score(start, { runs: 0, extra: "Nb", out: "Stumped" }).w).toBe(0);
  });
  it("gives fast footwork and slow glove transfers a genuine safe outcome", () => {
    const c = {
      ...miss,
      late: 0,
      ball: { ...miss.ball, x: 0.66, height: 0.69 },
    };
    const check = stumping(
      d,
      c,
      { ...bat, footwork: 95, running: 98 },
      { ...keeper, reaction: 63 },
      start,
      { runs: 0 },
      0,
    );
    expect(outAtCrease(check!)).toBe(false);
  });
  it("samples the bounce, impact and stump planes on the delivery timeline", () => {
    expect(trackingTime(d, miss, 1280)).toBeCloseTo(d.bounceAt);
    expect(trackingTime(d, miss, 2450)).toBeCloseTo(miss.ball.time);
    const pos = trackingPoint(d, trackingTime(d, miss, 3350));
    expect(pos.x).toBeCloseTo(atDepth(d, -1.12).x);
    expect(pos.z).toBeCloseTo(0);
  });
  it("synchronizes an edge transient and leaves a miss quiet", () => {
    const nick = { ...miss, miss: false, edge: true };
    expect(edgeSignal(nick, 0)).toBeGreaterThan(0.5);
    expect(Math.abs(edgeSignal(nick, -1))).toBeLessThan(0.05);
    expect(Math.abs(edgeSignal(miss, 0))).toBeLessThan(0.05);
  });
});
