import { travelAt, timeTo, shotPosition, shotSample } from "./physics";
import type { Player, Inn, Ball } from "./engine";
import {
  arrivalTime,
  flightTime,
  polar,
  reaction,
  sprint,
  type Point,
} from "./field";
import type { simulate } from "./simulation";
export type Shot = { read: import("./tactics").Read } & Omit<
  ReturnType<typeof simulate>,
  | "path"
  | "read"
  | "catchHeight"
  | "catchTime"
  | "appeal"
  | "pad"
  | "crease"
  | "charged"
> &
  Partial<
    Pick<ReturnType<typeof simulate>, "path" | "catchHeight" | "catchTime">
  >;
export const dist = (a: Point, b: Point) =>
  Math.hypot(a[0] - b[0], a[1] - b[1]);
export const clamp = (x: number) => Math.min(1, Math.max(0, x));
export function mix(a: Point, b: Point, t: number): Point {
  return [a[0] + (b[0] - a[0]) * clamp(t), a[1] + (b[1] - a[1]) * clamp(t)];
}
export function throwPlan(
  p: Player,
  from: Point,
  roll: number,
  end: Point = [0, from[1] > 0 ? 10 : -10],
) {
  const distance = dist(from, end);
  const error = (roll - 0.5) * 2 * distance * (0.078 - 0.00067 * p.throwing);
  const wide = Math.abs(error) > 1.05;
  const direct = Math.abs(error) < 0.17;
  // Long throws lose speed and often need an extra bounce.
  const duration =
    distance / (15 + p.arm * 0.19) +
    Math.max(0, distance - (19 + p.arm * 0.28)) * 0.045;
  const recovery = direct ? 0 : wide ? 0.85 + Math.abs(error) * 0.44 : 0.24;
  return { end, error, wide, direct, duration, recovery };
}
export type Relay = {
  i: number;
  point: Point;
  receive: number;
  release: number;
  miss: number;
};
export function route(
  from: Point,
  lead: number,
  release: number,
  points: Point[],
  players: Player[],
  rand = Math.random,
) {
  const thrower = players[lead],
    direct = throwPlan(thrower, from, 0.5);
  const length = dist(from, direct.end);
  // Compare expected returns before any actual throw accuracy is sampled.
  let best =
    direct.duration +
    Math.max(0, length * (0.078 - 0.00067 * thrower.throwing) - 1) * 0.55;
  let choice: { i: number; point: Point } | undefined;
  if (length >= 40)
    points.slice(0, 9).forEach((p, i) => {
      if (i === lead) return;
      const receiver = players[i];
      const point = mix(from, direct.end, 0.52);
      const first = throwPlan(thrower, from, 0.5, point);
      const ready = arrivalTime(receiver, dist(p, point));
      if (ready > release + first.duration - 0.12) return;
      const second = throwPlan(receiver, point, 0.5, direct.end);
      const expected =
        first.duration +
        second.duration +
        0.6 -
        receiver.reaction * 0.0035 +
        Math.max(0, (100 - receiver.catching) * 0.005);
      if (expected < best) {
        best = expected;
        choice = { i, point };
      }
    });
  if (!choice) return { arm: throwPlan(thrower, from, rand()), relay: null };
  const { i, point } = choice;
  const first = throwPlan(thrower, from, rand(), point);
  const receive = release + first.duration;
  const delay =
    0.6 -
    players[i].reaction * 0.0035 +
    Math.abs(first.error) * 0.19 +
    (rand() > players[i].catching * 0.005 + 0.49 ? 0.66 : 0);
  const relay: Relay = {
    i,
    point,
    receive,
    release: receive + delay,
    miss: first.error,
  };
  return { relay, arm: throwPlan(players[i], point, rand(), direct.end) };
}
export function chase(
  shot: Shot,
  points: Point[],
  players: Player[],
  rand = Math.random,
) {
  const { angle, travel, stop } = shot.read;
  const isCaughtAttempt = shot.ball.out === "Caught";
  const catchHeight = isCaughtAttempt ? (shot.catchHeight ?? 1.15) : 0;
  const flight =
    isCaughtAttempt && shot.catchTime !== undefined
      ? shot.catchTime
      : shot.path
        ? timeTo(shot.path, travel!)
        : flightTime(travel!, shot.speed, shot.loft);
  const point = shot.path?.arc
    ? shotPosition(shot.path, flight)
    : polar(angle, travel!, shot.path?.origin);
  const order = points
    .map((p, i) => ({
      i,
      time: shot.path
        ? arrivalTime(players[i], dist(p, point) - 0.54)
        : reaction(players[i]) +
          Math.max(0, dist(p, point) - 1.45) / sprint(players[i]),
    }))
    .sort((a, b) => a.time - b.time);
  const lead = stop >= 0 ? stop : order[0].i;
  const dive = shot.dive;
  const player = players[lead];
  const pickup =
    isCaughtAttempt || dive
      ? flight
      : Math.max(flight, order.find((v) => v.i === lead)!.time);
  const drop =
    shot.ball.out === "Caught" && rand() > 0.36 + player.catching * 0.0065;
  if (drop) delete shot.ball.out;
  const boundary = shot.ball.runs >= 4;
  const caught = shot.ball.out === "Caught";
  const release =
    pickup +
    0.86 -
    player.reaction * 0.006 +
    (drop ? 1.25 : 0) +
    (dive ? 1.32 - player.agility * 0.006 : 0);
  const { arm, relay } =
    boundary || caught
      ? { arm: throwPlan(player, point, 0.5), relay: null }
      : route(point, lead, release, points, players, rand);
  const backup =
    order.find((v) => v.i !== lead && v.i !== relay?.i && v.i < 9)?.i ??
    order.find((v) => v.i !== lead)?.i ??
    -1;
  const arrival = (relay?.release ?? release) + arm.duration;
  const deadline = boundary ? flight : caught ? pickup : arrival + arm.recovery;
  return {
    point,
    path: shot.path,
    lead,
    backup,
    relay,
    dive,
    flight,
    pickup,
    release,
    arm,
    arrival,
    deadline,
    boundary,
    caught,
    catchHeight,
    drop,
    player,
    points,
    players,
  };
}
export type Chase = ReturnType<typeof chase>;
export function runningTime(a: Player, b: Player) {
  return 4.72 - 0.021 * Math.min(a.running, b.running);
}
export class Runs {
  lastHome = -Infinity;
  completed = 0;
  start = Infinity;
  queued = false;
  won = false;
  constructor(
    public duration: number,
    public need = Infinity,
  ) {}
  call(t: number) {
    if (this.won) return;
    if (this.start === Infinity) this.start = t;
    else this.queued = true;
  }
  stop() {
    this.queued = false;
  }
  progress(t: number) {
    return clamp((t - this.start) / this.duration);
  }
  advance(t: number) {
    while (t >= this.start + this.duration) {
      this.lastHome = this.start + this.duration;
      this.completed++;
      this.won = this.completed >= this.need;
      this.start =
        this.queued && !this.won ? this.start + this.duration : Infinity;
      this.queued = false;
    }
  }
  finish(ball: Ball, s: Inn, ch: Chase) {
    if (ch.caught || ch.boundary) return;
    this.advance(ch.deadline);
    ball.runs = this.completed;
    if (!this.won && this.start < ch.deadline) {
      // At the instant the wicket falls, the runner nearest that end is at risk.
      const crossed = this.progress(ch.deadline) >= 0.5;
      const swapped = !!((this.completed + Number(crossed)) % 2);
      ball.out = "Run out";
      ball.crossed = crossed;
      ball.dismissed = ch.arm.end[1] < 0 !== swapped ? s.striker : s.other;
    }
  }
}
export function autoCall(r: Runs, c: Chase, t: number, margin: number) {
  if (c.boundary || c.caught || r.won || r.start !== Infinity) return;
  // Runners can react to a missed throw only once it reaches the wicket.
  const estimate = c.arrival + (t >= c.arrival ? c.arm.recovery : 0.18);
  if (t + r.duration + margin < estimate) r.call(t);
}
export function stage(c: Chase, t: number) {
  if (c.boundary) return "To the rope";
  if (c.caught && t >= c.pickup - 0.28)
    return c.dive
      ? "Diving catch"
      : c.catchHeight > 1.65
        ? "Overhead catch"
        : c.catchHeight < 0.72
          ? "Low catch"
          : "Caught";
  if (!c.drop && Math.hypot(...c.point) > 72 && Math.abs(t - c.pickup) < 0.36)
    return "Boundary save";
  if (c.dive && t >= c.pickup - 0.35 && t < c.pickup + 0.42)
    return "Diving stop";
  if (t < c.pickup) return "Chasing";
  if (c.caught) return "Caught";
  if (t < c.release) return c.drop ? "Dropped!" : "Picking up";
  if (c.relay && t < c.relay.release)
    return t < c.relay.receive ? "Relay throw" : "Transferring";
  if (t < c.arrival) return "Throwing";
  return c.arm.wide
    ? "Wide throw"
    : c.arm.direct
      ? "Direct hit"
      : "At the stumps";
}
export type Live = {
  settle?: number;
  ch: Chase;
  runs: Runs;
  time: number;
  angle: number;
  loft: boolean;
};
// Sampling the same timeline as the run-out decision keeps the ball and stumps in sync.
export function ballAt(c: Chase, t: number, loft: boolean) {
  const { arm, relay } = c;
  function arc(a: Point, b: Point, start: number, end: number, h: number) {
    const f = clamp((t - start) / Math.max(0.001, end - start));
    return { position: mix(a, b, f), height: h * 4 * f * (1 - f) };
  }
  if (c.path && (t < c.flight || c.boundary)) {
    if (c.path.arc) return shotSample(c.path, Math.min(t, c.flight));
    const pos = travelAt(c.path, Math.min(t, c.flight));
    return {
      position: mix(
        c.path.origin ?? [0, -10],
        c.point,
        pos.distance /
          Math.max(0.001, dist(c.path.origin ?? [0, -10], c.point)),
      ),
      height: pos.height,
    };
  }
  if (t < c.flight || c.boundary)
    return arc([0, -10], c.point, 0, c.flight, loft ? 29 : 3);
  if (t < c.release || c.caught) {
    if (c.caught) {
      return {
        position: c.point,
        height: c.catchHeight,
      };
    }
    return {
      position: c.point,
      height: c.drop
        ? Math.max(
            0,
            (c.catchHeight || 1.2) * (1 - clamp((t - c.pickup) / 0.35)),
          )
        : 0,
    };
  }
  if (relay && t < relay.release) {
    const off: Point = [relay.point[0] + relay.miss, relay.point[1]];
    if (t < relay.receive)
      return arc(c.point, off, c.release, relay.receive, 8);
    return arc(off, relay.point, relay.receive, relay.release, 0);
  }
  const landing: Point = [arm.error, arm.end[1]];
  if (t < c.arrival)
    return arc(
      relay?.point ?? c.point,
      landing,
      relay?.release ?? c.release,
      c.arrival,
      Math.min(14, arm.duration * 8),
    );
  return arm.direct
    ? { position: arm.end, height: 0 }
    : arc(landing, arm.end, c.arrival, c.deadline, arm.wide ? 2 : 0);
}
