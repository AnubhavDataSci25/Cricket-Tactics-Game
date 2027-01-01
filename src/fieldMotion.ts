import { Vector3, Quaternion, Euler } from "three";
import { accelerationTime, reaction, sprint, type Point } from "./field";
import { clamp, type Chase } from "./live";
import { ease, runningStep, soleHeight } from "./rig";
import { shotSample } from "./physics";

const pi = Math.PI,
  v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const turn = (a: number, b: number, t: number) =>
  a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
const face = (x: number, z: number) => Math.atan2(-x, -z);
const windowAt = (t: number, a: number, b: number) => ease((t - a) / (b - a));
const world = (p: Point, sign: number, y = 0) => v(p[0] * sign, y, -p[1]);
const forward = (a: number) => v(-Math.sin(a), 0, -Math.cos(a));
export type Move =
  | "Ready"
  | "Chase"
  | "Shuffle"
  | "Low catch"
  | "Chest catch"
  | "Overhead catch"
  | "Running catch"
  | "Diving catch"
  | "Slide"
  | "Lateral dive"
  | "Forward dive"
  | "Boundary save"
  | "Pickup"
  | "One hand"
  | "Drop"
  | "Overarm"
  | "Underarm"
  | "Relay"
  | "Receive"
  | "Keep"
  | "Run";
export function basePose(root: Vector3, yaw: number, move: Move = "Ready") {
  return {
    root,
    yaw,
    move,
    pitch: 0,
    lean: -0.28,
    twist: 0,
    roll: 0,
    hip: 0.84,
    look: 0,
    gaze: 0,
    hipLead: 0,
    hands: [v(-0.31, 0.73, -0.32), v(0.31, 0.73, -0.32)],
    curl: [0.12, 0.12],
    wrist: [0, 0],
    elbow: 0,
    feet: [v(-0.18, soleHeight, 0), v(0.18, soleHeight, 0)],
    toe: [0, 0],
    hold: 0,
    grip: undefined as Vector3 | undefined,
    bat: undefined as Quaternion | undefined,
    speed: 0,
    dive: 0,
    reach: 0,
  };
}
export type FieldPose = ReturnType<typeof basePose>;

// Use distance as the gait clock. Moving sideways rotates the leg path under
// a torso which continues to watch the ball.
export function locomotion(
  a: FieldPose,
  distance: number,
  speed: number,
  bearing: number,
  drive: number,
) {
  const run = ease(speed / 5.4),
    weight = ease(speed / 1.65);
  const side = Math.sin(a.yaw - bearing),
    along = Math.cos(a.yaw - bearing);
  const beat = Math.sin((pi * distance) / 1.6);
  a.speed = speed;
  a.lean -= 0.14 * drive + 0.085 * run;
  a.roll = side * weight * 0.16;
  a.twist = beat * 0.19 * run;
  a.hipLead = -a.twist * 0.5;
  a.hip += 0.056 * run - 0.046 * drive + 0.026 * run * beat * beat;
  for (let i = 0; i < 2; i++) {
    const s = i * 2 - 1,
      foot = runningStep(distance, s);
    const u = (distance / 1.44 + (s > 0 ? 0.5 : 0)) % 1;
    const z = 1.44 * (u - 0.21 - ease((u - 0.42) / 0.58));
    const back = mix(z, foot.z, run) * weight;
    a.feet[i].set(
      s * (0.18 - 0.07 * run) - back * side,
      soleHeight +
        weight *
          mix(
            0.105 * Math.sin(pi * clamp((u - 0.42) / 0.58)) ** 2,
            foot.y,
            run,
          ),
      back * along,
    );
    a.toe[i] = foot.roll * run;
    const pump = beat * s;
    a.hands[i].lerp(
      v(s * (0.28 + 0.055 * side), 0.99 + 0.17 * pump, -0.13 - 0.45 * pump),
      weight,
    );
  }
}

