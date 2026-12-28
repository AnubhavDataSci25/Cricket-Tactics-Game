import type { Inn, Ball, Player } from "./engine";
import type { Chase, Runs } from "./live";
import type { Delivery } from "./physics";
import type { Contact } from "./contact";

// Relative to removal of the first bail. Positive means the bat arrives late.
export interface CreaseCheck {
  kind: "Run out" | "Stumping";
  end: "Striker" | "Bowler";
  batter: number;
  margin: number;
  speed: number;
  direct: boolean;
  // Last leg of the return, in metres relative to the wicket.
  source: [number, number];
  flight: number;
  error: number;
  recovery: number;
  retreat: boolean;
}
export const outAtCrease = (check: CreaseCheck) => check.margin > 0;
export function batDistance(check: CreaseCheck, seconds: number) {
  return ((check.retreat ? -seconds : seconds) - check.margin) * check.speed;
}

export function runCheck(
  r: Runs,
  ch: Chase,
  s: Inn,
  ball: Ball,
): CreaseCheck | undefined {
  if (ch.boundary || ch.caught || r.won) return;
  const out = ball.out === "Run out";
  const retreat = out && !ball.crossed;
  // Before the runners cross, it is the departing runner's end at risk.
  const margin = out
    ? retreat
      ? ch.deadline - r.start
      : r.start + r.duration - ch.deadline
    : r.lastHome - ch.deadline;
  if (!out && (margin < -0.16 || !Number.isFinite(margin))) return;
  const strikerEnd = ch.arm.end[1] < 0;
  const source = ch.relay?.point ?? ch.point;
  return {
    kind: "Run out",
    end: strikerEnd ? "Striker" : "Bowler",
    batter:
      ball.dismissed ??
      (strikerEnd !== Boolean(r.completed % 2) ? s.striker : s.other),
    margin,
    speed: 18 / r.duration,
    direct: ch.arm.direct,
    retreat,
    source: [source[0], (source[1] - ch.arm.end[1]) * (strikerEnd ? -1 : 1)],
    flight: ch.arm.duration,
    error: ch.arm.error,
    recovery: ch.arm.recovery,
  };
}

export function stumping(
  d: Delivery,
  c: Contact,
  bat: Player,
  keeper: Player,
  s: Inn,
  ball: Ball,
  target: number,
): CreaseCheck | undefined {
  if (
    !d.spin ||
    !c.miss ||
    s.free ||
    ball.out ||
    ball.extra === "Nb" ||
    (ball.extra === "Wd" && target && s.runs + 1 >= target)
  )
    return;
  const reach = Math.abs(c.ball.x);
  if (reach > 1.07 || c.ball.height > 1.55) return;
  const transfer =
    0.32 -
    keeper.reaction * 0.00125 -
    keeper.catching * 0.00065 +
    reach * 0.15 +
    Math.abs(c.ball.height - 0.65) * 0.048;
  const flight = (d.span + 1.55 - c.ball.z) / d.outgoing;
  const home =
    0.49 -
    bat.footwork * 0.0016 -
    bat.running * 0.0005 +
    Math.min(0.09, Math.abs(c.late) * 0.38);
  return {
    kind: "Stumping",
    end: "Striker",
    batter: s.striker,
    margin: home - flight - transfer,
    speed: 2.8,
    direct: false,
    retreat: false,
    source: [c.ball.x, c.ball.z - d.span - 1.12],
    flight,
    error: c.ball.x,
    recovery: transfer,
  };
}
