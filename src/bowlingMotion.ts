import { Euler, Quaternion } from "three";
import { createRig, ease, soleHeight } from "./rig";
import { vec, type Vec } from "./world";
import type { Player } from "./engine";
import { runUpMs } from "./tempo";
import { RELEASE_Z } from "./crease";

export const paceActions = [
  "Fast",
  "Medium pace",
  "Side-on",
  "Front-on",
  "Sling",
] as const;
export type PaceAction = (typeof paceActions)[number];
export type Arm = 1 | -1;
export type Action = {
  style: PaceAction | "Spin";
  arm: Arm;
  variation: number;
};
export const spinNames = [
  "Off spin",
  "Slider",
  "Googly",
  "Leg break",
  "Top spin",
  "Arm ball",
  "Flipper",
  "Carrom ball",
];
export function actionFor(
  player: Player,
  variation: number,
  choice?: PaceAction,
): Action {
  return {
    style: player.spin
      ? "Spin"
      : (choice ?? (player.role === "AR" ? "Medium pace" : "Fast")),
    arm: player.bowlingArm === -1 ? -1 : 1,
    variation,
  };
}
export function actionLabel(player: Player, choice?: PaceAction) {
  const a = actionFor(player, 0, choice);
  return (a.arm === -1 ? "Left" : "Right") + "-arm " + a.style.toLowerCase();
}

// Slot is measured from vertical, run speed in metres per second.
// A side-on action holds the shoulders closed longer than the hips.
const profiles = {
  Fast: { slot: 0.13, coil: 1.02, speed: 6.3, tilt: 0.24, whip: 1 },
  "Medium pace": {
    slot: 0.24,
    coil: 0.82,
    speed: 4.85,
    tilt: 0.17,
    whip: 0.84,
  },
  "Side-on": { slot: 0.22, coil: 1.38, speed: 5.95, tilt: 0.29, whip: 0.96 },
  "Front-on": { slot: 0.11, coil: 0.53, speed: 6.1, tilt: 0.16, whip: 0.98 },
  Sling: { slot: 0.88, coil: 0.96, speed: 6.25, tilt: 0.4, whip: 1.04 },
  Spin: { slot: 0.23, coil: 1.15, speed: 3.15, tilt: 0.18, whip: 0.71 },
};
// Release slot, wrist layback, forearm roll, finger emphasis, seam angle,
// and spin rate. Opposite signs reverse the rolling finger / seam plane.
const releases = [
  [0.06, 0.12, 0.86, 1, 0.86, 126],
  [0.16, -0.23, -0.36, -0.5, 0.14, 88],
  [-0.12, 0.41, 1.48, -1, -0.68, 148],
  [0.13, 0.36, -1.22, -1, -0.92, 159],
  [-0.16, 0.22, 0.12, 0.44, 0.05, 172],
  [0.02, -0.08, 0.05, 0.16, 0.23, 58],
  [0.33, -0.32, -0.91, -0.86, -0.16, 141],
  [0.08, -0.14, 0.68, -0.67, 0.66, 114],
];
const seamAngles = [0.04, 0, 0.08, 0.33, -0.32, 0.32, -0.62, 0.62];
const step = (a: number, b: number, t: number) => ease((t - a) / (b - a));
const mix = (a: number, b: number, w: number) => a + (b - a) * w;
const arc = (x: number) => Math.sin(Math.PI * Math.max(0, Math.min(1, x)));
const down = vec(0, -1, 0),
  axis = vec(0, 1, 0),
  vertical = vec(0, 0, 1);
export const ballGrip = vec(0, -0.084, 0.024);