// World transform shared by the IK solve, held ball and throw endpoints.
export function rootFrame(a: FieldPose) {
  return new Quaternion().setFromEuler(new Euler(a.pitch, a.yaw, 0, "YXZ"));
}
export function handWorld(a: FieldPose, i: number) {
  return a.hands[i]
    .clone()
    .add(gripOffset)
    .applyQuaternion(rootFrame(a))
    .add(a.root);
}
// The centre of the ball rests outside the wrist, against the fingers.
export const gripOffset = v(0, 0, -0.056);
function local(a: FieldPose, p: Vector3) {
  return p.clone().sub(a.root).applyQuaternion(rootFrame(a).invert());
}
export function gather(
  a: FieldPose,
  p: Vector3,
  w: number,
  one: boolean,
  curl: number,
) {
  const centre = local(a, p).sub(gripOffset);
  a.reach = w;
  for (let i = 0; i < 2; i++) {
    if (one && !i) continue;
    const s = 2 * i - 1;
    const target = centre.clone();
    target.x += s * (one ? 0 : 0.055 + 0.115 * (1 - curl));
    a.hands[i].lerp(target, w);
    a.curl[i] = mix(a.curl[i], curl, w);
    a.wrist[i] = w * (centre.y > 1.3 ? -0.82 : 0.64);
  }
}

