import { describe, it, expect } from "vitest";
import { squad, innings } from "./engine";
import { contact } from "./contact";
import { simulate } from "./simulation";
import { atDepth, deliver, freshPitch, sample } from "./physics";
import { lbw, edgeCheck, resolveReview, newReviews } from "./review";

const bat = squad(0)[0],
  bowler = squad(1)[7];
describe("wicket tracking", () => {
  it("checks pitching, shot attempt, impact, bat first and wicket height", () => {
    expect(lbw(-0.13, 0, 0, 0.5, true, false, 0).out).toBe(false);
    expect(lbw(0.25, 0.2, 0, 0.5, true, false, 0).out).toBe(false);
    expect(lbw(0.25, 0.2, 0, 0.5, false, false, 0).out).toBe(true);
    expect(lbw(0, -0.2, 0, 0.5, false, false, 0).out).toBe(false);
    expect(lbw(0, 0, 0, 0.5, false, true, 0).out).toBe(false);
    expect(lbw(0, 0, 0, 0.8, true, false, 0).out).toBe(false);
    expect(lbw(0, 0, 0.16, 0.5, true, false, 0).out).toBe(false);
  });
  it("keeps the original ruling on marginal decisions, except for a clear miss", () => {
    for (const error of [-0.03, 0.03]) {
      const appeal = lbw(0, 0, 0.13, 0.56, true, false, error);
      expect(appeal.call).toBe(true);
      expect(appeal.out).toBe(error > 0);
      expect(
        resolveReview(newReviews(), { side: "user", appeal, reviewed: true })
          .lost,
      ).toBe(false);
    }
    expect(lbw(-0.17, 0, 0.13, 0.56, true, false, 0).call).toBe(false);
  });
  it("charges only failed challenges and prevents challenges at zero", () => {
    const upheld = lbw(0, 0, 0, 0.3, true, false, 0);
    const reversal = lbw(0, 0, 0.103, 0.3, true, false, -0.025);
    const reviews = newReviews();
    expect(
      resolveReview(reviews, { appeal: upheld, side: "user", reviewed: true })
        .reviews,
    ).toEqual({ user: 1, cpu: 2 });
    expect(
      resolveReview(reviews, { appeal: upheld, side: "user", reviewed: false })
        .reviews,
    ).toEqual(reviews);
    expect(
      resolveReview(reviews, { appeal: reversal, side: "cpu", reviewed: true }),
    ).toMatchObject({ reviews, dismissal: "LBW", lost: false });
    expect(
      resolveReview(
        { user: 2, cpu: 0 },
        { appeal: reversal, side: "cpu", reviewed: true },
      ).out,
    ).toBe(false);
  });
  it("uses actual contact to overturn a false nick and detect a faint edge", () => {
    const d = deliver(bowler, 0, 0, 0, 0, 1, false, 0);
    const c = contact(d, bat, 0, "Straight drive", 0, 0, 0);
    expect(edgeCheck({ ...c, rim: 0.04, miss: true }, 0.1)).toMatchObject({
      original: true,
      out: false,
    });
    expect(
      edgeCheck({ ...c, rim: 0.033, edge: true, miss: false }, 0.1),
    ).toMatchObject({ original: false, out: true });
  });
  it("protects free hits and no-balls against pad dismissals", () => {
    const d = deliver(bowler, 1, -1, 0, 0, 0, false, 0);
    const x = (atDepth(d, 0).x + 0.115) * 29;
    const play = (free: boolean, r: number) =>
      simulate(
        {
          s: { ...innings(), free },
          f: 2,
          bat,
          target: 0,
          level: 1,
          history: [],
        },
        bowler,
        true,
        0,
        0,
        x,
        0,
        [],
        1,
        -1,
        () => r,
        undefined,
        d,
        "Auto",
        1,
      );
    expect(play(false, 0.6).appeal?.kind).toBe("LBW");
    expect(play(false, 0.01).ball.extra).toBe("Nb");
    for (const o of [play(true, 0.6), play(false, 0.01)]) {
      expect(o.appeal).toBeUndefined();
      expect(o.ball.out).toBeUndefined();
    }
  });
  for (const left of [false, true])
    it(
      "changes the release and approach while preserving bounce point, left=" +
        left,
      () => {
        const ball = (round: boolean) =>
          deliver(bowler, 0, 3, 0, 0, 1, left, 0, freshPitch(), 0, 4, round);
        const a = ball(false),
          b = ball(true);
        expect(sample(a, 0).x * a.side).toBeCloseTo(0.49);
        expect(sample(b, 0).x * b.side).toBeCloseTo(-1.11);
        for (const d of [a, b])
          expect(sample(d, d.bounceAt).x).toBeCloseTo(3 / 24);
        expect((atDepth(b, 0).x - atDepth(a, 0).x) * a.side).toBeGreaterThan(
          0.3,
        );
      },
    );
});
