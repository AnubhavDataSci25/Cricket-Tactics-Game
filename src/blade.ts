import { Matrix4, Quaternion } from "three";
import { deliveryZ } from "./crease";
import { sample, type Delivery } from "./physics";
import { vec, type Vec } from "./world";

// Metres, seconds, kg. The striker faces -Z, X points to the off side.
// Store arrays in the match log so a replay survives a JSON round trip.
export const blade = {
  width: 0.108,
  length: 0.64,
  thickness: 0.052,
  centre: 0.435,
  sweet: 0.55,
  radius: 0.036,
  mass: 0.156,
};
const half = vec(blade.width / 2, blade.length / 2, blade.thickness / 2);
const low = half.clone().negate();
const limit = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
export type BladePath = {
  time: number;
  grip: number[];
  rotation: number[];
  linear: number[];
  angular: number[];
};
export function bladeFrame(track: BladePath, t: number) {
  const dt = t - track.time;
  const spin = vec().fromArray(track.angular);
  const theta = spin.length() * dt;
  const q = new Quaternion().fromArray(track.rotation);
  if (theta)
    q.premultiply(new Quaternion().setFromAxisAngle(spin.normalize(), theta));
  const grip = vec()
    .fromArray(track.grip)
    .addScaledVector(vec().fromArray(track.linear), dt);
  const centre = vec(0, -blade.centre, 0).applyQuaternion(q).add(grip);
  return { q, grip, centre };
}
export function ballCentre(d: Delivery, time: number) {
  const p = sample(d, time);
  return vec(p.x, p.height + 0.043, deliveryZ(p.z));
}
export function incomingAt(d: Delivery, t: number) {
  return ballCentre(d, t + 0.0001)
    .sub(ballCentre(d, t - 0.0001))
    .multiplyScalar(5000);
}
export function pointVelocity(track: BladePath, t: number, point: Vec) {
  const r = point.clone().sub(bladeFrame(track, t).grip);
  return vec()
    .fromArray(track.angular)
    .cross(r)
    .add(vec().fromArray(track.linear));
}

// Exact sphere/box distance including rounded Minkowski edges and corners.
export function separation(track: BladePath, t: number, ball: Vec) {
  const { q, centre } = bladeFrame(track, t);
  const p = ball.clone().sub(centre).applyQuaternion(q.clone().invert());
  const local = p.clone().clamp(low, half);
  const normal = p.clone().sub(local);
  const distance = normal.length();
  if (distance > 1e-10) normal.divideScalar(distance);
  else {
    const axis = [0, 1, 2].reduce((a, b) =>
      half.getComponent(a) - Math.abs(p.getComponent(a)) <
      half.getComponent(b) - Math.abs(p.getComponent(b))
        ? a
        : b,
    );
    const sign = p.getComponent(axis) >= 0 ? 1 : -1;
    normal.setComponent(axis, sign);
    local.setComponent(axis, sign * half.getComponent(axis));
  }
  const point = local.clone().applyQuaternion(q).add(centre);
  const face = normal.z;
  normal.applyQuaternion(q);
  return { time: t, gap: distance - blade.radius, local, point, normal, face };
}
type Manifold = ReturnType<typeof separation>;
// Advance by a conservative bound on separation change, including the
// outermost rotating corner. Neither the render rate nor frame endpoints
// determine a hit. Refine a crossing to well below a tenth of a millimetre.
export function sweep(
  track: BladePath,
  ballAt: (t: number) => Vec,
  start: number,
  end: number,
  maxSpeed: number,
) {
  const bound =
    maxSpeed +
    vec().fromArray(track.linear).length() +
    0.762 * vec().fromArray(track.angular).length();
  let t = start,
    last = t,
    closest = Infinity;
  let hit: Manifold | undefined;
  while (t <= end) {
    const s = separation(track, t, ballAt(t));
    closest = Math.min(closest, s.gap);
    if (s.gap <= 0.000002) {
      let lo = last,
        hi = t;
      for (let i = 0; i < 16 && hi - lo > 1e-8; i++) {
        const mid = (lo + hi) / 2;
        if (separation(track, mid, ballAt(mid)).gap <= 0.000002) hi = mid;
        else lo = mid;
      }
      hit = separation(track, hi, ballAt(hi));
      break;
    }
    if (t >= end) break;
    last = t;
    t = Math.min(end, t + Math.min(0.0025, s.gap / Math.max(0.001, bound)));
  }
  return { hit, closest: Number.isFinite(closest) ? closest : 1 };
}
export function region(s: Manifold, crossBat: boolean) {
  const along = s.local.y + blade.sweet - blade.centre;
  const across = s.local.x;
  if (Math.abs(across) >= half.x - 1e-7) {
    if (crossBat) return s.normal.y > 0 ? "Top edge" : "Bottom edge";
    return across < 0 ? "Inside edge" : "Outside edge";
  }
  if (along < -0.12) return "Toe";
  if (along > 0.16) return "Shoulder";
  if (s.face > 0) return "Back";
  return Math.abs(across) < 0.026 && Math.abs(along) < 0.085
    ? "Sweet spot"
    : "Off centre";
}
export function impactImpulse(
  track: BladePath,
  s: Manifold,
  incoming: Vec,
  spin: Vec,
  strength: number,
  block = false,
) {
  const n = s.normal,
    arm = n.clone().multiplyScalar(-blade.radius);
  const velocity = pointVelocity(track, s.time, s.point);
  const relative = incoming.clone().add(spin.clone().cross(arm)).sub(velocity);
  const closing = Math.max(0, -relative.dot(n));
  const along = s.local.y + blade.sweet - blade.centre;
  const edge = Math.abs(s.local.x) >= half.x - 1e-7;
  const back = s.face > 0;
  const quality = Math.exp(
    -0.37 * (s.local.x / 0.054) ** 2 - 0.48 * (along / 0.186) ** 2,
  );
  // A strike away from the centre of percussion twists the blade. The
  // effective inverse mass includes recoil about the long and short axes.
  const mass = 1.04 + 0.32 * strength;
  const invBat =
    1 / mass + along ** 2 / 0.074 + s.local.x ** 2 / 0.0027 + (edge ? 1.25 : 0);
  const restitution = block
    ? 0.09
    : back
      ? 0.18
      : edge
        ? 0.24
        : 0.23 + 0.29 * quality;
  const inv = 1 / blade.mass + invBat;
  const j = ((1 + restitution) * closing) / inv;
  const tangent = relative.clone().addScaledVector(n, -relative.dot(n));
  const inertia = 0.4 * blade.mass * blade.radius ** 2;
  const friction = Math.min(
    j * (edge ? 0.24 : 0.32),
    tangent.length() / (inv + blade.radius ** 2 / inertia),
  );
  const impulse = n
    .clone()
    .multiplyScalar(j)
    .addScaledVector(tangent.normalize(), -friction);
  const outgoing = incoming.clone().addScaledVector(impulse, 1 / blade.mass);
  const rotation = spin
    .clone()
    .addScaledVector(arm.cross(impulse), 1 / inertia);
  return {
    outgoing,
    rotation,
    velocity,
    impulse,
    restitution,
    quality,
    effectiveMass: 1 / invBat,
  };
}