type Route = {
  socket?: Vector3;
  from: Vector3;
  to: Vector3;
  target: Vector3;
  start: number;
  duration: number;
  ramp: number;
  brake: number;
  length: number;
  bow: number;
  initial: number;
  heading: number;
  facing: number;
  aim: number;
  event: number;
  release: number;
  move: Move;
  primary: boolean;
  relay: boolean;
  receiver: boolean;
  under: boolean;
  dive: boolean;
  slide: boolean;
};
const routes = new WeakMap<Chase, { sign: number; plans: Route[] }>();
export function planField(ch: Chase, sign: number) {
  const old = routes.get(ch);
  if (old?.sign === sign) return old.plans;
  const plans = ch.points.map((p, i): Route => {
    const primary = i === ch.lead,
      relay = i === ch.relay?.i;
    const receiver =
      !primary &&
      !relay &&
      !ch.boundary &&
      !ch.caught &&
      i === (ch.arm.end[1] < 0 ? 9 : 10);
    const from = world(p, sign),
      initial = face(-from.x, 10 - from.z);
    const player = ch.players[i],
      start = reaction(player);
    const event = primary
      ? ch.pickup
      : relay
        ? ch.relay!.receive
        : receiver
          ? ch.arrival
          : Infinity;
    const release =
      primary && !ch.boundary && !ch.caught
        ? ch.release
        : relay
          ? ch.relay!.release
          : Infinity;
    const flightHeight =
      primary && ch.path?.arc && ch.flight < ch.path.airborne
        ? shotSample(ch.path, ch.flight).height
        : 0;
    const target = primary
      ? world(
          ch.point,
          sign,
          Math.max(
            0.082,
            0.043 + (ch.caught || ch.drop ? ch.catchHeight : flightHeight),
          ),
        )
      : relay
        ? world(
            [ch.relay!.point[0] + ch.relay!.miss, ch.relay!.point[1]],
            sign,
            1.21,
          )
        : receiver
          ? world([ch.arm.error, ch.arm.end[1]], sign, 0.54)
          : from.clone();
    const ball = world(ch.point, sign),
      aimAt = world(primary && ch.relay ? ch.relay.point : ch.arm.end, sign);
    const diff = target.clone().sub(from),
      lengthTo = Math.hypot(diff.x, diff.z);
    const toward = lengthTo > 0.05 ? face(diff.x, diff.z) : initial;
    const catchAttempt = primary && (ch.caught || ch.drop);
    const boundarySave =
      primary && !ch.boundary && Math.hypot(...ch.point) > 72;
    const dive = primary && ch.dive && !ch.boundary;
    const lateral = Math.abs(Math.sin(toward - initial)) > 0.58;
    const slide =
      dive && !catchAttempt && (boundarySave || (!lateral && lengthTo > 6));
    const incoming = relay
      ? ball
      : receiver
        ? world(ch.relay?.point ?? ch.point, sign)
        : v(0, 0, 10);
    const watch = face(incoming.x - target.x, incoming.z - target.z);
    const facing = dive
      ? toward
      : catchAttempt || relay || receiver
        ? watch
        : turn(toward, watch, 0.23);
    let move: Move = relay
      ? "Relay"
      : receiver
        ? "Receive"
        : !primary || ch.boundary
          ? "Chase"
          : ch.drop
            ? "Drop"
            : catchAttempt
              ? dive
                ? "Diving catch"
                : target.y < 0.75
                  ? "Low catch"
                  : target.y > 1.68
                    ? "Overhead catch"
                    : lengthTo > 4
                      ? "Running catch"
                      : "Chest catch"
              : boundarySave
                ? "Boundary save"
                : slide
                  ? "Slide"
                  : dive
                    ? lateral
                      ? "Lateral dive"
                      : "Forward dive"
                    : lengthTo > 3
                      ? "One hand"
                      : "Pickup";
    const offset =
      dive && !slide
        ? 1.01
        : slide
          ? 0.73
          : target.y > 1.85
            ? 0.22
            : target.y < 0.55
              ? 0.49
              : 0.425;
    const to = target.clone().addScaledVector(forward(facing), -offset);
    to.y = 0;
    if (!Number.isFinite(event)) {
      to.copy(from);
      if (i === ch.backup) to.lerp(ball, 0.58);
      else if (i === 9 || i === 10) to.z = i === 9 ? 12 : -11;
      else if (from.distanceTo(ball) < 22) to.lerp(ball, 0.16);
    }
    const length = to.distanceTo(from),
      heading = length > 0.02 ? face(to.x - from.x, to.z - from.z) : initial;
    const aim = face(aimAt.x - to.x, aimAt.z - to.z),
      under = to.distanceTo(aimAt) < 13 && !relay;
    const ramp = accelerationTime(player),
      brake = dive ? 0.08 : 0.24;
    const natural = length / sprint(player) + (ramp + brake) / 2;
    const duration =
      primary && ch.boundary
        ? natural
        : Math.max(
            0.04,
            natural * 0.84,
            Math.min(event - start, Math.max(0.34, natural)),
          );
    // Steer around a teammate or the wicket instead of following a straight
    // segment through it. The lateral excursion vanishes at both endpoints.
    let bow = 0;
    if (length > 2) {
      const dx = (to.x - from.x) / length,
        dz = (to.z - from.z) / length;
      for (const other of [...ch.points, [0, 10], [0, -10]]) {
        const x = other[0] * sign - from.x,
          z = -other[1] - from.z;
        const u = (x * dx + z * dz) / length,
          gap = x * dz - z * dx;
        if (u > 0.07 && u < 0.93 && Math.abs(gap) < 1.15) {
          bow =
            (gap >= 0 ? -1 : 1) *
            Math.min(2, (1.22 - Math.abs(gap)) / Math.sin(pi * u));
          break;
        }
      }
    }
    return {
      from,
      to,
      target,
      start,
      duration,
      ramp,
      brake,
      length,
      bow,
      initial,
      heading,
      facing,
      aim,
      event,
      release,
      move,
      primary,
      relay,
      receiver,
      under,
      dive,
      slide,
    };
  });
  routes.set(ch, { sign, plans });
  return plans;
}

