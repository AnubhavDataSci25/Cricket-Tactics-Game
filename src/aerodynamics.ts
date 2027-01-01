import { Quaternion, Vector3 } from "three";
import { bowlingPose, type Action } from "./bowlingMotion";

// SI units. Coordinates use the striker's off side (+x), up (+y), and
// release to striker (+z). Angular velocity is an axial vector in rad/s.
export const gravity = 9.81,
  radius = 0.036,
  mass = 0.156,
  tick = 1 / 120;
const area = Math.PI * radius * radius;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const unit = (x: number) => clamp(x, 0, 1);
export type Triple = [number, number, number];
export type Particle = {
  x: number;
  y: number;
  z: number;
  u: number;
  v: number;
  w: number;
};
export type Arc = { start: Particle; omega: Triple; duration: number };
export type Air = {
  density: number;
  roughness: number;
  damping: number;
  sideForce: number;
  seam: number;
  cd: number;
};
export type Pitch = {
  pace: number;
  bounce: number;
  seam: number;
  grip: number;
  hardness: number;
  moisture: number;
  grass: number;
  friction: number;
};
export const spinLength = (w: Triple) =>
  Math.sqrt(w[0] * w[0] + w[1] * w[1] + w[2] * w[2]);
export function airFor(
  action: Action,
  age: number,
  quality: number,
  side: number,
  speed: number,
  density = 1.2,
) {
  const pose = bowlingPose(action, 0, false);
  const spin = action.style === "Spin";
  const roughness = unit(1 - Math.exp(-age / 38));
  const seam = pose.seam * side;
  const reverse = unit((roughness - 0.5) / 0.22) * unit((speed - 31) / 5);
  const conventional = 1 - 0.67 * roughness;
  const sideForce = spin
    ? 0
    : quality *
      (conventional * (1 - reverse) - 0.86 * reverse) *
      (action.variation === 4 || action.variation === 5
        ? 0.9
        : action.variation >= 6 || action.variation === 3
          ? 0.11
          : 0.52);
  const air: Air = {
    density,
    roughness,
    seam,
    sideForce,
    damping: 0.104 + 0.065 * roughness,
    cd: 0.413 + 0.056 * roughness,
  };
  // x: over/underspin, y: drift, z: spin into the surface at impact.
  const axes: Triple[] = [
    [0.32, 0.31, 0.89],
    [-0.67, -0.18, 0.13],
    [0.35, 0.29, 0.91],
    [0.33, -0.36, -0.88],
    [1, 0.035, 0.02],
    [-0.4, 0.04, -0.07],
    [-1, 0.04, 0.02],
    [0.14, -0.43, -0.83],
  ];
  const sign = action.arm * side;
  const [x, y, z] = spin
    ? axes[action.variation]
    : action.variation === 6
      ? [-0.65, 0.06, 0.82]
      : action.variation === 7
        ? [-0.65, -0.06, -0.82]
        : [-Math.cos(seam), 0.014 * sign, Math.sin(seam)];
  const scale = pose.spinRate / Math.hypot(x, y, z);
  const omega: Triple = [
    x * scale,
    y * scale * (spin || action.variation >= 6 ? sign : 1),
    z * scale * (spin || action.variation >= 6 ? sign : 1),
  ];
  return { air, omega, reverse: reverse > 0.5 };
}

export function spinAt(w: Triple, t: number, damping: number): Triple {
  const k = Math.exp(-damping * t);
  return [w[0] * k, w[1] * k, w[2] * k];
}
// Integral of exponentially damped angular velocity. The spin axis
// changes at an impulse, so compose each interval on the left.
function angleTime(t: number, damping: number) {
  return damping === 0 ? t : -Math.expm1(-damping * t) / damping;
}
const axis = new Vector3(),
  rotation = new Quaternion();
