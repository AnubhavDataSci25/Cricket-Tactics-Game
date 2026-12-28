import type { Contact } from "./contact";
import { atDepth, sample, type Delivery } from "./physics";

export const newReviews = () => ({ user: 2, cpu: 2 });
export const halfWidth = 0.1143,
  top = 0.711,
  radius = 0.036;
const marginal = "Umpire’s call";

// All x values are relative to the striker. Negative is leg for either hand.
export function lbw(
  pitch: number,
  impact: number,
  x: number,
  height: number,
  shot: boolean,
  batFirst: boolean,
  error: number,
) {
  const pitching =
    pitch < -halfWidth
      ? "Outside leg"
      : pitch > halfWidth
        ? "Outside off"
        : "In line";
  const offset = Math.abs(impact) - halfWidth;
  const contact =
    !shot && impact > halfWidth
      ? "Off · no shot"
      : offset <= 0
        ? "In line"
        : offset <= radius
          ? marginal
          : impact < 0
            ? "Outside leg"
            : "Outside off";
  const miss = Math.max(Math.abs(x) - halfWidth, height - top);
  const wickets = miss <= 0 ? "Hitting" : miss <= radius ? marginal : "Missing";
  const blocked =
    batFirst ||
    pitching === "Outside leg" ||
    contact === "Outside leg" ||
    contact === "Outside off" ||
    wickets === "Missing";
  const call = !blocked && (contact === marginal || wickets === marginal);
  // The standing umpire estimates the line and height before tracking is available.
  const original =
    !batFirst &&
    pitch >= -halfWidth + error * 0.35 &&
    ((!shot && impact > 0) || offset <= error * 0.55) &&
    miss <= error;
  const out = !blocked && (!call || original);
  const close = Math.abs(miss) < 0.07 || Math.abs(offset) < 0.05 || batFirst;
  return {
    kind: "LBW" as const,
    original,
    out,
    call,
    close,
    pitching,
    contact,
    wickets,
    x,
    height,
    shot,
  };
}

export function edgeCheck(c: Contact, hearing: number) {
  // A very faint edge may go unheard. A near miss can be mistaken for a nick.
  const thin = c.rim >= 0.024;
  const original = c.miss ? hearing < 0.16 : !thin || hearing > 0.26;
  return {
    kind: "Edge" as const,
    original,
    out: !c.miss,
    close: thin || c.miss,
    call: false,
  };
}

export type Appeal = ReturnType<typeof lbw> | ReturnType<typeof edgeCheck>;
export type Review = {
  appeal: Appeal;
  side: "user" | "cpu";
  reviewed: boolean;
};

export function padReview(
  d: Delivery,
  c: Contact,
  shot: boolean,
  estimate: number,
) {
  const end = atDepth(d, -1.12);
  return lbw(
    sample(d, d.bounceAt).x,
    c.ball.x,
    end.x,
    end.height,
    shot,
    !c.miss,
    (estimate - 0.38) * 0.106,
  );
}

export function resolveReview(
  reviews: ReturnType<typeof newReviews>,
  decision: Review,
) {
  const { appeal, side } = decision;
  const reviewed = decision.reviewed && reviews[side] > 0;
  const out = reviewed ? appeal.out : appeal.original;
  const lost = reviewed && !appeal.call && appeal.original === out;
  return {
    out,
    lost,
    reviews: lost ? { ...reviews, [side]: reviews[side] - 1 } : reviews,
    dismissal: out ? (appeal.kind === "LBW" ? "LBW" : "Caught") : undefined,
  };
}