function approach(r: Route, t: number) {
  const { duration, length } = r,
    dt = Math.max(0, Math.min(duration, t - r.start));
  const accel = Math.min(r.ramp, duration * 0.44),
    brake = Math.min(r.brake, duration * 0.4);
  const top = length / (duration - (accel + brake) * 0.5);
  const s =
    dt < accel
      ? (top * dt * dt) / (2 * accel)
      : dt > duration - brake
        ? length - (top * (duration - dt) ** 2) / (2 * brake)
        : top * (dt - accel / 2);
  const speed = top * Math.min(1, dt / accel, (duration - dt) / brake);
  const u = length ? s / length : 0,
    shift = r.bow * Math.sin(u * pi);
  const root = r.from.clone().lerp(r.to, u);
  root.x -= Math.cos(r.heading) * shift;
  root.z += Math.sin(r.heading) * shift;
  const bearing =
    r.heading +
    Math.atan2(r.bow * pi * Math.cos(u * pi), Math.max(0.1, length));
  const shuffle =
    length < 2.5 && Math.abs(Math.sin(r.initial - r.heading)) > 0.45;
  const moving = turn(
    r.initial,
    bearing,
    windowAt(t, r.start - 0.08, r.start + 0.24) * (shuffle ? 0.18 : 1),
  );
  const yaw = turn(
    moving,
    r.facing,
    windowAt(t, r.event - 0.42, r.event - 0.035),
  );
  const a = basePose(
    root,
    yaw,
    shuffle ? "Shuffle" : speed > 0.12 ? "Chase" : "Ready",
  );
  locomotion(a, s, speed, bearing, Math.sin(pi * clamp(dt / accel)));
  a.gaze = turn(0, r.facing - a.yaw, 0.6) * 0.52;
  return a;
}

// Rotate around the pelvis. At contact the torso and hips are just above
// the grass. The trailing legs fold and the arms cushion the fall.
export function divePose(
  a: FieldPose,
  w: number,
  height: number,
  side: number,
) {
  a.dive = w;
  a.pitch = -1.48 * w;
  a.lean = mix(a.lean, -0.04, w);
  a.roll += side * 0.23 * w;
  a.look += 1.04 * w;
  a.hip = mix(a.hip, 0.87, w);
  const centre = mix(a.hip, Math.max(0.245, height + 0.065), w);
  a.root.y = Math.max(0, centre - a.hip * Math.cos(a.pitch));
  a.root.addScaledVector(forward(a.yaw), a.hip * Math.sin(a.pitch));
  a.hands[0].lerp(v(-0.32, 1.54, -0.15), w);
  for (let i = 0; i < 2; i++) {
    a.feet[i].lerp(v((i * 2 - 1) * 0.195, 0.08, 0.14 + 0.12 * i), w);
    a.toe[i] -= 0.78 * w;
  }
}
function throwPose(a: FieldPose, r: Route, dt: number) {
  const under = r.under;
  const ready = windowAt(
      dt,
      -Math.min(0.31, r.release - r.event - 0.012),
      -0.14,
    ),
    snap = windowAt(dt, -0.14, 0),
    follow = windowAt(dt, 0, 0.24);
  const cast = ready * (1 - windowAt(dt, 0.19, 0.5));
  if (cast <= 0) return;
  a.move = r.relay ? "Relay" : under ? "Underarm" : "Overarm";
  a.lean = mix(a.lean, under ? -0.47 : -0.025 - 0.56 * follow, cast);
  a.hip = mix(a.hip, under ? 0.75 : 0.9 - 0.12 * follow, cast);
  a.twist = mix(a.twist, -0.74 + 0.8 * snap + 0.53 * follow, cast);
  a.hipLead = cast * (0.4 * windowAt(dt, -0.21, -0.08) - 0.17);
  a.elbow = cast * (under ? -0.15 : 1.17);
  const release = under ? v(0.26, 0.63, -0.55) : v(0.25, 1.81, -0.31);
  const wrist = (under ? v(0.36, 0.49, 0.29) : v(0.45, 1.49, 0.39)).lerp(
    release,
    snap,
  );
  wrist.y += (under ? -0.17 : 0.22) * Math.sin(pi * snap);
  wrist.lerp(under ? v(0.12, 1.13, -0.58) : v(-0.24, 0.95, -0.6), follow);
  a.hands[1].lerp(wrist, cast);
  a.hands[0].lerp(v(-0.24, 1.28 - 0.46 * snap, -0.63 + 0.82 * snap), cast);
  a.curl[1] = (1 - windowAt(dt, -0.01, 0.065)) * cast;
  a.wrist[1] = cast * (0.42 - 0.89 * snap);
  for (let i = 0; i < 2; i++)
    a.feet[i].lerp(
      v((2 * i - 1) * 0.16, soleHeight, (2 * i - 1) * 0.215),
      cast,
    );
}