// All action clocks are in seconds relative to finger release. The short
// broadcast run-in shows only the final approach. Inputs keep their timing.
export function bowlingPose(action: Action, seconds: number, batting: boolean) {
  const { style, arm: s, variation: v } = action,
    p = profiles[style],
    spin = style === "Spin";
  const duration = runUpMs(batting) * 0.001;
  const t = Math.max(-duration, Math.min(0.85, seconds));
  const takeoff = spin ? -0.344 : -0.382,
    back = spin ? -0.226 : -0.209,
    front = spin ? -0.123 : -0.092;
  const approach = -duration + 0.05;
  const accel = (takeoff - approach) * 0.72;
  const speed = p.speed * (v === 3 && !spin ? 0.94 : 1);
  // Integrate a smooth acceleration, cruise through the bound, then brake.
  const position = (u: number) => {
    if (u >= 0) return speed * 0.325 * (1 - Math.exp(-u / 0.325));
    if (u >= approach + accel) return speed * u;
    const a = Math.max(0, (u - approach) / accel);
    return speed * (approach + accel * 0.5 + accel * (a ** 3 - 0.5 * a ** 4));
  };
  const z = position(t);
  const running = step(approach, approach + accel, t);
  const prepare = step(-duration, approach + 0.07, t);
  const gather = step(Math.max(approach, takeoff - 0.2), takeoff + 0.09, t);
  const settle = step(0.14, 0.68, t);
  const jump = arc((t - takeoff) / (back - takeoff));
  const force = arc((t - back) / 0.115);
  const brace = step(front, 0, t) * (1 - step(0.045, 0.205, t));
  const turn = step(front - 0.05, 0.082, t);
  const coil = gather * (1 - step(front - 0.005, 0.065, t));
  const pivot = step(front, 0.19, t) * (spin ? 1.14 : 0.57);
  const stride = (spin ? 1.52 : 2.65) * (batting ? 0.83 : 1);
  const cycle = (z - position(takeoff)) / stride;
  const pump = Math.sin(2 * Math.PI * cycle) * running * (1 - gather);
  const bob =
    0.034 * Math.sin(cycle * 2 * Math.PI) ** 2 * running * (1 - gather);
  const lift = (spin ? 0.042 : 0.126) * jump;
  const hip =
    0.88 +
    0.025 * running -
    0.038 * prepare * (1 - running) +
    bob -
    0.065 * force -
    0.048 * gather +
    0.073 * brace -
    0.048 * arc(t / 0.28) +
    0.045 * settle;
  const yaw =
    s *
    (-p.coil * coil + turn * (spin ? 1.19 : 0.91) * (1 - settle) + pump * 0.17);
  const lean =
    -0.06 -
    0.2 * running * (1 - gather) +
    0.105 * coil -
    0.56 * step(-0.048, 0.134, t) * (1 - settle);
  const roll =
    s *
    (p.tilt * step(back, 0.006, t) * (1 - step(0.07, 0.37, t)) - 0.085 * coil);
  const hipLead =
    s *
    (-0.43 * p.coil * gather * (1 - step(back, 0.006, t)) +
      0.51 * step(back, 0.018, t) * (1 - settle));
  const foot = (side: number) => {
    const lead = side === -s;
    const phase = cycle + (lead ? 0.23 : 0.73);
    const u = phase - Math.floor(phase);
    const swing = Math.max(0, (u - 0.26) / 0.74);
    const flight = arc(swing);
    let ankle = (u - 0.13 - ease(swing)) * stride;
    let h = (spin ? 0.146 : 0.245) * flight ** 2;
    let toe = -flight * 0.58;
    const active = step(approach, approach + accel * 0.66, t);
    ankle = mix(0.095 * side * s, ankle, active);
    h *= active;
    toe *= active;
    // The approach ends in a leap off the non-bowling leg. Anchor each
    // subsequent plant in world distance, not in the moving pelvis frame.
    const plant = lead ? front : back;
    const pin = position(plant) + (lead ? (spin ? 0.4 : 0.49) : 0.27);
    const from = lead ? takeoff : takeoff - 0.095;
    const landing = step(from, plant, t);
    if (t >= from) {
      const at = (t - from) / (plant - from);
      ankle = mix(ankle, z - pin, landing);
      h = h * (1 - landing) + (lead ? 0.29 : 0.105) * arc(at) ** 2;
      toe = toe * (1 - landing) - 0.28 * arc(at);
    }
    const leave = lead ? 0.067 : front - 0.025;
    const next = lead ? 0.405 : 0.198;
    if (t > leave) {
      const at = (t - leave) / (next - leave);
      const followPin = position(next) + (lead ? 0.135 : 0.255);
      const w = step(leave, next, t);
      ankle = z - mix(pin, followPin, w);
      h = (lead ? 0.18 : 0.457) * arc(at) ** 2;
      toe = -(lead ? 0.39 : 1.08) * arc(at);
      const rest = step(next + 0.01, lead ? 0.71 : 0.49, t);
      ankle = mix(ankle, lead ? -0.11 : 0.11, rest);
    }
    // During the bound tuck the swinging foot under the hip. An
    // unreachable airborne ankle would drag the pelvis toward the turf.
    if (h > 0) ankle = Math.max(-0.5, Math.min(0.57, ankle));
    return {
      anchor: vec(0.125 * side, soleHeight + h + lift, ankle),
      yaw: side * -0.07 + s * (lead ? pivot * (1 - settle) : -0.81 * coil),
      roll: toe,
    };
  };
  const feet = [foot(-1), foot(1)];
  const [slot, layback, rollAmount, digit, seam, rpm] = spin
    ? (releases[v] ?? releases[0])
    : [
        0,
        0.17,
        v === 6 ? 1.13 : v === 7 ? -1.13 : 0.16,
        0.34,
        seamAngles[v] ?? 0,
        v >= 6 ? 103 : 62,
      ];
  const rotation = step(-0.092, 0.065, t);
  const snap = step(-0.044, 0.03, t);
  const flick = arc((t + 0.05) / 0.103);
  const cock =
    layback * step(-0.225, -0.062, t) * (1 - snap) - 0.41 * snap * (1 - settle);
  const twist = s * rollAmount * (rotation - 0.2 * gather) * (1 - settle);
  // Arm axis sweeps from low behind the hip to overhead and across the
  // body. The derivative peaks at release, with an almost straight elbow.
  const releaseAngle =
    (step(-0.28, -0.096, t) - 1) * 1.05 +
    Math.atan(23 * t * p.whip) * 1.49 +
    1.15 * step(0.045, 0.24, t);
  const slotAngle = s * (p.slot + slot) * (0.5 + 0.5 * step(-0.17, -0.02, t));
  const plane = new Quaternion().setFromAxisAngle(vertical, -slotAngle);
  const radius = vec(
    0,
    Math.cos(releaseAngle),
    -Math.sin(releaseAngle),
  ).applyQuaternion(plane);
  const armPhase = step(takeoff + 0.055, -0.17, t);
  const after = step(0.107, 0.39, t);
  const bowling = vec(
    s * (0.09 - 0.13 * prepare),
    -0.49 + 0.21 * prepare + 0.13 * pump,
    -0.23 - 0.18 * prepare + 0.24 * pump,
  );
  bowling.lerp(vec(-0.17 * s, 0.032, -0.32), gather);
  bowling.lerp(radius.multiplyScalar(0.677), armPhase);
  bowling.lerp(vec(-s * 0.39, -0.35, -0.25), after);
  bowling.lerp(vec(0.09 * s, -0.615, -0.09), settle);
  const guide = vec(-s * 0.09, -0.55 - 0.11 * pump, -0.185 - 0.31 * pump);
  guide.lerp(vec(0.044 * s, 0.594, -0.27), step(takeoff - 0.104, back, t));
  guide.lerp(vec(0.17 * s, -0.39, -0.28), step(back, 0.014, t));
  guide.lerp(vec(-0.22 * s, -0.48, 0.32), step(-0.012, 0.16, t));
  guide.lerp(vec(-0.094 * s, -0.61, -0.09), settle);
  const wrist = plane
    .multiply(
      new Quaternion().setFromAxisAngle(
        vec(1, 0, 0),
        Math.PI - releaseAngle + cock,
      ),
    )
    .multiply(new Quaternion().setFromAxisAngle(axis, twist));
  const carry = new Quaternion().setFromUnitVectors(
    down,
    bowling.clone().normalize(),
  );
  carry.slerp(wrist, armPhase * (1 - after));
  const curl = 0.83 * (1 - step(-0.018, 0.026, t)) + 0.17 * settle;
  return {
    t,
    z,
    hip: hip + lift,
    yaw,
    lean,
    roll,
    hipLead,
    feet,
    arm: s,
    guide,
    bowling,
    wrist: carry,
    twist,
    curl,
    digit: digit * flick,
    seam: s * seam,
    spinRate: rpm,
    held: t < 0,
    phase:
      t < approach
        ? "mark"
        : t < takeoff
          ? "approach"
          : t < back
            ? "bound"
            : t < front
              ? "back"
              : t < 0
                ? "brace"
                : "recovery",
  };
}
export type BowlingPose = ReturnType<typeof bowlingPose>;

