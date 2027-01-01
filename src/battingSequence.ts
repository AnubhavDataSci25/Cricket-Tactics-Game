import { Vector3 } from "three";
import { ease } from "./rig";
import type { Contact } from "./contact";

// Stride across the crease (metres), foot-down marker (fraction of flight),
// pelvis lead, high elbow, late release, bat-face roll and finish time (s).
type Track = [number, number, number, number, number, number, number];
export const tracks: Record<string, Track> = {
  "Straight drive": [0.036, 0.57, 0.3, 0.92, 0.19, 0.03, 0.245],
  "Cover drive": [0.142, 0.56, 0.34, 0.78, 0.22, -0.19, 0.258],
  "On drive": [-0.061, 0.59, 0.45, 0.73, 0.25, 0.28, 0.235],
  Flick: [-0.045, 0.61, 0.34, 0.38, 0.48, 0.68, 0.182],
  "Square cut": [0.103, 0.53, 0.39, 0.24, 0.41, -0.35, 0.196],
  "Late cut": [0.066, 0.59, 0.16, 0.22, 0.52, -0.57, 0.157],
  "Back-foot punch": [0.071, 0.51, 0.28, 0.66, 0.26, -0.09, 0.165],
  Pull: [-0.055, 0.51, 0.76, 0.42, 0.32, 0.45, 0.259],
  Hook: [-0.074, 0.53, 0.79, 0.68, 0.36, 0.52, 0.285],
  Sweep: [0.032, 0.52, 0.65, 0.14, 0.31, 0.46, 0.225],
  "Reverse sweep": [0.091, 0.49, -0.61, 0.18, 0.41, -0.84, 0.219],
  "Paddle sweep": [-0.028, 0.56, 0.31, 0.13, 0.44, 0.59, 0.153],
  "Lofted drive": [0.051, 0.57, 0.55, 0.94, 0.29, 0.13, 0.302],
  "Leg glance": [-0.051, 0.62, 0.28, 0.25, 0.46, 0.61, 0.171],
  "Square drive": [0.156, 0.58, 0.26, 0.55, 0.36, -0.27, 0.216],
  Glide: [0.031, 0.63, 0.12, 0.3, 0.49, -0.47, 0.154],
  Scoop: [0.121, 0.5, 0.17, 0.33, 0.39, 0.76, 0.194],
  "Slog sweep": [-0.026, 0.48, 0.82, 0.32, 0.38, 0.64, 0.302],
  "Pick-up shot": [-0.041, 0.55, 0.53, 0.58, 0.39, 0.43, 0.269],
  "Inside-out drive": [-0.084, 0.54, 0.44, 0.86, 0.26, -0.32, 0.279],
  "Upper cut": [0.086, 0.54, 0.26, 0.82, 0.43, -0.61, 0.256],
  Ramp: [0.07, 0.56, 0.09, 0.44, 0.47, -0.71, 0.201],
  "Forward defence": [0.033, 0.56, 0.08, 0.7, 0.09, 0.04, 0.118],
  "Back-foot block": [0.012, 0.58, 0.06, 0.55, 0.13, -0.04, 0.109],
};
const clamp = (t: number) => Math.min(1, Math.max(0, t));
// Hermite curve between 0 and 1 with prescribed end velocities.
function hermite(t: number, v0: number, v1: number) {
  const u = clamp(t);
  return u * (v0 + u * (3 - 2 * v0 - v1 + u * (v0 + v1 - 2)));
}
// Cubic control points are offsets from the start and finish respectively.
export function bendPath(
  p: Vector3,
  q: Vector3,
  u: number,
  a: Vector3,
  b: Vector3,
) {
  const v = 1 - u;
  return p
    .lerp(q, ease(u))
    .addScaledVector(a, 3 * v * v * u)
    .addScaledVector(b, 3 * v * u * u);
}
export function sequence(
  name: string,
  progress: number,
  dt: number,
  duration: number,
  power: number,
  hit: Contact | null,
) {
  const [across, land, lead, elbow, lag, roll, finish] = tracks[name];
  const foot = ease((progress - 0.085) / (land - 0.085));
  const pressure = ease((progress - 0.29) / 0.42);
  const swing = clamp(1 + dt / duration);
  const hips = ease((progress - 0.55) / 0.42);
  const shoulders = ease((progress - 0.72) / 0.32);
  const hands = hermite(swing, 0.27, 1.04);
  const release = hermite(
    (swing - lag * 0.52) / (1 - lag * 0.52),
    0.09,
    1.36 + lag,
  );
  const followTime = finish * (0.86 + 0.19 * power);
  const end = hermite(dt / followTime, 1.86, 0);
  const settle = ease((dt - followTime - 0.048) / 0.38);
  const coast = Math.sin(Math.PI * end);
  const fault = hit?.miss
    ? 1
    : hit?.edge
      ? 0.83
      : hit
        ? clamp((Math.abs(hit.late) - 0.038) * 8 + 0.2 * hit.balance)
        : 0;
  const wobble = fault * Math.sin(5.1 * end) * end * (1 - settle);
  const edge =
    hit?.label === "Inside edge" ? 1 : hit?.label === "Outside edge" ? -1 : 0;
  const deflect =
    hit?.label === "Top edge" ? 1 : hit?.label === "Bottom edge" ? -1 : 0;
  const drive = hips * (1 - 0.64 * settle);
  const twist =
    (roll * (release + 0.38 * coast) -
      0.36 * lag * (1 - release) * pressure +
      edge * 0.48 * coast) *
    (1 - settle);
  return {
    foot,
    pressure,
    hands,
    release,
    end,
    settle,
    shoulders,
    coast,
    strideX: across * foot,
    hipLead:
      lead * (drive - 0.79 * shoulders * (1 - settle)) * (0.62 + 0.44 * power),
    elbow: elbow * pressure * (1 - 0.74 * end) * (1 - settle),
    twist,
    wobble,
    edge: edge * coast,
    deflect: deflect * coast,
    lag,
    drive,
  };
}