export function fieldPose(ch: Chase, i: number, t: number, sign: number) {
  const r = planField(ch, sign)[i],
    a = approach(r, t);
  const dt = t - r.event,
    cast = t - r.release;
  if (!Number.isFinite(r.event) || ch.boundary || dt < -0.52) return a;
  const catchAttempt = r.primary && (ch.caught || ch.drop);
  const drop = r.primary && ch.drop;
  const rise = windowAt(dt, 0.12, r.dive ? 0.77 : 0.39);
  const plant = windowAt(dt, -0.4, -0.04);
  const scoop = drop
    ? windowAt(dt, 0.28, 0.58) * (1 - windowAt(dt, 0.68, 0.98))
    : 0;
  const low = 1 - windowAt(r.target.y, 0.15, 1.12);
  const high = windowAt(r.target.y, 1.4, 1.95);
  const bend = low * plant * (1 - rise);
  a.move = r.move;
  a.yaw = turn(
    a.yaw,
    r.aim,
    windowAt(cast, -Math.min(0.42, r.release - r.event), -0.06),
  );
  a.hip = mix(a.hip, 0.438, bend + scoop);
  a.lean = mix(a.lean, -1.29, bend + scoop);
  a.look = -0.36 * bend + 0.45 * high * plant;
  a.gaze *= 1 - plant;
  a.hip += 0.034 * high * plant;
  a.lean += 0.29 * high * plant;
  const jump = Math.max(0, r.target.y - 1.925);
  a.root.y = jump * Math.max(0, 1 - (dt / 0.32) ** 2);
  if (jump > 0) {
    const spring = windowAt(dt, -0.5, -0.33) * (1 - windowAt(dt, -0.33, -0.19));
    a.hip -= spring * 0.14;
    a.toe[1] -= a.root.y * 0.79;
    a.feet[0].z += a.root.y * 0.38;
  }
  if (r.dive) {
    const w = windowAt(dt, -0.33, -0.012) * (1 - windowAt(dt, 0.14, 0.74));
    if (r.slide) {
      a.hip = mix(a.hip, 0.29, w);
      a.roll += 0.49 * w;
      a.feet[0].lerp(v(-0.25, soleHeight, -0.68), w);
      a.feet[1].lerp(v(0.19, soleHeight, 0.45), w);
    } else
      divePose(
        a,
        w,
        mix(r.target.y, 0.15, windowAt(dt, 0, 0.24)),
        r.move === "Lateral dive" ? 1 : 0,
      );
  }
  const one = r.move === "One hand" || r.move === "Lateral dive" || r.slide;
  const weight = windowAt(dt, -0.28, -0.024) * (1 - windowAt(dt, 0.02, 0.27));
  const hands = r.target.clone();
  if (dt < 0 && r.primary && ch.path?.arc) {
    const p = shotSample(ch.path, Math.max(0, t));
    const delta = world(p.position, sign, p.height + 0.043)
      .sub(hands)
      .clampLength(0, 0.16);
    hands.add(delta);
  }
  const close = windowAt(dt, -0.074, 0);
  if (dt > 0 && r.receiver) {
    hands.lerp(
      world(ch.arm.end, sign, 0.56),
      windowAt(t, ch.arrival, ch.deadline),
    );
  }
  if (r.receiver) {
    gather(a, hands, windowAt(dt, -0.26, -0.02), false, close);
    return a;
  }
  const secure = windowAt(dt, 0, 0.125) * (1 - windowAt(cast, -0.29, -0.14));
  if (secure > 0 && !drop) {
    const tucked = v(0.11, a.hip + 0.24 + 0.37 * a.dive, -0.36 + 0.29 * a.dive);
    for (let j = 0; j < 2; j++) {
      a.hands[j].lerp(tucked.clone().add(v((2 * j - 1) * 0.065, 0, 0)), secure);
      a.curl[j] = secure;
    }
  }
  gather(a, hands, weight, one, close);
  if (drop) {
    const fallen = r.target.clone();
    fallen.y = 0.085;
    gather(a, fallen, scoop, true, 1);
    a.curl[0] *= 1 - windowAt(dt, 0, 0.085);
  }
  if (dt >= 0 && (!drop || dt >= 0.58))
    a.hold = one || drop ? 1 : windowAt(cast, -0.31, -0.17);
  if (!catchAttempt || drop) throwPose(a, r, cast);
  return a;
}

