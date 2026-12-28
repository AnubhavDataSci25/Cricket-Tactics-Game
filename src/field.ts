// Metres relative to pitch centre. Positive x is off side for either hand.
export type Point = [number, number];
export const names = [
  "Attacking",
  "Balanced",
  "Defensive",
  "Spin attack",
  "Death overs",
];
export type Formation = { name: string; points: Point[] };
export const radius=75
export const outside = ([x, y]: Point) =>
  Math.hypot(x, Math.max(0, Math.abs(y) - 10)) > 27.5;
export const behind = ([x, y]: Point) => x < 0 && y < -10;
export const hand = (left: boolean) => (left ? -1 : 1);
export function invalid(points: Point[], pp: boolean) {
  if (points.length !== 10) return "Place nine fielders and one keeper.";
  if (points.some(([x, y]) => !(Math.hypot(x, y) <= radius-4)))
    return "Keep everyone inside the boundary.";
  const [kx, ky] = points[9];
  if (Math.abs(kx) > 6 || ky > -15 || ky < -29)
    return "Keep the wicketkeeper behind the stumps.";
  if (points.slice(0, 9).some(([x, y]) => Math.abs(x) < 5 && Math.abs(y) < 15))
    return "Move fielders clear of the pitch.";
  if (
    points.some(([x, y], i) =>
      points.slice(i + 1).some(([a, b]) => Math.hypot(a - x, b - y) < 8),
    )
  )
    return "Leave at least 8 m between fielders.";
  if (points.filter(outside).length > (pp ? 2 : 5))
    return pp
      ? "Powerplay allows only two outside."
      : "Only five can stand outside the ring.";
  if (points.slice(0, 9).filter(behind).length > 2)
    return "Only two leg-side fielders behind square.";
  return "";
}
export function preset(index: number, pp: boolean): Formation {
  const patterns: Point[][] = [
    [
      [-45, 42],
      [44, 42],
      [-14, 19],
      [13, 20],
      [-24, -8],
      [23, 3],
      [10, -23],
      [19, -17],
      [-14, -23],
      [0, -22],
    ],
    [
      [-46, 42],
      [50, 36],
      [-14, 21],
      [12, 24],
      [-25, -6],
      [24, 1],
      [23, -20],
      [10, -24],
      [-19, -21],
      [0, -22],
    ],
    [
      [-54, 26],
      [52, 30],
      [-16, 24],
      [15, 27],
      [-25, -10],
      [26, 0],
      [24, -20],
      [11, -30],
      [-18, -24],
      [0, -23],
    ],
    [
      [-48, 37],
      [49, 36],
      [-13, 20],
      [14, 19],
      [-21, 1],
      [22, 0],
      [11, -16],
      [22, -21],
      [-11, -15],
      [0, -16],
    ],
    [
      [-25, 55],
      [26, 55],
      [-21, 17],
      [21, 17],
      [-25, -10],
      [26, 0],
      [23, -19],
      [9, -31],
      [-18, -25],
      [0, -23],
    ],
  ];
  const points = patterns[index];
  if (!pp) {
    if (index === 1) {
      points[6] = [53, -31];
      points[8] = [-50, -33];
    }
    if (index === 2) {
      points[2] = [-17, 59];
      points[3] = [18, 59];
      points[6] = [56, -26];
    }
    if (index === 3) points[7] = [52, -28];
    if (index === 4) {
      points[4] = [-60, -9];
      points[5] = [60, 0];
      points[8] = [-42, -45];
    }
  }
  return { name: names[index], points };
}
export function bearing([x, y]: Point) {
  return Math.atan2(x, y + 10);
}
export function polar(angle: number, r: number): Point {
  return [Math.sin(angle) * r, Math.cos(angle) * r - 10];
}
export function boundary(angle: number) {
  return 10 * Math.cos(angle) + Math.sqrt(radius**2 - 100 * Math.sin(angle) ** 2);
}
export function sector(a: number) {
  const side = a < 0 ? "leg" : "off";
  return Math.abs(a) < 0.28
    ? "straight"
    : Math.abs(a) > 1.65
      ? "behind square on " + side
      : Math.abs(a) > 1.1
        ? "square on " + side
        : side + " side";
}
import { timeTo, travelAt, type Path } from "./physics";
import type { Player } from "./engine";
export function lineup(team: Player[], bowler: number) {
  const keeper = team.findIndex((p) => p.role === "WK");
  return [...team.filter((_, i) => i !== keeper && i !== bowler), team[keeper]];
}
export const reaction = (p: Player) => 0.78 - 0.006 * p.reaction;
export const sprint = (p: Player) => 2.1 + 0.055 * p.speed;
export function flightTime(distance: number, speed: number, loft: boolean) {
  return distance / Math.max(6, speed * (loft ? 0.69 : 0.88));
}
export const CATCH_MIN_HEIGHT = 0.22;
export const CATCH_MAX_HEIGHT = 2.45;
export const BOUNDARY_CATCH_MARGIN = 0.6;
// Project each defender onto the shot ray.
// Aerial catches MUST happen strictly before ground bounce (t < path.airborne),
// inside the boundary rope, and within the reachable catching height envelope.
export function intercept(
  points: Point[],
  angle: number,
  speed: number,
  carry: number,
  distance: number,
  loft: boolean,
  players?: Player[],
  path?: Path,
) {
  const sinA = Math.sin(angle);
  const cosA = Math.cos(angle);
  const maxCatchDist = Math.min(
    distance,
    carry,
    boundary(angle) - BOUNDARY_CATCH_MARGIN,
  );

  // 1. Airborne catch check for lofted shots (never post-bounce!)
  if (loft && maxCatchDist > 0) {
    let bestTime = Infinity,
      bestIdx = -1,
      bestAlong = 0,
      bestHeight = 0,
      bestDive = false;

    const airborneEnd = path
      ? Math.max(0.05, path.airborne - 0.04)
      : flightTime(carry, speed, true);

    points.forEach(([x, y], i) => {
      const along = x * sinA + (y + 10) * cosA;
      const gap = Math.abs(x * cosA - (y + 10) * sinA);
      if (along < 0) return;
      const p = players?.[i];
      const react = p ? reaction(p) : 0.27;
      const spd = p ? sprint(p) : 4.8;

      if (path) {
        // Sample along the airborne arc strictly before ground impact
        const steps = 28;
        const tStart = 0.06;
        if (airborneEnd <= tStart) return;
        for (let k = 0; k <= steps; k++) {
          const t = tStart + ((airborneEnd - tStart) * k) / steps;
          if (t >= bestTime) break;
          const pos = travelAt(path, t);
          if (pos.distance > maxCatchDist) break;
          if (pos.height < CATCH_MIN_HEIGHT || pos.height > CATCH_MAX_HEIGHT) {
            continue;
          }
          const reach = 1.35 + Math.max(0, t - react) * spd;
          const distToBall = Math.hypot(along - pos.distance, gap);
          const diveStretch =
            pos.height <= 1.25 && t > react + 0.28 ? 0.65 : 0;
          if (distToBall <= reach + diveStretch) {
            bestTime = t;
            bestIdx = i;
            bestAlong = pos.distance;
            bestHeight = pos.height;
            bestDive = distToBall > reach;
            break;
          }
        }
      } else {
        // Fallback when no Path object is supplied (e.g. simple unit calls)
        if (along > maxCatchDist) return;
        const at = flightTime(carry, speed, true);
        const reach = 1.35 + Math.max(0, at - react) * spd;
        const distToCarry = Math.hypot(along - carry, gap);
        if (distToCarry <= reach && at < bestTime) {
          bestTime = at;
          bestIdx = i;
          bestAlong = Math.min(along, maxCatchDist);
          bestHeight = 1.2;
          bestDive = distToCarry > reach * 0.85;
        }
      }
    });

    if (bestIdx >= 0) {
      return {
        index: bestIdx,
        caught: true,
        at: bestAlong,
        dive: bestDive,
        catchHeight: bestHeight,
        catchTime: bestTime,
      };
    }
  }

  // 2. Ground fielding / post-bounce chase (never a catch!)
  let best = Infinity,
    index = -1,
    dive = false;
  points.forEach(([x, y], i) => {
    const along = x * sinA + (y + 10) * cosA;
    const gap = Math.abs(x * cosA - (y + 10) * sinA);
    if (along < 0 || along > distance || along >= best) return;
    // On a lofted shot that wasn't caught in flight, only intercept after bounce
    if (loft && along < carry) return;
    const p = players?.[i];
    const at = path ? timeTo(path, along) : flightTime(along, speed, loft);
    const reach =
      1.45 + Math.max(0, at - (p ? reaction(p) : 0.27)) * (p ? sprint(p) : 4.8);
    // A committed slide extends horizontal reach, but only after a run-up.
    const stretch =
      p && !loft && at > reaction(p) + 0.32
        ? Math.max(0, p.agility * 0.036 - 1.4)
        : 0;
    if (gap > reach + stretch) return;
    if (along >= best) return;
    best = along;
    index = i;
    dive = gap > reach;
  });
  return {
    index,
    caught: false,
    at: best,
    dive,
    catchHeight: 0,
    catchTime: undefined as number | undefined,
  };
}
export function bestGap(points: Point[], line: number, loft: boolean) {
  let best = 0,
    margin = -Infinity;
  for (let k = -14; k <= 14; k++) {
    const a = k * 0.12;
    const space = Math.min(
      ...points.map(
        (p) =>
          Math.acos(Math.cos(a - bearing(p))) * (loft && !outside(p) ? 2 : 1),
      ),
    );
    const value = space - 0.11 * Math.abs(a - line * 0.13);
    if (value > margin) {
      margin = value;
      best = a;
    }
  }
  return best;
}