export function rotateSpin(
  q: Quaternion,
  w: readonly number[],
  t: number,
  damping: number,
  side = 1,
) {
  axis.set(w[0], w[1] * side, w[2] * side);
  const speed = axis.length();
  if (speed > 0 && t > 0)
    q.premultiply(
      rotation.setFromAxisAngle(
        axis.divideScalar(speed),
        speed * angleTime(t, damping),
      ),
    );
  return q;
}
// Rotate the seam normal with the very same spin as the leather mesh.
// Only x and z are needed for the seam force in the horizontal plane.
function seamFactor(air: Air, w: Triple, t: number, speed = spinLength(w)) {
  const x = Math.cos(air.seam),
    z = -Math.sin(air.seam);
  if (!speed) return -x * z;
  const i = w[0] / speed,
    j = w[1] / speed,
    k = w[2] / speed;
  const a = speed * angleTime(t, air.damping),
    s = Math.sin(a),
    c = Math.cos(a);
  const dot = (i * x + k * z) * (1 - c);
  return -(x * c + j * z * s + i * dot) * (z * c - j * x * s + k * dot);
}

export function acceleration(
  air: Air,
  omega: Triple,
  t: number,
  u: number,
  v: number,
  w: number,
  out: Triple = [0, 0, 0],
) {
  const speed = Math.sqrt(u * u + v * v + w * w);
  const k = (0.5 * air.density * area) / mass;
  const drag = k * air.cd * speed;
  const decay = Math.exp(-air.damping * t);
  const spin = spinLength(omega);
  const ratio = (radius * spin * decay) / Math.max(0.01, speed);
  const magnus = (k * 0.58 * radius * decay) / (1 + 1.65 * ratio);
  const lateral = air.sideForce
    ? k * air.sideForce * seamFactor(air, omega, t, spin) * speed
    : 0;
  out[0] = -drag * u + magnus * (omega[1] * w - omega[2] * v) + lateral * w;
  out[1] = -gravity - drag * v + magnus * (omega[2] * u - omega[0] * w);
  out[2] = -drag * w + magnus * (omega[0] * v - omega[1] * u) - lateral * u;
  return out;
}

// Midpoint integration. Subdivide each fixed tick for high translation
// or fast seam rotation. Scratch vectors never escape the synchronous step.
const a: Triple = [0, 0, 0],
  b: Triple = [0, 0, 0];
