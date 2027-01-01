import {
  airFor,
  launch,
  airborne,
  rebound as pitchImpact,
  plane,
  trace,
  interpolate,
  radius,
  rotateSpin,
  type Air,
  type Arc,
  type Flight,
} from "./aerodynamics";
import type { Player } from "./engine";
import {
  actionFor,
  releaseSocket,
  spinNames,
  type PaceAction,
} from "./bowlingMotion";
import { defaultLengthForVariation } from "./crease";

export const surfaces = [
  {
    name: "Balanced",
    hardness: 0.7,
    moisture: 0.18,
    grass: 0.38,
    friction: 0.73,
    bounce: 0.57,
    pace: 0.81,
    seam: 1,
    grip: 1,
    tint: "#d7a351",
    report: "Even bounce and moderate turn. Play through the line.",
  },
  {
    name: "Green",
    hardness: 0.68,
    moisture: 0.34,
    grass: 0.86,
    friction: 0.64,
    bounce: 0.6,
    pace: 0.84,
    seam: 1.9,
    grip: 0.64,
    tint: "#77954b",
    report: "Grass helps seam movement. Try a new-ball outswinger.",
  },
  {
    name: "Dry",
    hardness: 0.54,
    moisture: 0.07,
    grass: 0.14,
    friction: 0.91,
    bounce: 0.48,
    pace: 0.72,
    seam: 0.68,
    grip: 1.7,
    tint: "#bc7742",
    report: "Slow bounce and sharp turn. Wait for spin and use the sweep.",
  },
  {
    name: "Hard",
    hardness: 0.93,
    moisture: 0.12,
    grass: 0.21,
    friction: 0.54,
    bounce: 0.68,
    pace: 0.9,
    seam: 0.74,
    grip: 0.79,
    tint: "#ecd09d",
    report: "Extra pace and carry. Get back early against short balls.",
  },
];
export const variations = (p: Player) =>
  p.spin
    ? spinNames
    : [
        "Seam",
        "Yorker",
        "Bouncer",
        "Slower ball",
        "Inswing",
        "Outswing",
        "Off cutter",
        "Leg cutter",
      ];
// Each end has three length bands and three physical lanes.
export const freshPitch = () => Array<number>(18).fill(0);
export function patch(end: number, length: number, physicalX: number) {
  return (
    end * 9 +
    (length < 3 ? 0 : length < 6 ? 3 : 6) +
    (physicalX < -0.16 ? 0 : physicalX > 0.16 ? 2 : 1)
  );
}
export function scuff(wear: number[], d: Delivery) {
  const gain = [0.05, 0.045, 0.073, 0.036][d.surface] * (d.speed / 33) ** 0.65;
  return wear.map((old, i) => {
    const same = Math.floor(i / 9) === Math.floor(d.cell / 9);
    const difference =
      Math.abs(Math.floor(i / 3) - Math.floor(d.cell / 3)) +
      Math.abs((i % 3) - (d.cell % 3));
    const stress = same
      ? difference === 0
        ? 1
        : difference === 1
          ? 0.24
          : 0.05
      : 0.025;
    return 1 - (1 - old) * Math.exp(-gain * stress);
  });
}
export const wearLevel = (wear: number[], end: number) =>
  Math.max(...wear.slice(end * 9, end * 9 + 9));
