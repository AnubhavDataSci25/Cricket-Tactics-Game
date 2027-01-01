export const STUMP_Z = 10.22;
// Project the simulated release-to-contact span onto the animated strip.
// Neutral contact is in front of the batter's hips. Bat and ball share it.
export const RELEASE_Z = -9;
const metresPerUnit = (9.45 - RELEASE_Z) / 17.8;
export const deliveryZ = (distance: number) =>
  RELEASE_Z + distance * metresPerUnit;
export const STUMP_CLEAR_X = 0.36; // Keep-out lateral half-width around stumps
export const STUMP_CLEAR_Z = 9.96; // Max Z allowed when aligned in front of stumps
export const PITCH_MIN_LENGTH = 0.65;
export const PITCH_MAX_LENGTH = 9.1;
export const PITCH_MAX_LINE = 10;

export function clampBatterOffset(x: number, y: number, sign: number) {
  const cx = Math.max(-10, Math.min(10, x));
  const cy = Math.max(-6, Math.min(6, y));
  const worldX = -0.46 * sign + cx / 29;
  const rawZ = 9.76 + (cy / 6) * 0.42; // Front (-6) -> ~9.34, Neutral (0) -> 9.76, Back (+6) -> ~10.18
  const nearStumps = Math.abs(worldX) < STUMP_CLEAR_X;
  const worldZ = nearStumps
    ? Math.min(rawZ, STUMP_CLEAR_Z)
    : Math.min(rawZ, 10.18);
  return { x: cx, y: cy, worldX, worldZ };
}

export function clampPitchTarget(line: number, length: number) {
  return {
    line: Math.max(-PITCH_MAX_LINE, Math.min(PITCH_MAX_LINE, line)),
    length: Math.max(PITCH_MIN_LENGTH, Math.min(PITCH_MAX_LENGTH, length)),
  };
}

export function defaultLengthForVariation(spin: boolean, variation: number) {
  const lengths = spin
    ? [4.4, 3.8, 4.2, 4.6, 5.3, 4, 3.5, 4.35]
    : [5.5, 1, 8.6, 5.4, 4.7, 4.9, 5.6, 5.8];
  return lengths[variation] ?? 4.8;
}

export function lengthZone(length: number): { label: string; color: string } {
  if (length <= 1.8) return { label: "Yorker", color: "#bcfa57" };
  if (length <= 4.2) return { label: "Full", color: "#34d399" };
  if (length <= 6.4) return { label: "Good", color: "#38bdf8" };
  return { label: "Short", color: "#fb923c" };
}

export function targetToWorld(line: number, length: number, sign: number) {
  return {
    x: (line / 24) * sign,
    z: deliveryZ(17.8 - length),
  };
}

export function worldToTarget(worldX: number, worldZ: number, sign: number) {
  const line = worldX * sign * 24;
  const length = 17.8 - (worldZ - RELEASE_Z) / metresPerUnit;
  return clampPitchTarget(line, length);
}