// Construct the intended swing, not the outcome. Orient the willow towards
// the required change in momentum, retaining a vertical or cross-bat plane.
export function swingPath(
  d: Delivery,
  time: number,
  centre: Vec,
  tilt: number,
  aim: number,
  loft: number,
  speed: number,
  phase: number,
  strength: number,
  block: boolean,
  skew: number,
  stance: number,
) {
  const incoming = incomingAt(d, time);
  const idealMass = 1.04 + 0.32 * strength;
  const transfer = (block ? 1.09 : 1.52) / (1 + blade.mass / idealMass);
  const pace = incoming.length();
  const forward = Math.cos(aim);
  const normalSpeed = Math.max(0, speed);
  const outgoingSpeed = Math.max(3, (pace + normalSpeed) * transfer - pace);
  // A fine deflection uses a more open face to let the ball run on.
  loft = Math.max(loft, Math.max(0, -forward - 0.83) * 3.7);
  const intended = vec(
    Math.sin(aim) * Math.cos(loft),
    Math.sin(loft),
    -forward * Math.cos(loft),
  ).multiplyScalar(
    Math.min(outgoingSpeed, forward < 0 ? pace * 0.9 : outgoingSpeed),
  );
  const change = intended.sub(incoming);
  const n = change.clone().normalize();
  const up = vec(-Math.sin(tilt), Math.cos(tilt), 0);
  const vertical = Math.abs(tilt) < 1;
  if (vertical) {
    // Project the desired hand position onto the face plane. Resolve
    // wrist tilt around the normal without changing the launch direction.
    up.set(0, 1, 0).addScaledVector(n, -n.y).normalize();
    const across = up.clone().cross(n).negate();
    const handX = stance + 0.115 - 0.055 * tilt;
    const wanted =
      (handX - centre.x + n.x * (half.z + blade.radius)) / blade.sweet;
    const span = Math.hypot(up.x, across.x);
    if (span > 0.001) {
      const angle =
        Math.asin(limit(wanted / span, -0.94, 0.94)) -
        Math.atan2(up.x, across.x);
      up.applyAxisAngle(n, limit(angle, -0.93, 0.93));
    }
  } else {
    up.x += limit(
      (stance + 0.17 - centre.x - up.x * blade.sweet) * 1.45,
      -0.62,
      0.62,
    );
    up.addScaledVector(n, -up.dot(n)).normalize();
  }
  const z = n.clone().negate(),
    x = up.clone().cross(z).normalize();
  const q = new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(x, up, z),
  );
  const grip = centre
    .clone()
    .addScaledVector(n, -(half.z + blade.radius))
    .addScaledVector(up, blade.sweet)
    .addScaledVector(x, -skew);
  // A low yorker meets the lower blade. Slide the bat up its own
  // axis instead of allowing the toe to sweep below the pitch.
  const floor =
    0.01 +
    0.755 * Math.max(0, up.y) +
    0.068 * Math.sqrt(Math.max(0, 1 - up.y * up.y));
  if (grip.y < floor)
    grip.addScaledVector(up, (floor - grip.y) / Math.max(0.2, up.y));
  const contactSpeed = limit(
    change.length() / transfer + incoming.dot(n),
    -4,
    normalSpeed + 2,
  );
  const linear = n.clone().multiplyScalar(contactSpeed * 0.29);
  const angular = x.clone().multiplyScalar((contactSpeed * 0.71) / blade.sweet);
  return {
    time: time + phase,
    grip: grip.toArray(),
    rotation: q.toArray(),
    linear: linear.toArray(),
    angular: angular.toArray(),
  };
}
