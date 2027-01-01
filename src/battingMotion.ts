import { Quaternion, Vector3 } from "three";
import { bladeFrame } from "./blade";
import { shots, stockPower, type Contact } from "./contact";
import { deliveryZ } from "./crease";
import { sample, type Delivery } from "./physics";
import { sequence, bendPath } from "./battingSequence";

type Triple = [number, number, number];
type Stroke = {
  load: Triple; // blade direction at the top of the backlift
  finish: Triple;
  hands: Triple; // finish grip, relative to the batter's origin (metres)
  sink: number;
  turn: number;
  lean: number;
  plant: number;
};
const path = (
  load: Triple,
  finish: Triple,
  hands: Triple,
  sink: number,
  turn: number,
  lean: number,
  plant: number,
): Stroke => ({ load, finish, hands, sink, turn, lean, plant });

// Batter-local coordinates. +X is off side, -Z faces the bowler.
// Ground strokes extend through the gap. Cross-bat strokes wrap around
// the lead shoulder, and defences finish with the blade under the eyes.
export const strokes: Record<string, Stroke> = {
  "Back-foot punch": path(
    [0.47, 0.31, 0.82],
    [0.38, 0.09, -0.92],
    [0.31, 1.08, -0.49],
    0.065,
    0.36,
    -0.07,
    -0.17,
  ),
  "Paddle sweep": path(
    [0.38, -0.24, 0.91],
    [-0.74, -0.14, 0.64],
    [0.04, 0.78, -0.34],
    0.32,
    0.72,
    -0.24,
    0.205,
  ),
  "Straight drive": path(
    [0.45, 0.57, 0.72],
    [0.04, 0.57, -0.88],
    [0.12, 1.28, -0.46],
    0.08,
    0.44,
    -0.15,
    0.15,
  ),
  "Cover drive": path(
    [0.62, 0.5, 0.61],
    [0.58, 0.38, -0.72],
    [0.35, 1.21, -0.49],
    0.12,
    0.23,
    -0.2,
    0.2,
  ),
  "On drive": path(
    [0.33, 0.7, 0.58],
    [-0.46, 0.53, -0.67],
    [-0.07, 1.3, -0.5],
    0.09,
    0.63,
    -0.12,
    0.18,
  ),
  Flick: path(
    [0.4, 0.2, 0.87],
    [-0.9, 0.35, -0.29],
    [-0.16, 1.14, -0.4],
    0.07,
    0.85,
    -0.07,
    0.07,
  ),
  "Square cut": path(
    [0.93, 0.23, 0.33],
    [0.78, 0.25, -0.55],
    [0.44, 1.24, -0.42],
    0.05,
    0.34,
    0.06,
    -0.12,
  ),
  "Late cut": path(
    [0.86, 0.4, 0.34],
    [0.95, -0.15, 0.18],
    [0.42, 1.01, -0.23],
    0.06,
    -0.21,
    0.02,
    -0.1,
  ),
  Pull: path(
    [0.84, 0.39, 0.42],
    [-0.89, 0.26, 0.25],
    [-0.25, 1.29, -0.35],
    0.08,
    1.08,
    0.06,
    -0.16,
  ),
  Hook: path(
    [0.8, 0.58, 0.19],
    [-0.77, 0.37, 0.47],
    [-0.26, 1.53, -0.24],
    0.03,
    1.18,
    0.21,
    -0.18,
  ),
  Sweep: path(
    [0.88, 0.31, 0.38],
    [-0.98, 0.06, -0.18],
    [-0.22, 0.77, -0.48],
    0.36,
    1.01,
    -0.25,
    0.24,
  ),
  "Reverse sweep": path(
    [-0.52, 0.16, -0.82],
    [0.96, 0.13, -0.18],
    [0.43, 0.82, -0.43],
    0.33,
    -0.81,
    -0.24,
    0.21,
  ),
  "Lofted drive": path(
    [0.38, 0.82, 0.52],
    [-0.17, 0.96, -0.26],
    [0.02, 1.55, -0.4],
    0.09,
    0.66,
    0.01,
    0.19,
  ),
  "Leg glance": path(
    [0.32, 0.14, 0.95],
    [-0.64, -0.18, 0.75],
    [-0.13, 1.01, -0.29],
    0.06,
    0.78,
    -0.05,
    0.05,
  ),
  "Square drive": path(
    [0.77, 0.35, 0.56],
    [0.91, 0.23, -0.35],
    [0.45, 1.13, -0.4],
    0.13,
    0.18,
    -0.21,
    0.17,
  ),
  Glide: path(
    [0.66, 0.18, 0.71],
    [0.84, -0.24, 0.47],
    [0.4, 1.02, -0.18],
    0.04,
    -0.29,
    0.03,
    -0.04,
  ),
  Scoop: path(
    [0.24, -0.27, 0.94],
    [-0.32, 0.89, 0.38],
    [-0.07, 1.09, -0.32],
    0.31,
    0.4,
    -0.21,
    0.19,
  ),
  "Slog sweep": path(
    [0.7, 0.64, 0.39],
    [-0.78, 0.61, 0.14],
    [-0.22, 1.24, -0.36],
    0.29,
    1.21,
    -0.14,
    0.24,
  ),
  "Pick-up shot": path(
    [0.43, 0.74, 0.52],
    [-0.65, 0.75, -0.11],
    [-0.18, 1.49, -0.36],
    0.1,
    0.92,
    0.08,
    0.1,
  ),
  "Inside-out drive": path(
    [0.69, 0.66, 0.28],
    [0.56, 0.8, -0.34],
    [0.34, 1.49, -0.31],
    0.12,
    0.42,
    -0.08,
    0.2,
  ),
  "Upper cut": path(
    [0.92, 0.35, 0.2],
    [0.81, 0.52, 0.27],
    [0.42, 1.52, -0.2],
    0.04,
    -0.07,
    0.18,
    -0.14,
  ),
  Ramp: path(
    [0.78, 0.23, 0.56],
    [0.32, 0.62, 0.74],
    [0.29, 1.22, -0.17],
    0.17,
    -0.26,
    0.09,
    0.02,
  ),
  "Forward defence": path(
    [0.34, -0.6, 0.73],
    [0.14, -0.97, -0.15],
    [0.29, 0.86, -0.5],
    0.18,
    0.11,
    -0.28,
    0.22,
  ),
  "Back-foot block": path(
    [0.54, 0.18, 0.8],
    [0.26, -0.95, -0.09],
    [0.31, 1.17, -0.24],
    0.04,
    0.03,
    0.02,
    -0.15,
  ),
};

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const smooth = (n: number) => {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
};
const unit = (v: Triple) => new Vector3(...v).normalize();
const arc = (a: Vector3, b: Vector3, t: number) => {
  const theta = a.angleTo(b);
  if (theta < 0.001) return a;
  return a
    .multiplyScalar(Math.sin((1 - t) * theta))
    .addScaledVector(b, Math.sin(t * theta))
    .normalize();
};
type Swing = {
  delivery?: Delivery | null;
  shot: string;
  progress: number;
  follow: number;
  swingAt: number;
  t: number;
  contact: Contact | null;
  x: number;
  sign: number;
  effort: number;
  battingMode: number;
};
export function battingPose(m: Swing, originZ: number, idleTime = 0) {
  const playing = m.t >= 0;
  const name = playing && strokes[m.shot] ? m.shot : "Straight drive";
  const pose = strokes[name];
  const [angle, height, line, , tilt] = shots[name];
  const hit = playing ? m.contact : null;
  const power = clamp((hit?.power ?? m.effort ?? stockPower) / 100);
  const loft = m.battingMode === 1;
  const block = m.battingMode === 2;
  const flight = playing ? m.progress : -1;
  const start = m.swingAt;
  const hitTime =
    hit?.impactAt ?? 0.115 + (hit?.miss && start !== -1 ? start : 0);
  const dt = playing && start !== -1 ? m.follow - hitTime : -2;
  const duration = Math.max(0.035, hitTime - start);
  const seq = sequence(name, flight, dt, duration, power, hit);
  const {
    release: through,
    end,
    settle,
    coast,
    pressure,
    foot,
    twist,
    wobble,
  } = seq;
  const aim = hit?.target ?? angle;
  const adjustment = Math.atan2(Math.sin(aim - angle), Math.cos(aim - angle));
  const effort = block ? 0.43 : 0.55 + 0.6 * power;
  const trigger =
    smooth((flight + 0.32) / 0.36) * (1 - smooth((flight - 0.04) / 0.33));
  const load = smooth((flight - 0.035) / 0.64);
  const idle = playing ? 0 : 1;
  const breathe = idle * Math.sin(idleTime * 2.45);
  const tap = idle * (0.5 + 0.5 * Math.cos(idleTime * 6.4)) ** 2;
  const delivery = playing ? m.delivery : null;
  const incoming = delivery
    ? sample(delivery, clamp(flight) * delivery.seconds)
    : null;
  // Withhold the stroke to leave or duck. A late input can still commit the
  // swing. Visual evasion has no authority over umpiring or shot outcomes.
  // Once a press arrives, match the last uncommitted pose before blending
  // into the downswing. This avoids a hand jump on a late press.
  const prePress =
    start === -1
      ? flight
      : Math.min(
          flight,
          1 - (0.115 - start) / ((delivery?.seconds ?? 0.65) * 1.12 + 0.115),
        );
  const avoid =
    playing && (start === -1 || duration < 0.95)
      ? smooth((prePress - 0.83) / 0.17) *
        (1 - smooth((m.follow - 0.19) / 0.36)) *
        (1 - seq.hands)
      : 0;
  const duck = avoid * smooth(((incoming?.height ?? 0) - 1.04) / 0.3);
  const leave = avoid - duck;
  const wind = load * (1 - through);
  const knee = name.toLowerCase().includes("sweep") ? foot : 0;
  const sink =
    pose.sink * load * (1 - 0.19 * end - 0.35 * settle) +
    0.31 * duck +
    0.029 * trigger -
    0.004 * breathe;
  const turn =
    (pose.turn *
      (0.29 * seq.shoulders + 0.38 * seq.hands + 0.33 * end) *
      effort -
      0.18 * wind -
      0.25 * adjustment * through +
      0.091 * wobble) *
      (1 - 0.8 * settle) -
    0.22 * leave;
  const plant = pose.plant * foot;
  const grip = new Vector3(
    0.36 + 0.006 * breathe,
    0.814 + 0.009 * breathe - 0.048 * tap,
    -0.29,
  );
  const ready = unit([0.25, -0.96, 0.09 - 0.06 * tap]);
  const lift = load * (block ? 0.63 : 0.61 + 0.39 * power);
  const raised = unit(pose.load);
  grip.add(
    new Vector3(
      0.06,
      0.39 + Math.max(0, height - 0.7) * 0.32,
      0.2,
    ).multiplyScalar(lift),
  );
  grip.y += 0.055 * trigger - sink;
  const direction = arc(ready, raised, lift);
  if (avoid > 0) {
    grip.lerp(new Vector3(0.38, 1.26 - 0.53 * duck, -0.045), avoid);
    arc(direction, unit([0.42, 0.85, 0.32]), avoid);
  }
  if (seq.hands > 0) {
    // Anchor the sweet spot to the simulated face rather than snapping to
    // the ball. Off-centre hits retain their offset and misses retain a gap.
    const centre = new Vector3(
      0.46 - (m.x * m.sign) / 29 + (hit?.faceX ?? line),
      (hit?.faceH ?? height) + 0.043,
      hit ? deliveryZ(hit.ball.z) - originZ + 0.062 : -0.24,
    );
    const across = Math.abs(tilt) > 1;
    const blade = unit([Math.sin(tilt), -Math.cos(tilt), loft ? -0.32 : -0.14]);
    if (across && tilt < 0) blade.x *= -1;
    // Keep the hands in reach on wide balls and low yorkers.
    blade.x += Math.max(
      -0.54,
      Math.min(0.54, (centre.x - 0.35 - blade.x * 0.55) * 1.3),
    );
    blade.normalize();
    const meet = centre.clone().addScaledVector(blade, -0.55);
    const finish = unit(pose.finish).applyAxisAngle(
      new Vector3(0, 1, 0),
      -adjustment,
    );
    const hands = new Vector3(...pose.hands);
    if (loft) {
      finish.y += 0.18;
      finish.normalize();
      hands.y += 0.065;
    }
    const extension = clamp(0.42 + power * 0.75);
    hands.lerp(meet, 1 - extension);
    // Hands lead the blade through a bowed downswing. Drives extend
    // down the line, cuts accelerate across, blocks yield after impact.
    const width = across ? 0.13 : 0.03;
    bendPath(
      grip,
      meet,
      seq.hands,
      new Vector3(width, 0.065 * seq.elbow, -0.045),
      new Vector3(0.04 * Math.sin(aim), block ? 0.05 : 0.11, 0.085),
    );
    bendPath(
      grip,
      hands,
      end,
      new Vector3(
        0.085 * Math.sin(aim),
        loft ? 0.095 : -0.025,
        block ? 0.055 : -0.195 * effort,
      ),
      new Vector3(-0.035, loft ? -0.17 : -0.05, block ? 0.02 : -0.055),
    );
    grip.x += 0.066 * seq.edge + 0.048 * wobble;
    grip.y += 0.065 * seq.deflect - 0.04 * Math.abs(wobble);
    // The tip passes out in front, never through the torso on a pull.
    const outward = unit([Math.sin(aim) * 0.65, loft ? 0.18 : -0.32, -0.94]);
    const finishPhase = end * extension;
    const follow =
      finishPhase < 0.42
        ? arc(blade.clone(), outward, finishPhase / 0.42)
        : arc(outward, finish, (finishPhase - 0.42) / 0.58);
    const release = block ? arc(blade, finish, end) : follow;
    release.y += seq.deflect * 0.44;
    release.x += seq.edge * 0.34;
    release.normalize();
    arc(direction, release, through);
  }
  if (settle > 0) {
    grip.lerp(new Vector3(0.33, 0.87, -0.32), settle);
    arc(direction, unit([0.29, -0.92, -0.26]), settle);
  }
  grip.y = Math.max(grip.y, 0.01 - 0.75 * direction.y);
  const roll =
    (-aim * 0.46 * through + end * pose.turn * 0.66) * (1 - settle) +
    twist * 0.54 +
    0.02 * breathe;
  const orientation = new Quaternion()
    .setFromUnitVectors(new Vector3(0, -1, 0), direction)
    .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), roll));
  // Share the actual sweeping bat transform across the impact interval.
  // Outside that interval ease into the authored backlift / follow-through.
  const lock =
    hit?.track && start !== -1 ? 1 - smooth((Math.abs(dt) - 0.014) / 0.044) : 0;
  if (lock && hit?.track) {
    const frame = bladeFrame(hit.track, hit.ball.time + dt * hit.rate);
    frame.grip.x += 0.46 - (m.x * m.sign) / 29;
    frame.grip.z -= originZ;
    grip.lerp(frame.grip, lock);
    orientation.slerp(frame.q, lock);
    direction.set(0, -1, 0).applyQuaternion(orientation);
  }
  const track = incoming ? clamp(flight) * (0.5 + 0.5 * smooth(flight)) : 0;
  const sightX = incoming
    ? Math.atan2(
        incoming.x + 0.4,
        Math.max(1.35, originZ - deliveryZ(incoming.z)),
      )
    : 0;
  const gaze =
    -0.56 * aim * end * (1 - 0.64 * settle) - sightX * track * (1 - end);
  return {
    load,
    through,
    end,
    sink,
    turn,
    plant,
    grip,
    direction,
    gaze,
    knee,
    foot,
    lean:
      pose.lean * load * (1 - 0.55 * settle) -
      duck * 0.47 -
      0.026 * trigger -
      0.05 * wobble,
    roll,
    orientation,
    lock,
    headPitch:
      -0.036 -
      0.17 * track * (1 - end) -
      0.16 * duck +
      0.07 * (loft ? end : 0) +
      0.008 * breathe,
    strideX: seq.strideX,
    weightX:
      seq.strideX * 0.45 - 0.028 * trigger + 0.025 * seq.edge + 0.051 * wobble,
    weightZ: -plant * (0.22 + 0.41 * pressure) + 0.037 * trigger + 0.047 * duck,
    hipLead: seq.hipLead,
    elbow: seq.elbow,
    twist,
    wrist: twist + 0.16 * coast * (loft ? 1 : -1),
    settle,
    duck,
    leave,
    recoil: seq.deflect * 0.18 + wobble * 0.14,
  };
}
