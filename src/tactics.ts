import { powerplay, type Player, type Inn, type Format } from "./engine";
import {
  bestGap,
  bearing,
  invalid,
  outside,
  polar,
  preset,
  sector,
  type Point,
} from "./field";
export type Read = {
  boundary?: boolean;
  contact?: import("./contact").Contact;
  striker: number;
  variation: number;
  line: number;
  angle: number;
  runs: number;
  wicket: boolean;
  mode: number;
  stop: number;
  travel?: number;
};
export type Match = {
  s: Inn;
  f: Format;
  target: number;
  bat: Player;
  history: Read[];
  level: number;
  surface?: number;
  rough?: number;
};
export const levels = ["Club", "Pro", "Expert"];
export function situation({ s, f, target, history }: Match) {
  const left = f * 6 - s.balls,
    required = target ? (target - s.runs) / Math.max(1, left) : 1.5;
  const death = left <= Math.max(6, f * 1.2),
    collapse = history.slice(-6).filter((r) => r.wicket).length >= 2;
  return { left, required, death, collapse, pp: s.balls < 6 * powerplay(f) };
}
export function matchUp(p: Player, spin: boolean) {
  return spin ? p.vSpin : p.vPace;
}
export function pickBowler(ids: number[], team: Player[], m: Match) {
  const { death, required } = situation(m);
  const value = (i: number) => {
    const p = team[i],
      b = m.s.bowl[i];
    return (
      p.bowl +
      (p.spin ? (m.rough ?? 0) * 19 : 0) +
      (m.surface === 2 && p.spin
        ? 15
        : m.surface === 1 && !p.spin
          ? 14
          : m.surface === 3 && !p.spin
            ? 8
            : 0) -
      (matchUp(m.bat, p.spin) - 75) * m.level * 0.65 +
      (death ? p.death * 0.52 : !m.s.balls && !p.spin ? 6 : 0) -
      b.balls * 0.65 +
      (required > 2 ? p.bowl * 0.12 : 0) -
      Math.max(0, b.runs - 9) * 0.8
    );
  };
  return [...ids].sort((a, b) => value(b) - value(a))[0];
}
export function setField(m: Match, bowler: Player) {
  const { death, pp, required } = situation(m);
  const recent = m.history
    .filter((r) => r.striker === m.s.striker && r.runs > 0)
    .slice(-7);
  const attack = !m.s.bat[m.s.striker].balls || required < 1;
  const index =
    m.level === 0
      ? 1
      : death
        ? 4
        : m.s.free || recent.filter((r) => r.runs >= 4).length >= 2
          ? 2
          : bowler.spin
            ? 3
            : attack
              ? 0
              : 1;
  const field = preset(index, pp);
  let reason = [
    "Close catchers for a new batter or a low chase.",
    "Even cover on both sides of the wicket.",
    "Boundary cover against big shots.",
    "Close catchers around the bat for spin.",
    "Deep protection for the final overs.",
  ][index];
  if (m.level && recent.length >= 2) {
    const score = (a: Read) =>
      recent.reduce(
        (v, b) => v + (Math.abs(a.angle - b.angle) < 0.46 ? b.runs : 0),
        0,
      );
    const hot = recent.sort((a, b) => score(b) - score(a))[0];
    if (score(hot) >= 4) {
      const deep = field.points
        .slice(0, 9)
        .map((p, i) => ({ p, i }))
        .filter((v) => outside(v.p))
        .sort(
          (a, b) =>
            Math.abs(bearing(a.p) - hot.angle) -
            Math.abs(bearing(b.p) - hot.angle),
        );
      const point = polar(hot.angle, 54);
      const updated = field.points.map((p, i) => (i === deep[0].i ? point : p));
      if (!invalid(updated, pp)) {
        field.points = updated;
        reason =
          "A deep fielder has moved to cover scoring " +
          (sector(hot.angle) === "straight"
            ? "straight down the ground"
            : "on the " + sector(hot.angle)) +
          ".";
      }
    }
  }
  return { field, reason };
}
export function delivery(m: Match, bowler: Player, rand = Math.random) {
  const { death } = situation(m);
  const recent = m.history.slice(-4),
    last = recent.at(-1);
  const stock = bowler.spin
    ? m.surface === 2
      ? 3
      : 0
    : death || m.s.free
      ? 1
      : m.surface === 1
        ? 5
        : m.surface === 3
          ? 2
          : 0;
  let variation = stock,
    line = m.bat.vSpin < 75 && bowler.spin ? 6 : 0;
  const count = bowler.spin ? 6 : 8;
  if (!m.level || rand() < 0.25) {
    variation = Math.floor(rand() * count);
    line = (Math.floor(rand() * 3) - 1) * 6;
  } else if (last) {
    if (
      last.runs >= 4 ||
      (last.variation === stock && recent.at(-2)?.variation === stock)
    ) {
      variation =
        (last.variation + 1 + Math.floor(rand() * (count - 1))) % count;
      line = last.angle > 0 ? -6 : 6;
    } else if (!last.runs && last.striker === m.s.striker) {
      line = last.line;
      variation = last.variation < count ? last.variation : stock;
    } else if (last.mode === 1) variation = bowler.spin ? 1 : 3;
  }
  return { variation, line };
}
export function batPlan(
  m: Match,
  points: Point[],
  bowler: Player,
  line: number,
  variation: number,
  rand = Math.random,
) {
  const { required, death, left, collapse } = situation(m);
  const deep = points.filter(outside).length;
  const urgent = required >= 1.85 || (left <= 3 && required > 1);
  const protect = (collapse || m.s.w >= 8) && left > 6 && !urgent;
  const predictable =
    !m.s.reset &&
    m.s.balls % 6 >= 2 &&
    m.history
      .slice(-2)
      .filter((r) => r.line === line && r.variation === variation).length === 2;
  const risk = m.s.free
    ? 0.95
    : urgent
      ? 0.84
      : protect
        ? 0.06
        : m.target && required < 1
          ? 0.03
          : death
            ? 0.68
            : deep <= 2 || bowler.bowl < 72
              ? 0.45
              : 0.2;
  const mode = rand() < risk ? 1 : protect && rand() < 0.3 ? 2 : 0;
  const aim = bestGap(points, line, mode === 1);
  const angle =
    rand() < [0.25, 0.72, 0.94][m.level]
      ? aim + (rand() - 0.5) * 0.48
      : line * 0.09 + (rand() - 0.5) * 2.6;
  const reason = m.s.free
    ? "Attacking the free hit"
    : urgent
      ? "Chasing boundaries"
      : protect
        ? "Rebuilding after wickets"
        : predictable
          ? "Reading the repeated delivery"
          : mode === 1
            ? "Going over the ring"
            : "Looking for a gap";
  return { mode, angle, reason, predictable };
}
