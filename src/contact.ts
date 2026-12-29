import type { Player } from "./engine";
import { atDepth, stroke, type Delivery } from "./physics";

// Face direction in radians, comfortable strike height, lateral reach and preferred foot.
// Positive x always points to the off side. Negative foot values mean a forward stride.
export const shots: Record<string, [number, number, number, number, number]> = {
  "Straight drive": [0, 0.45, 0, -1, 0],
  "Cover drive": [0.78, 0.52, 0.31, -1, 0.18],
  "On drive": [-0.56, 0.47, -0.18, -1, -0.1],
  Flick: [-0.96, 0.42, -0.26, 0, -0.35],
  "Square cut": [1.46, 1.04, 0.37, 1, 1.34],
  "Late cut": [2.06, 0.79, 0.36, 1, 1.1],
  Pull: [-1.34, 1.08, -0.11, 1, 1.42],
  Hook: [-1.65, 1.46, -0.12, 1, 1.55],
  Sweep: [-1.42, 0.39, -0.08, -1, 1.29],
  "Reverse sweep": [1.43, 0.4, 0.17, -1, -1.29],
  "Lofted drive": [0, 0.54, 0, -1, 0.08],
  "Leg glance": [-2.36, 0.52, -0.19, 0, -0.38],
  "Square drive": [1.42, 0.54, 0.26, -1, 0.32],
  Glide: [2.31, 0.64, 0.24, 0, 0.48],
  Scoop: [-2.4, 0.39, -0.09, -1, -0.52],
  "Slog sweep": [-1.46, 0.49, -0.1, -1, 1.14],
  "Pick-up shot": [-0.86, 0.5, -0.16, 0, -0.31],
  "Inside-out drive": [0.84, 0.53, 0.19, -1, 0.24],
  "Upper cut": [1.62, 1.15, 0.32, 1, 1.41],
  Ramp: [2.37, 0.72, 0.2, 0, 0.65],
  "Forward defence": [0, 0.44, 0, -1, 0],
  "Back-foot block": [0, 0.93, 0, 1, 0.06],
};
export const choices = [
  [
    "Auto",
    "Straight drive",
    "Cover drive",
    "On drive",
    "Flick",
    "Square cut",
    "Late cut",
    "Leg glance",
    "Square drive",
    "Glide",
    "Pull",
    "Sweep",
    "Reverse sweep",
  ],
  [
    "Auto",
    "Lofted drive",
    "Scoop",
    "Slog sweep",
    "Pick-up shot",
    "Inside-out drive",
    "Square drive",
    "Upper cut",
    "Ramp",
    "Hook",
    "Pull",
    "Sweep",
    "Reverse sweep",
    "Cover drive",
    "On drive",
  ],
  ["Auto", "Forward defence", "Back-foot block"],
];
// Batter-relative directions, matching the wagon wheel for both hands.
export const shotTargets = [
  ["Auto", "Auto", "Auto"],
  ["Fine leg", "Leg glance", "Scoop"],
  ["Square leg", "Sweep", "Slog sweep"],
  ["Midwicket", "Flick", "Pick-up shot"],
  ["Straight", "Straight drive", "Lofted drive"],
  ["Cover", "Cover drive", "Inside-out drive"],
  ["Point", "Square drive", "Square drive"],
  ["Third man", "Glide", "Ramp"],
];

export const stockPower = 75;
export type BatControl = { power: number; direction?: number };
export function aimedShot(angle: number, mode: number, current: string) {
  // Keep a specialist stroke (e.g. reverse sweep) while fine-tuning its angle.
  if (
    shots[current] &&
    choices[mode].includes(current) &&
    Math.abs(shots[current][0] - angle) < 0.42
  )
    return current;
  const sector = Math.min(3, Math.round(Math.abs(angle) / (Math.PI / 4)));
  return shotTargets[4 + Math.sign(angle) * sector][mode + 1];
}

