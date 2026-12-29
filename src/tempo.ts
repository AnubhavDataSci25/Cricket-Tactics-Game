// The control clock ends at the ideal press. Preserve actual ball speeds and
// keep the final 115 ms of bat travel separate from the reaction window.
export const runUpMs = (bat: boolean) => (bat ? 630 : 1251);
export const flightMsFor = (seconds: number) => seconds * 1120;
export const bowlTarget = 1068;
// Scale the marker and feedback together. The ball and ideal press stay in sync.
const sensitivity = (level: number) => 1.1 * (1 + level * 0.26);
export const meterPosition = (t: number, level = 0) =>
  Math.max(0, Math.min(100, 50 + ((t - 1) * 100 * sensitivity(level)) / 0.7));
export const timingQuality = (ratio: number, level = 0) =>
  ratio < 0 ? 0 : Math.max(0, 1 - Math.abs(1 - ratio) * 4 * sensitivity(level));