// A physical release point plus a ballistic arc constrained to the exact
// throw and relay timestamps used by the scoring engine.
export function returnBall(ch: Chase, t: number, sign: number) {
  const relay = ch.relay,
    second = relay && t >= relay.release;
  const i = second ? relay.i : ch.lead;
  const begin = second ? relay.release : ch.release;
  const end = relay && !second ? relay.receive : ch.arrival;
  const at = Math.min(
    1,
    Math.max(0, (t - begin) / Math.max(0.001, end - begin)),
  );
  const route = planField(ch, sign)[i];
  const start = (route.socket ??= handWorld(
    fieldPose(ch, i, begin, sign),
    1,
  )).clone();
  const dest =
    relay && !second
      ? planField(ch, sign)[relay.i].target
      : world([ch.arm.error, ch.arm.end[1]], sign, 0.54);
  const p = start.lerp(dest, at);
  p.y += Math.min(3.1, 4.905 * (end - begin) ** 2) * at * (1 - at);
  if (t >= ch.arrival && !ch.arm.direct)
    p.lerp(world(ch.arm.end, sign, 0.56), windowAt(t, ch.arrival, ch.deadline));
  return p;
}

export function runnerPose(
  t: number,
  k: number,
  side: number,
  completed: number,
  sign: number,
  duration: number,
  lastHome: number,
  deadline: number,
  wicket: number,
) {
  const dir = side * (completed % 2 ? -1 : 1);
  const next = completed > 0,
    rest = next && k === 0;
  const age = rest ? t - lastHome : k * duration;
  const finish = rest ? 1 : k;
  const early = windowAt(age, 0, 0.29);
  const late = windowAt(finish, 0.854, 1);
  const yaw = dir === 1 ? 0 : pi;
  // Each leg starts with a grounded bat at the previous crease. Complete
  // the pivot over the first stride of the next leg.
  const a = basePose(
    v(-side * 0.94 * sign, 0, 0),
    yaw + (next ? side * sign * pi * (1 - early) : 0),
    "Run",
  );
  const accel = 0.105,
    total = 1 - accel;
  const s =
    (k < accel
      ? (k * k) / (2 * accel)
      : k > 1 - accel
        ? total - (1 - k) ** 2 / (2 * accel)
        : k - accel / 2) / total;
  const start = next ? 7.94 : 9.46;
  a.root.z = dir * mix(start, -7.94, s);
  const speed =
    (clamp(Math.min(k, 1 - k) / accel) * (start + 7.94)) / (duration * total);
  locomotion(a, (start + 7.94) * s, speed, yaw, 1 - early);
  const atRisk =
    dir === wicket && Math.abs(deadline - t - (1 - k) * duration) < 0.32;
  const lunge = rest
    ? 1 - windowAt(age, 0, 0.26)
    : Math.max(next ? 1 - early : 0, late);
  a.hip = mix(a.hip, 0.56, lunge);
  a.lean = mix(a.lean, -0.98, lunge);
  a.look = -0.23 * lunge;
  a.grip = v(0.34, 0.96, -0.13 - 0.21 * Math.cos(10 * pi * s)).lerp(
    v(0.25, 0.423, -0.421),
    lunge,
  );
  a.bat = new Quaternion().setFromEuler(
    new Euler(mix(-0.89, 1.092, lunge), 0, 0.18 * (1 - lunge)),
  );
  const recovering =
    rest && -dir === wicket && Math.abs(deadline - lastHome) < 0.32;
  if ((atRisk && k > 0.76) || recovering) {
    const reach = recovering
      ? 1 - windowAt(age, 0.12, 0.67)
      : windowAt(k, 0.8, 0.986);
    if (recovering) a.yaw = yaw + side * sign * pi * reach;
    divePose(a, reach, 0.19, 0);
    a.lean = mix(a.lean, -0.04, reach);
    a.grip.lerp(v(0.24, 1.43, -0.19), reach);
    a.bat.slerp(new Quaternion().setFromAxisAngle(v(1, 0, 0), 2.99), reach);
    a.root.addScaledVector(forward(a.yaw), -0.24 * reach);
    a.hands[0].lerp(v(-0.31, 1.42, -0.15), reach);
  }
  if (t >= deadline && k > 0 && k < 1) {
    a.look -= 0.41 * windowAt(t, deadline, deadline + 0.18);
    a.gaze = side * 0.68;
  }
  return a;
}