export function selectStroke(
  d: Delivery,
  mode: number,
  x: number,
  selected: string,
  varyStraight = false,
) {
  return selected !== "Auto" && choices[mode].includes(selected)
    ? selected
    : stroke(d, mode, x, varyStraight);
}
const bound = (x: number, n: number) => Math.max(-n, Math.min(n, x));
export function contact(
  d: Delivery,
  p: Player,
  mode: number,
  shot: string,
  x: number,
  y: number,
  delay: number,
  aim?: number,
  difficulty = 0,
  control?: BatControl,
) {
  const power =
    mode === 2
      ? stockPower
      : Math.min(100, Math.max(0, control?.power ?? stockPower));
  const target = mode === 2 ? undefined : control?.direction;
  const [direction, height, line, foot, tilt] = shots[shot];
  const step = y / 6,
    depth = -step * 0.52 + (shot === "Late cut" ? -0.3 : 0);
  const ball = atDepth(d, depth);
  const skill = (p.footwork + p.bat + (d.spin ? p.vSpin : p.vPace)) / 300;
  const balance = Math.abs(step - foot) * 0.5;
  // The batter anticipates part of the bounce and can adjust within reach.
  const base = x / 29 + line;
  const correction = bound(ball.x - base, 0.2 + skill * 0.25 - balance * 0.1);
  const swingTime = delay - (ball.time - d.seconds);
  const late = bound(swingTime, 1);
  // Keep the actual impact time for tracking and reviews. On harder levels
  // there is less automatic face control once the swing is off time.
  const pressure = difficulty * (mode === 1 ? 1 : mode === 0 ? 0.65 : 0);
  const error = Math.max(0, Math.abs(late) - 0.02) * pressure;
  const extraEffort = Math.max(0, (power - stockPower) / (100 - stockPower));
  const drift =
    late * (1 + 0.18 * extraEffort) + Math.sign(late) * error * 0.38;
  const turn = d.breakAngle * d.length;
  const faceX =
    base +
    correction * (0.79 + skill * 0.19) -
    turn * (0.23 - 0.14 * skill) -
    drift * (0.36 + balance * 0.16);
  const faceH =
    height +
    bound(ball.height - height, 0.42 + skill * 0.16 - balance * 0.19) *
      (0.69 + skill * 0.24) -
    drift * 0.55;
  const dx = ball.x - faceX,
    dh = ball.height - faceH;
  // Resolve the ball centre across the 108 mm face and along the blade from its sweet spot.
  const across = dx * Math.cos(tilt) - dh * Math.sin(tilt);
  const along = dx * Math.sin(tilt) + dh * Math.cos(tilt);
  const rim = Math.hypot(
    Math.max(0, Math.abs(across) - 0.054),
    Math.max(0, -0.19 - along, along - 0.34),
  );
  const miss =
    rim > 0.036 ||
    Math.abs(drift) > (mode === 2 ? 0.225 : 0.165) - balance * 0.044;
  const edge = !miss && Math.abs(across) > 0.054;
  const label = miss
    ? "Miss"
    : edge
      ? Math.abs(tilt) > 1
        ? dh > 0
          ? "Top edge"
          : "Bottom edge"
        : across > 0
          ? "Outside edge"
          : "Inside edge"
      : along < -0.12
        ? "Toe"
        : along > 0.16
          ? "Splice"
          : Math.abs(across) < 0.026 && Math.abs(along) < 0.085
            ? "Sweet spot"
            : "Off centre";
  const centre = Math.exp(
    -0.49 * (across / 0.055) ** 2 - 0.43 * (along / 0.19) ** 2,
  );
  const incoming = d.outgoing * Math.exp(-d.drag * (ball.time - d.bounceAt));
  const batSpeed =
    (mode === 2 ? 1 : mode === 1 ? 19 : 14) *
    (power < stockPower
      ? 0.1 + (0.9 * power) / stockPower
      : 1 + 0.16 * extraEffort) *
    (p.power / 100 + 0.2) *
    (1 - 0.25 * balance) *
    Math.max(0.3, 1 - 2 * Math.abs(late) - 3.5 * error);
  // Even a dead bat redirects some of the incoming pace.
  const restitution =
    (0.14 + 0.33 * centre) * (0.55 + 0.45 * Math.min(1, power / stockPower));
  const exitSpeed = miss
    ? 0
    : edge
      ? incoming * (label === "Bottom edge" ? 0.34 : 0.66)
      : (incoming * restitution + batSpeed * (1 + restitution)) *
        (mode === 2 ? 0.54 : 1);
  const normal =
    target ??
    (aim === undefined ? direction + x * 0.044 : direction * 0.46 + aim * 0.54);
  const outgoing = normal + late * 3.1 + across * 4;
  const angle = edge
    ? (dx < 0 ? -1 : 1) * (label === "Top edge" ? 1.9 : 2.68) + late
    : Math.atan2(Math.sin(outgoing), Math.cos(outgoing));
  const elevation = edge
    ? label === "Top edge"
      ? 0.82
      : label === "Bottom edge"
        ? 0.035
        : 0.22
    : mode === 2
      ? 0.025
      : mode === 1
        ? shot === "Hook"
          ? 0.6
          : 0.76
        : shot === "Pull"
          ? 0.2
          : shot.toLowerCase().includes("sweep")
            ? 0.07
            : 0.12;
  return {
    shot,
    power,
    target,
    mode,
    label,
    across,
    along,
    rim,
    miss,
    edge,
    angle,
    exitSpeed,
    elevation,
    depth,
    faceX,
    faceH,
    ball,
    late,
    balance,
  };
}
export type Contact = ReturnType<typeof contact>;