export function wornSurface(surface: number, wear: number) {
  const p = surfaces[surface];
  return {
    ...p,
    pace: p.pace * (1 - 0.18 * wear),
    grip: p.grip * (1 + 0.8 * wear),
    seam: p.seam * (1 + (surface === 1 ? -0.45 : 0.32) * wear),
    bounce: p.bounce * (1 - 0.15 * wear),
  };
}
const g = 9.81;
const clamp = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(v, max));
// Down the pitch in metres. Positive lateral displacement is towards off.
export function deliver(
  bowler: Player,
  variation: number,
  line: number,
  surface: number,
  age: number,
  accuracy: number,
  left: boolean,
  noise: number,
  wear = freshPitch(),
  end = Math.floor(age / 6) % 2,
  customLength?: number,
  round = false,
  style?: PaceAction,
  density = 1.2,
) {
  const action = actionFor(bowler, variation, style);
  const spin = bowler.spin,
    side = left ? -1 : 1;
  const pace = spin
    ? [86, 95, 83, 84, 89, 94, 97, 88]
    : [137, 140, 142, 112, 134, 134, 123, 125];
  const speed =
    (pace[variation] +
      (bowler.bowl - 80) * 0.29 +
      noise * 2 -
      (action.style === "Medium pace" ? 14 : 0)) /
    3.6;
  const targetLength =
    customLength ?? defaultLengthForVariation(spin, variation);
  const length = clamp(targetLength + noise * (1 - accuracy) * 3.4, 0.55, 9.3);
  const span = 17.8,
    land = span - length;
  // Flight samples measure clearance above turf. The rendering origin
  // includes the ball's radius and pitch offset.
  const h = releaseSocket(action).y - 0.043;
  const releaseX = (round ? -1.11 : 0.49) * side * action.arm;
  const error = noise * (1 - accuracy) * 0.46;
  const target = line / 24 + error;
  const aimX =
    customLength !== undefined
      ? target
      : (0.49 * side * length + target * land) / span;
  const { air, omega, reverse } = airFor(
    action,
    age,
    bowler.swing / 80,
    side,
    speed,
    density,
  );
  const {
    arc: pre,
    last,
    swing,
  } = launch(
    air,
    omega,
    speed,
    h,
    releaseX,
    land,
    aimX,
    customLength !== undefined,
  );
  const cell = patch(end, length, last.x * side),
    rough = wear[cell] ?? 0;
  const pitch = wornSurface(surface, rough);
  const post = pitchImpact(
    last,
    omega,
    pitch,
    rough,
    noise,
    action,
    bowler.turn / 80,
    air,
    pre.duration,
    side,
  );
  const { cor, incidence, skid, breakAngle } = post;
  const flight: Flight = { air, pre, post, age, reverse, cor, incidence, skid };
  // Continue past the stumps for close calls, wides and keeper takes.
  trace({ ...air, sideForce: 0 }, post, "depth", span + 4);
  const seconds = plane(flight, span);
  const bounceAt = pre.duration,
    vz = pre.start.v,
    outgoing = post.start.w,
    rebound = post.start.v;
  const lateral = releaseX + (pre.start.u * span) / speed;
  // Keep the old scalar fields readable in reports and legacy saves.
  const drag = air.cd;
  return {
    flight,
    cell,
    action,
    rough,
    variation,
    name: variations(bowler)[variation],
    spin,
    surface,
    speed,
    length,
    span,
    land,
    h,
    drag,
    bounceAt,
    vz,
    outgoing,
    seconds,
    rebound,
    swing,
    lateral,
    round,
    releaseX,
    breakAngle,
    side,
    accuracy,
  };
}
export type Delivery = ReturnType<typeof deliver>;
export function sample(d: Delivery, time: number) {
  const t = clamp(time, 0, d.seconds + 0.15),
    post = Math.max(0, t - d.bounceAt);
  if (d.flight) {
    const p = airborne(d.flight, t);
    return { x: p.x, z: p.z, height: Math.max(0, p.y) };
  }
  // Earlier match saves recorded the analytic exponential model.
  const pre = Math.min(t, d.bounceAt);
  const z =
    (d.speed * (1 - Math.exp(-d.drag * pre))) / d.drag +
    (d.outgoing * (1 - Math.exp(-d.drag * post))) / d.drag;
  const alpha = pre / d.bounceAt;
  const movement =
    d.swing * (alpha ** 2 + (2 * (z - d.land > 0 ? z - d.land : 0)) / d.land);
  const x =
    (d.releaseX ?? 0.49 * d.side) * (1 - z / d.span) +
    (d.lateral * z) / d.span +
    movement +
    Math.max(0, z - d.land) * d.breakAngle;
  const height =
    post > 0
      ? d.rebound * post - (g * post ** 2) / 2
      : d.h + d.vz * t - (g * t * t) / 2;
  return { x, z, height: Math.max(0, height) };
}
export function atDepth(d: Delivery, depth: number) {
  if (d.flight) {
    const time = plane(d.flight, d.span - depth);
    return { ...sample(d, time), time };
  }
  const travel = Math.max(0.01, d.length - depth);
  const time =
    d.bounceAt - Math.log(1 - (d.drag * travel) / d.outgoing) / d.drag;
  return { ...sample(d, time), time };
}
// The stroke clock starts 115 ms before contact. Use the same wicket plane
// as the dismissal check for the sound, bails, dust and camera impulse.
export function wicketTime(d: Delivery, contactTime: number) {
  return 0.115 + Math.max(0.01, atDepth(d, -1.12).time - contactTime);
}
export function stroke(
  d: Delivery,
  mode: number,
  offset: number,
  varyStraight = false,
) {
  const { height, x } = sample(d, d.seconds);
  if (mode === 2) return d.length > 5 ? "Back-foot block" : "Forward defence";
  const width = x - offset / 29;
  const driveLimit = varyStraight ? 0.025 : 0.125;
  if (mode === 1) {
    if (height > 1.2) return width > 0.2 ? "Upper cut" : "Hook";
    if (height > 1.02 || d.length > 7)
      return width > 0.16 ? "Upper cut" : "Pull";
    if (width > driveLimit) return "Inside-out drive";
    if (width < -driveLimit) return "Pick-up shot";
    return "Lofted drive";
  }
  if (d.spin && d.surface === 2 && height < 0.86) return "Sweep";
  if (height > 1.02 || d.length > 7)
    return width > 0.16 ? "Square cut" : "Pull";
  if (width < -0.33) return "Leg glance";
  if (width < -driveLimit) return "Flick";
  if (width > 0.34) return height > 0.72 ? "Glide" : "Square drive";
  if (width > driveLimit) return "Cover drive";
  return "Straight drive";
}
// Speed loss at first contact and rolling deceleration on the outfield.
export function strike(
  speed: number,
  angle: number,
  height = 0,
  origin: [number, number] = [0, -10],
  heading = 0,
  spin: readonly number[] = [0, 0, 0],
  atmosphere?: Air,
) {
  const horizontal = speed * Math.cos(angle),
    vertical = speed * Math.sin(angle);
  // After a strike the seam tumbles. Keep the leather's drag and use
  // the actual spin imparted by the blade for lift and sideways drift.
  const air: Air = {
    density: 1.2,
    roughness: 0,
    damping: 0.104,
    cd: 0.413,
    seam: 0,
    ...atmosphere,
    sideForce: 0,
  };
  const arc: Arc = {
    start: {
      x: 0,
      y: height,
      z: 0,
      u: horizontal * Math.sin(heading),
      v: vertical,
      w: -horizontal * Math.cos(heading),
    },
    omega: [spin[0], spin[1], spin[2]],
    duration: 0,
  };
  const { last, duration: airborne } = trace(air, arc, "ground");
  const carry = Math.hypot(last.x, last.z);
  const terminal = Math.hypot(last.u, last.w);
  const rollSpeed = terminal * (0.84 - 0.25 * Math.sin(angle));
  const tangent = terminal ? Math.atan2(last.u, -last.w) : heading;
  const dot = last.x * Math.sin(tangent) - last.z * Math.cos(tangent);
  const friction = 3.7;
  const roll = rollSpeed ** 2 / (2 * friction);
  return {
    height,
    origin,
    horizontal,
    vertical,
    airborne,
    carry,
    rollSpeed,
    friction,
    arc,
    air,
    tangent,
    dot,
    distance: Math.sqrt(carry ** 2 + roll * (2 * dot + roll)),
  };
}
export type Path = ReturnType<typeof strike>;
// The grass slows the roll along the landing tangent. Each radius of
// displacement is one radian of rotation, even when seeking a replay.
const rollAxis: [number, number, number] = [0, 0, 0];
export function shotRotation(
  path: Path,
  t: number,
  side: number,
  orientation: import("three").Quaternion,
) {
  rotateSpin(
    orientation,
    path.arc.omega,
    Math.min(t, path.airborne),
    path.air.damping,
    side,
  );
  if (t > path.airborne) {
    const dt = Math.min(t - path.airborne, path.rollSpeed / path.friction);
    const distance = dt * (path.rollSpeed - 0.5 * path.friction * dt);
    rollAxis[0] = -Math.cos(path.tangent);
    rollAxis[2] = -Math.sin(path.tangent);
    rotateSpin(orientation, rollAxis, distance / radius, 0, side);
  }
  return orientation;
}
export function timeTo(path: Path, metres: number) {
  if (metres <= path.carry) {
    if (!path.arc) return metres / Math.max(0.001, path.horizontal);
    const track = trace(path.air, path.arc);
    let t = (metres / Math.max(0.001, path.carry)) * path.airborne;
    for (let i = 0; i < 6; i++) {
      const p = interpolate(track, t);
      const d = Math.hypot(p.x, p.z);
      if (Math.abs(d - metres) < 1e-8) break;
      const rate = (p.x * p.u + p.z * p.w) / Math.max(0.00001, d);
      t = clamp(t + (metres - d) / Math.max(0.001, rate), 0, path.airborne);
    }
    return t;
  }
  const roll = path.arc
    ? Math.sqrt(path.dot ** 2 + metres ** 2 - path.carry ** 2) - path.dot
    : metres - path.carry;
  return (
    path.airborne +
    (path.rollSpeed -
      Math.sqrt(Math.max(0, path.rollSpeed ** 2 - 2 * path.friction * roll))) /
      path.friction
  );
}
// Coordinates in the fielder's plane, measured from the ground centre.
export function shotSample(path: Path, t: number) {
  const track = trace(path.air, path.arc);
  const p = interpolate(track, t);
  const dt = clamp(t - path.airborne, 0, path.rollSpeed / path.friction);
  const roll = dt * (path.rollSpeed - 0.5 * path.friction * dt);
  const x = p.x + Math.sin(path.tangent) * roll,
    y = -p.z + Math.cos(path.tangent) * roll;
  const position: [number, number] = [path.origin[0] + x, path.origin[1] + y];
  return {
    position,
    distance: Math.hypot(x, y),
    height: t >= path.airborne ? 0 : Math.max(0, p.y),
  };
}
export function shotPosition(path: Path, t: number) {
  return shotSample(path, t).position;
}
export function travelAt(path: Path, t: number) {
  if (path.arc) {
    const { distance, height } = shotSample(path, t);
    return { distance, height };
  }
  // Old saves stored a gravity-only parabola.
  if (t <= path.airborne)
    return {
      distance: path.horizontal * t,
      height: Math.max(
        0,
        (path.height ?? 0) + t * (path.vertical - (g * t) / 2),
      ),
    };
  const roll = Math.min(t - path.airborne, path.rollSpeed / path.friction);
  return {
    distance:
      path.carry + path.rollSpeed * roll - 0.5 * path.friction * roll ** 2,
    height: 0,
  };
}
