import type { Match, Read } from "./tactics";
import { lengthZone } from "./crease";

const limit = (v: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, v));
export const memorySize = 18;
type Stroke = {
  side: number | null;
  loft: boolean;
  timing: number;
};
type Pitch = {
  zone: string;
  line: number;
  start: boolean;
};
export type Memory = { batting: Stroke[]; bowling: Pitch[] };
export const newMemory = (): Memory => ({ batting: [], bowling: [] });

// Keep only anonymous tendencies. No team, score, player form or raw inputs
// carry over to the next match. Append once, after the umpire's final ruling.
export function learn(
  memory: Memory,
  read: Read,
  userBat: boolean,
  level: number,
  start: boolean,
): Memory {
  if (!level || !read.delivery) return memory;
  const d = read.delivery;
  if (userBat) {
    const c = read.contact;
    if (!c || d.extra === "Wd" || Math.abs(c.late) > 0.5) return memory;
    const side =
      c.miss || c.edge || !read.travel
        ? null
        : Math.abs(read.angle) < 0.3
          ? 0
          : Math.sign(read.angle);
    const stroke = {
      side,
      loft: read.mode === 1,
      timing: Math.abs(c.late) < 0.045 ? 0 : Math.sign(c.late),
    };
    return {
      ...memory,
      batting: [...memory.batting, stroke].slice(-memorySize),
    };
  }
  const pitch = {
    zone: lengthZone(d.length).label,
    line: d.x < -0.12 ? -1 : d.x > 0.12 ? 1 : 0,
    start,
  };
  return { ...memory, bowling: [...memory.bowling, pitch].slice(-memorySize) };
}

// Exponentially discount old habits. Require multiple examples so one
// spectacular stroke cannot establish a tendency.
function tendency<T extends string | number>(
  values: T[],
  minimum: number,
  threshold: number,
) {
  if (values.length < minimum) return;
  const weights = new Map<T, number>();
  let total = 0;
  values.forEach((v, i) => {
    const w = 0.84 ** (values.length - 1 - i);
    total += w;
    weights.set(v, (weights.get(v) ?? 0) + w);
  });
  const [value, weight] = [...weights].sort((a, b) => b[1] - a[1])[0];
  if (
    weight / total >= threshold &&
    values.filter((v) => v === value).length >= 2
  )
    return value;
}

export function battingHabit(samples: Stroke[], level: number) {
  const min = level === 2 ? 3 : 4;
  const timing = tendency(
    samples.map((s) => s.timing),
    min,
    0.58,
  );
  const side = tendency(
    samples.flatMap((s) => (s.side === null ? [] : [s.side])),
    min,
    0.58,
  );
  const loft =
    tendency(
      samples.map((s) => Number(s.loft)),
      min,
      0.63,
    ) === 1;
  const note =
    timing === -1
      ? "Early swings · expect slower balls"
      : timing === 1
        ? "Late swings · expect quicker balls"
        : side === 1
          ? "Off-side preference · less width"
          : side === -1
            ? "Leg-side preference · expect a wider line"
            : side === 0
              ? "Straight hitting · expect changes of angle"
              : loft
                ? "Frequent lofts · expect changes of length"
                : "";
  return { timing, side, loft, note };
}

export function bowlingHabit(samples: Pitch[], level: number, newOver = false) {
  const min = level === 2 ? 3 : 4;
  const last = samples.at(-1);
  // Learn sequences such as short, full, short, full. Never connect
  // deliveries from different overs to infer a follow-up.
  const after = samples.filter(
    (p, i) => i > 0 && !p.start && samples[i - 1].zone === last?.zone,
  );
  const follow = newOver
    ? undefined
    : tendency(
        after.map((p) => p.zone),
        min - 1,
        0.72,
      );
  const zone =
    follow ??
    tendency(
      samples.map((p) => p.zone),
      min,
      0.56,
    );
  const line = tendency(
    samples.map((p) => p.line),
    min,
    0.64,
  );
  const lane =
    line === undefined ? "" : line === 0 ? "middle" : line > 0 ? "off" : "leg";
  const note =
    follow && follow !== last?.zone
      ? `${follow} after ${last?.zone.toLowerCase()} · anticipating the switch`
      : zone
        ? `Expecting ${zone.toLowerCase()} length${lane ? " on " + lane : ""}`
        : lane
          ? `Setting up for a ${lane}-stump line`
          : "";
  return { zone, line, note };
}