export function keeperPose(
  x: number,
  z: number,
  progress: number,
  point: Vector3,
  delta: number,
  stump: number,
  appeal: boolean,
) {
  const a = basePose(v(x, 0, z), 0, "Keep");
  const rise = windowAt(progress, 0.55, 1);
  const follow = rise * clamp(1 + delta / 0.42);
  const dx = point.x - x;
  const wide = Math.abs(dx) > 0.89 && stump === 0;
  const dive = wide
    ? windowAt(delta, -0.29, 0) * (1 - windowAt(delta, 0.16, 0.86))
    : 0;
  const reach = windowAt(delta, -0.24, -0.01);
  const breakBails = stump ? windowAt(delta, 0.015, stump) : 0;
  const shout = appeal
    ? windowAt(delta, Math.max(0.05, stump), Math.max(0.05, stump) + 0.21)
    : 0;
  a.hip = 0.48 + rise * 0.2 + 0.19 * shout;
  a.lean = -0.78 + 0.29 * rise + 0.41 * shout;
  a.look = -0.085;
  a.root.x +=
    Math.sign(dx) *
    Math.min(Math.abs(dx), wide ? Math.max(0.1, Math.abs(dx) - 0.94) : 1.2) *
    follow *
    (1 - breakBails);
  a.root.z -= breakBails * 0.67;
  a.yaw -= Math.sign(dx) * 1.15 * dive;
  for (let j = 0; j < 2; j++) {
    a.feet[j].x = (2 * j - 1) * 0.27;
    a.hands[j].set((2 * j - 1) * 0.145, 0.33 + rise * 0.29, -0.49);
  }
  if (dive) divePose(a, dive, point.y, Math.sign(dx));
  const target = point.clone().lerp(v(0, 0.715, 10.22), breakBails);
  if (!wide) {
    const low = 1 - windowAt(target.y, 0.14, 0.85);
    a.hip = mix(a.hip, 0.44, low * reach);
    a.lean = mix(a.lean, -1.2, low * reach);
  }
  gather(a, target, reach, false, windowAt(delta, -0.07, 0.005));
  a.hands[0].lerp(v(-0.43, 1.87, -0.12), shout);
  a.curl[0] *= 1 - shout;
  a.hold = shout;
  return a;
}