function integrate(
  p: Particle,
  air: Air,
  omega: Triple,
  t: number,
  dt: number,
) {
  const n = clamp(
    Math.ceil(
      Math.max(
        (Math.hypot(p.u, p.v, p.w) * dt) / 0.27,
        (spinLength(omega) * dt) / 0.72,
      ),
    ),
    1,
    8,
  );
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    acceleration(air, omega, t, p.u, p.v, p.w, a);
    const u = p.u + a[0] * h * 0.5,
      v = p.v + a[1] * h * 0.5,
      w = p.w + a[2] * h * 0.5;
    acceleration(air, omega, t + h * 0.5, u, v, w, b);
    p.x += u * h;
    p.y += v * h;
    p.z += w * h;
    p.u += b[0] * h;
    p.v += b[1] * h;
    p.w += b[2] * h;
    t += h;
  }
}
type Track = { points: Particle[]; duration: number; last: Particle };
const tracks = new WeakMap<Arc, Track>();
// Store only launch conditions in a save. Cache uniform samples for the
// active ball, and rebuild once on loading a saved review.
export function trace(
  air: Air,
  arc: Arc,
  until: "time" | "depth" | "ground" = "time",
  depth = 0,
  record = true,
) {
  const known = tracks.get(arc);
  if (known) return known;
  const p = { ...arc.start },
    points = [arc.start];
  let t = 0;
  const before = { ...p };
  const limit = until === "time" ? arc.duration : until === "ground" ? 14 : 3;
  for (let i = 0; t < limit - 1e-10; i++) {
    const dt = Math.min(tick, limit - t);
    Object.assign(before, p);
    integrate(p, air, arc.omega, t, dt);
    if (
      (until === "depth" && p.z >= depth) ||
      (until === "ground" && p.y <= 0 && p.v <= 0)
    ) {
      let lo = 0,
        hi = dt;
      for (let j = 0; j < 22; j++) {
        const h = (lo + hi) * 0.5;
        Object.assign(p, before);
        integrate(p, air, arc.omega, t, h);
        if (until === "depth" ? p.z < depth : p.y > 0) lo = h;
        else hi = h;
      }
      Object.assign(p, before);
      integrate(p, air, arc.omega, t, hi);
      t += hi;
      if (until === "depth") p.z = depth;
      else p.y = 0;
      if (record) points.push({ ...p });
      break;
    }
    t = Math.min(limit, (i + 1) * tick);
    if (record) points.push({ ...p });
  }
  const track = { points, duration: t, last: p };
  if (record) {
    arc.duration = t;
    tracks.set(arc, track);
  }
  return track;
}
export function interpolate(path: Track, time: number) {
  const t = clamp(time, 0, path.duration);
  const i = Math.floor(t / tick);
  const p = path.points[i],
    q = path.points[i + 1];
  if (!q || t >= path.duration) return path.last;
  const dt = Math.min(tick, path.duration - i * tick);
  const f = (t - i * tick) / dt;
  const k = f * (1 - f);
  // Cubic Hermite position preserves both endpoint velocities.
  const value = (x: number, y: number, u: number, v: number) =>
    x + (y - x) * f + k * ((y - x) * (2 * f - 1) + dt * (u * (1 - f) - v * f));
  return {
    x: value(p.x, q.x, p.u, q.u),
    y: value(p.y, q.y, p.v, q.v),
    z: value(p.z, q.z, p.w, q.w),
    u: p.u + (q.u - p.u) * f,
    v: p.v + (q.v - p.v) * f,
    w: p.w + (q.w - p.w) * f,
  };
}
export function depthTime(track: Track, z: number) {
  const start = track.points[0].z;
  let t = track.duration * unit((z - start) / (track.last.z - start));
  for (let i = 0; i < 5; i++) {
    const p = interpolate(track, t);
    if (Math.abs(p.z - z) < 1e-9) break;
    t = clamp(t + (z - p.z) / Math.max(0.1, p.w), 0, track.duration);
  }
  return t;
}
export function launch(
  air: Air,
  omega: Triple,
  speed: number,
  h: number,
  x: number,
  land: number,
  aimX: number,
  aimAtBounce: boolean,
) {
  const start = {
    x,
    y: h,
    z: 0,
    u: ((aimX - x) * speed) / land,
    v: (gravity * 0.5 * land) / speed - (h * speed) / land,
    w: speed,
  };
  const arc: Arc = { start, omega, duration: 0 };
  // Shoot through a selected pitch marker. For AI line choices retain the
  // release bearing, allowing swing to move the landing point.
  for (let i = 0; i < 8; i++) {
    const { last } = trace(air, arc, "depth", land, false);
    const dx = aimAtBounce ? aimX - last.x : 0;
    if (Math.abs(last.y) + Math.abs(dx) < 1e-8) break;
    start.u += (dx * speed) / land;
    start.v -= (last.y * speed) / land;
  }
  const path = trace(air, arc, "depth", land);
  const last = path.last;
  if (Math.abs(last.y) > 0.001)
    throw new Error("Pitch target outside launch envelope");
  last.y = 0;
  path.points[path.points.length - 1].y = 0;
  return { arc, last, swing: last.x - x - (start.u * land) / speed };
}