// Sample the same bounded leg and spine solve once per release style. Body
// dimensions are common to all players. No per-frame rig or readback.
const calibration = new Map<string, Vec>();
let model: ReturnType<typeof createRig> | undefined;
export function releaseSocket(action: Action) {
  const key = action.style + action.arm + ":" + action.variation;
  const known = calibration.get(key);
  if (known) return known;
  const rig = (model ??= createRig()),
    b = bowlingPose(action, 0, false);
  rig.limbs.forEach((l, i) => l.anchor.copy(b.feet[i].anchor));
  const rotation = new Quaternion().setFromEuler(
    new Euler(b.lean, b.yaw, b.roll, "YXZ"),
  );
  rig.body(vec(0, b.hip, 0), rotation, new Quaternion(), undefined, b.hipLead);
  const socket = rig.limbs[b.arm > 0 ? 1 : 0].socket
    .clone()
    .add(b.bowling)
    .add(ballGrip.clone().applyQuaternion(b.wrist));
  calibration.set(key, socket);
  return socket;
}
export function bowlingRoot(action: Action, b: BowlingPose, releaseX: number) {
  const socket = releaseSocket(action);
  return vec(releaseX + socket.x, 0, RELEASE_Z + socket.z + b.z);
}
export function recoveryPoint(
  action: Action,
  releaseX: number,
  sign: number,
): [number, number] {
  const p = bowlingRoot(
    action,
    bowlingPose(action, 0.85, false),
    releaseX * sign,
  );
  return [p.x * sign, -p.z];
}

// The seam is fixed in the hand until the fingers let go. Rotate about
// the tilted spin axis from the same orientation during free flight.
const wristAtRelease = new Map<string, Quaternion>();
export function seamFrame(
  action: Action,
  b: BowlingPose,
  flight: number,
  out: Quaternion,
) {
  const key = action.style + action.arm + ":" + action.variation;
  let reference = wristAtRelease.get(key);
  if (!reference) {
    reference = bowlingPose(action, 0, false).wrist.invert();
    wristAtRelease.set(key, reference);
  }
  const seam = new Quaternion().setFromEuler(
    new Euler(0, b.seam, Math.PI / 2, "YXZ"),
  );
  if (b.held)
    return out
      .setFromAxisAngle(axis, Math.PI)
      .multiply(b.wrist)
      .multiply(reference)
      .multiply(seam);
  const spinAxis = vec(
    1,
    action.style === "Spin" ? Math.sin(b.seam) * 1.65 : 0.06,
    -Math.sin(b.seam),
  ).normalize();
  return out
    .setFromAxisAngle(spinAxis, b.spinRate * flight)
    .multiply(new Quaternion().setFromAxisAngle(axis, Math.PI))
    .multiply(seam);
}
