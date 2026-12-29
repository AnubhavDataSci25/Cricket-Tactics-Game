import type { Player } from "./engine";

export const surfaces = [
  {
    name: "Balanced",
    bounce: 0.57,
    pace: 0.81,
    seam: 1,
    grip: 1,
    tint: "#d7a351",
    report: "Even bounce and moderate turn. Play through the line.",
  },
  {
    name: "Green",
    bounce: 0.6,
    pace: 0.84,
    seam: 1.9,
    grip: 0.64,
    tint: "#77954b",
    report: "Grass helps seam movement. Try a new-ball outswinger.",
  },
  {
    name: "Dry",
    bounce: 0.48,
    pace: 0.72,
    seam: 0.68,
    grip: 1.7,
    tint: "#bc7742",
    report: "Slow bounce and sharp turn. Wait for spin and use the sweep.",
  },
  {
    name: "Hard",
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
    ? ["Off spin", "Slider", "Googly", "Leg break", "Top spin", "Arm ball"]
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
) {
  const spin = bowler.spin,
    side = left ? -1 : 1;
  const pace = spin
    ? [86, 95, 83, 84, 89, 94]
    : [137, 140, 142, 112, 134, 134, 123, 125];
  const lengths = spin
    ? [4.4, 3.8, 4.2, 4.6, 5.3, 4]
    : [5.5, 1, 8.6, 5.4, 4.7, 4.9, 5.6, 5.8];
  const speed = (pace[variation] + (bowler.bowl - 80) * 0.29 + noise * 2) / 3.6;
  const targetLength = customLength ?? lengths[variation];
  const length = clamp(targetLength + noise * (1 - accuracy) * 3.4, 0.55, 9.3);
  const span = 17.8,
    land = span - length;
  const h = spin ? 2.03 : 2.19;
  // Solve a vertical launch velocity for the intended length, with horizontal drag.
  const drag = 0.16;
  const bounceAt = -Math.log(1 - (drag * land) / speed) / drag;
  const vz = ((g * bounceAt * bounceAt) / 2 - h) / bounceAt;

  const turn = spin
    ? [-1, -0.12, -1.12, 1, 0, 0.06][variation]
    : [0, 0, 0, 0, 0, 0, -0.65, 0.65][variation];
  const swing = spin
    ? -0.045 * turn * side
    : [0.055, -0.08, 0.03, 0, -0.31, 0.31, -0.04, 0.04][variation] *
      (0.35 + 0.65 * Math.exp(-age / 15)) *
      (bowler.swing / 80);
  // Right-arm release in batter-relative coordinates. Aim through a picked
  // bounce point, letting the change of angle carry on after pitching.
  const releaseX = (round ? -1.11 : 0.49) * side;
  const error = noise * (1 - accuracy) * 0.46;
  const lateral =
    customLength !== undefined
      ? ((line / 24 + error - swing) * span - releaseX * length) / land
      : line / 24 + error + ((0.49 * side - releaseX) * length) / land;
  const landingX =
    releaseX * (1 - land / span) + (lateral * land) / span + swing;
  const cell = patch(end, length, landingX * side),
    rough = wear[cell] ?? 0;
  const pitch = wornSurface(surface, rough);
  const outgoing =
    speed * Math.exp(-drag * bounceAt) * pitch.pace * (spin ? 0.96 : 1);
  const after = -Math.log(1 - (drag * length) / outgoing) / drag;
  const seconds = bounceAt + after;
  const rebound =
    (g * bounceAt - vz) *
    pitch.bounce *
    (spin && variation === 4 ? 1.24 : 1) *
    (1 + rough * noise * 0.33);
  const breakAngle =
    turn *
      side *
      0.052 *
      pitch.grip *
      (bowler.turn / 80) *
      (1 + 0.24 * Math.min(age / 48, 1)) +
    (spin
      ? 0
      : (variation === 0 ? 0.026 : 0.009) * pitch.seam * (noise >= 0 ? 1 : -1));
  return {
    cell,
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
export function strike(speed: number, angle: number) {
  const horizontal = speed * Math.cos(angle),
    vertical = speed * Math.sin(angle);
  const airborne = (2 * vertical) / g;
  const carry = horizontal * airborne;
  const rollSpeed = horizontal * (0.84 - 0.25 * Math.sin(angle));
  const friction = 4.3;
  return {
    horizontal,
    vertical,
    airborne,
    carry,
    rollSpeed,
    friction,
    distance: carry + rollSpeed ** 2 / (2 * friction),
  };
}
export type Path = ReturnType<typeof strike>;
export function timeTo(path: Path, metres: number) {
  if (metres <= path.carry) return metres / Math.max(0.001, path.horizontal);
  return (
    path.airborne +
    (path.rollSpeed -
      Math.sqrt(
        Math.max(
          0,
          path.rollSpeed ** 2 - 2 * path.friction * (metres - path.carry),
        ),
      )) /
      path.friction
  );
}
export function travelAt(path: Path, t: number) {
  if (t <= path.airborne)
    return {
      distance: path.horizontal * t,
      height: t * (path.vertical - (g * t) / 2),
    };
  const roll = Math.min(t - path.airborne, path.rollSpeed / path.friction);
  return {
    distance:
      path.carry + path.rollSpeed * roll - 0.5 * path.friction * roll ** 2,
    height: 0,
  };
}