export function rebound(
  p: Particle,
  omega: Triple,
  pitch: Pitch,
  wear: number,
  noise: number,
  action: Action,
  skill: number,
  air: Air,
  t: number,
  side: number,
) {
  const spin = action.style === "Spin",
    variation = action.variation;
  const [wx, wy, wz] = spinAt(omega, t, air.damping);
  const incidence = Math.atan2(-p.v, Math.hypot(p.u, p.w));
  const skid = spin && [1, 5, 6].includes(variation);
  const cor = clamp(
    pitch.bounce *
      (1 +
        0.09 * (pitch.hardness - 0.7) -
        0.09 * (pitch.moisture - 0.18) +
        0.1 * (incidence - 0.21) +
        0.28 * wear * noise) *
      (spin && variation === 4
        ? 1.16
        : skid
          ? variation === 6
            ? 0.77
            : 0.92
          : 1),
    0.24,
    0.82,
  );
  const vertical = -p.v * cor;
  const slipZ = p.w - wx * radius,
    slipX = p.u + wz * radius;
  const mu = pitch.friction * (1 + 0.17 * wear - 0.18 * pitch.moisture);
  const loss =
    Math.min(
      Math.abs(slipZ) / 3.5,
      mu * (vertical - p.v),
      p.w * (1 - pitch.pace + (spin ? 0.034 : 0)),
    ) * (skid ? 0.72 : 1);
  const dw = -Math.sign(slipZ) * loss;
  const sidespin = spin || variation >= 6;
  const seam = seamFactor(air, omega, t);
  const deviation = sidespin
    ? 0
    : (variation === 0 ? 0.024 : 0.008) *
      pitch.seam *
      (1 + 0.38 * pitch.grass) *
      side *
      (noise >= 0 ? 1 : -1) *
      (0.79 + Math.min(0.4, Math.abs(seam) * 2.6));
  const grip = clamp(
    pitch.grip * skill * (0.93 + 0.36 * incidence) * (skid ? 0.42 : 1),
    0.15,
    2.7,
  );
  const du = sidespin
    ? -clamp(
        (slipX - p.u * 0.87) * grip * 0.235,
        -mu * (vertical - p.v),
        mu * (vertical - p.v),
      )
    : 0;
  const forward = p.w + dw - p.w * 0.045 * wear;
  const u = (p.u * forward) / p.w + du + forward * deviation;
  // Friction changes both translation and angular momentum. Turf absorbs
  // some of the angular impulse as the ball and surface deform.
  const retention = 0.68 + 0.18 * pitch.hardness - 0.15 * wear;
  const spinAfter: Triple = [
    wx * retention - (dw * 0.74) / radius,
    wy * retention,
    wz * retention + (du * 1.45) / radius,
  ];
  return {
    start: { x: p.x, y: 0, z: p.z, u, v: vertical, w: forward },
    omega: spinAfter,
    duration: 0,
    cor,
    incidence,
    skid,
    breakAngle: du / forward + deviation,
  };
}

export type Flight = {
  air: Air;
  pre: Arc;
  post: Arc;
  age: number;
  reverse: boolean;
  cor: number;
  incidence: number;
  skid: boolean;
};
function afterBounce(f: Flight) {
  return tracks.get(f.post) ?? trace({ ...f.air, sideForce: 0 }, f.post);
}
// The animation, impact checks and DRS repeatedly query the same planes.
const crossings = new WeakMap<Flight, Map<number, number>>();
export function plane(f: Flight, z: number) {
  let cache = crossings.get(f);
  if (!cache) crossings.set(f, (cache = new Map()));
  const time = cache.get(z);
  if (time !== undefined) return time;
  const result =
    z <= f.post.start.z
      ? depthTime(trace(f.air, f.pre), z)
      : f.pre.duration + depthTime(afterBounce(f), z);
  if (cache.size < 16) cache.set(z, result);
  return result;
}
export function airborne(f: Flight, t: number) {
  if (t < f.pre.duration) return interpolate(trace(f.air, f.pre), t);
  return interpolate(afterBounce(f), t - f.pre.duration);
}
export function flightSpin(f: Flight, t: number): Triple {
  return t < f.pre.duration
    ? spinAt(f.pre.omega, t, f.air.damping)
    : spinAt(f.post.omega, t - f.pre.duration, f.air.damping);
}
export function flightRotation(
  f: Flight,
  t: number,
  side: number,
  out: Quaternion,
) {
  out
    .setFromAxisAngle(axis.set(0, 1, 0), Math.PI + f.air.seam * side)
    .multiply(rotation.setFromAxisAngle(axis.set(0, 0, 1), Math.PI / 2));
  rotateSpin(
    out,
    f.pre.omega,
    Math.min(t, f.pre.duration),
    f.air.damping,
    side,
  );
  return rotateSpin(out, f.post.omega, t - f.pre.duration, f.air.damping, side);
}
