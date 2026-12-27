import sports from "./assets/motion.json";
import cricket from "./assets/cricket.json";
const clips = { ...sports, ...cricket };
import { clamp } from "./live";
import { vec } from "./world";

export type Clip = keyof typeof clips;
export function capture(name: Clip, phase: number) {
  const track = clips[name];
  const frame = clamp(phase) * (track.length - 1);
  const a = track[Math.floor(frame)],
    b = track[Math.ceil(frame)],
    t = frame % 1;
  const coord = (i: number) => (a[i] + (b[i] - a[i]) * t) * 0.001;
  // Joint pairs are ordered left, right in the baked root-relative tracks.
  function joint(pair: number, side: number) {
    const i = 1 + 6 * pair + (side < 0 ? 0 : 3);
    return vec(coord(i), coord(i + 1), coord(i + 2));
  }
  const axis = joint(0, 1).sub(joint(0, -1)).normalize();
  const middle = joint(0, 1).lerp(joint(0, -1), 0.5);
  return {
    height: coord(0),
    joint,
    yaw: Math.atan2(-axis.z, axis.x),
    roll: Math.asin(axis.y),
    lean: Math.atan2(middle.z, middle.y),
  };
}