export function confidence(history: Read[], striker: number) {
  let value = 50;
  for (const r of history) {
    if (r.striker !== striker || r.delivery?.extra === "Wd") continue;
    const runs = r.batRuns ?? r.runs;
    const c = r.contact;
    const result = c?.miss
      ? -8
      : c?.edge
        ? -6
        : runs >= 6
          ? 11
          : runs >= 4
            ? 8
            : runs > 0
              ? 4
              : r.mode === 2
                ? 0
                : -3;
    value = limit(
      50 + (value - 50) * 0.85 + result + (c?.label === "Sweet spot" ? 2 : 0),
      10,
      95,
    );
  }
  return Math.round(value);
}
export function rhythm(history: Read[], id: number) {
  let value = 50;
  for (const r of history) {
    const d = r.delivery;
    if (!d || d.bowler !== id) continue;
    const execution = limit(((d.accuracy ?? 0.8) - 0.8) * 24, -6, 4);
    const result = !d.legal
      ? -8
      : d.bowlerWicket
        ? 10
        : d.extra === "B" || d.extra === "Lb"
          ? 0
          : d.total === 0
            ? 4
            : d.total >= 4
              ? -8
              : d.total === 1
                ? 1
                : -2;
    value = limit(50 + (value - 50) * 0.84 + result + execution, 10, 95);
  }
  return Math.round(value);
}

export function pressure({ s, history, target, f }: Match) {
  const left = f * 6 - s.balls;
  const need = target - s.runs;
  const recent = history.slice(-5);
  const dots = recent.filter(
    (r) => (r.delivery?.total ?? r.runs) === 0 && !r.wicket,
  ).length;
  const lost = recent.filter((r) => r.wicket).length;
  const boundaries = recent.filter((r) => r.boundary).length;
  const finish = limit(1 - (left - 1) / 6, 0, 1);
  const rate = target ? Math.max(0, need) / Math.max(1, left) : 1.5;
  const close = target && need > 0 && need <= left * 3 ? 34 * finish : 0;
  const tension = 20 + finish * 15 + close;
  const bat =
    tension +
    lost * 11 +
    s.w * 2 +
    dots * 4 -
    boundaries * 4 +
    (rate - 1.5) * 20 -
    (s.free ? 14 : 0);
  const bowl =
    tension +
    boundaries * 9 -
    dots * 3 -
    lost * 5 +
    (1.5 - rate) * 19 +
    (s.free ? 22 : 0);
  return { bat: Math.round(limit(bat)), bowl: Math.round(limit(bowl)) };
}

export function readMatch(
  m: Match,
  bowler: number,
  memory: Memory,
  userBat: boolean,
) {
  if (!m.level) return;
  const form = confidence(m.history, m.s.striker);
  const spell = rhythm(m.history, bowler);
  const stress = pressure(m);
  const batting = userBat ? battingHabit(memory.batting, m.level) : undefined;
  const bowling = userBat
    ? undefined
    : bowlingHabit(memory.bowling, m.level, !m.history.length || m.s.reset);
  const strength = m.level === 2 ? 1 : 0.78;
  // Preserve the ideal press. Limit changes in control even in a collapse.
  const timing =
    1 +
    strength *
      limit(
        (50 - form) * 0.0028 + Math.max(0, stress.bat - 35) * 0.0018,
        -0.11,
        0.18,
      );
  const control =
    strength *
    limit(
      (spell - 50) * 0.0016 - Math.max(0, stress.bowl - 35) * 0.0011,
      -0.09,
      0.06,
    );
  return { form, spell, stress, batting, bowling, timing, control };
}
export type Dynamics = NonNullable<ReturnType<typeof readMatch>>;

export function adjustRelease(accuracy: number, mind?: Dynamics) {
  if (!mind) return accuracy;
  return limit(accuracy + mind.control, 0, 1);
}
