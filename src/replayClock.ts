import { sample, atDepth, type Delivery } from "./physics";
import type { Contact } from "./contact";

export type ReplayMode = "Tracking" | "UltraEdge" | "Crease";
export const duration = { Tracking: 4600, UltraEdge: 3200, Crease: 3800 };
export const keyFrame = { Tracking: 3350, UltraEdge: 1600, Crease: 2400 };
export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

// Anchor each phase to the actual delivery clock. Slow progressively as the
// ball approaches the bat and the wicket plane.
export function trackingTime(d: Delivery, c: Contact, ms: number) {
  const end = atDepth(d, -1.12).time;
  if (ms < 1280) return d.bounceAt * clamp01(ms / 1280);
  if (ms < 2450)
    return d.bounceAt + (c.ball.time - d.bounceAt) * ((ms - 1280) / 1170);
  return c.ball.time + (end - c.ball.time) * clamp01((ms - 2450) / 900);
}
export const replayOffset = (mode: ReplayMode, ms: number) =>
  (ms - keyFrame[mode]) / (mode === "UltraEdge" ? 80000 : 10000);
export function trackingPoint(d: Delivery, time: number) {
  const p = sample(d, time);
  return {
    x: p.x * d.side,
    y: Math.max(0.036, p.height),
    z: d.span + 1.12 - p.z,
  };
}

// Time in milliseconds relative to closest approach. A miss only has the
// low-level background. The damped transient depends on the recorded contact.
export function edgeSignal(c: Contact, t: number) {
  const bed = 0.021 * Math.sin(14.3 * t) + 0.017 * Math.cos(4.8 * t);
  if (c.miss || t < 0) return bed;
  const energy = c.collision
    ? Math.min(0.98, 0.49 + 0.052 * Math.hypot(...c.collision.impulse))
    : c.edge
      ? 0.69
      : Math.min(0.98, 0.56 + c.exitSpeed * 0.011);
  return (
    bed +
    energy *
      Math.exp(-t / 2.25) *
      (0.76 * Math.cos(12 * t) + 0.24 * Math.cos(17 * t))
  );
}
