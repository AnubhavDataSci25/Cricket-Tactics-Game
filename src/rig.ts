import { Bone, Group, Quaternion, Skeleton, Vector3 } from "three";
import { vec, type Vec } from "./world";

// Metres in actor space. Rest limbs point down, -Z faces the play.
// A mirrored actor reflects the entire solved pose, never individual joints.
const down = vec(0, -1, 0);
const neutral = new Quaternion();
export const upperArm = 0.345,
  forearm = 0.335,
  thigh = 0.44,
  shin = 0.43;
export const soleHeight = 0.069;
const limit = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));
export function ease(t: number) {
  t = limit(t, 0, 1);
  return t * t * (3 - 2 * t);
}
function local(parent: Quaternion, target: Quaternion) {
  return parent.clone().invert().multiply(target);
}
function bounded(q: Quaternion, angle: number) {
  const a = neutral.angleTo(q);
  return a > angle ? neutral.clone().slerp(q, angle / a) : q;
}
function fk(origin: Vec, rotation: Quaternion, offset: Vec) {
  return offset.clone().applyQuaternion(rotation).add(origin);
}

// Clamp the target, never stretch a bone. The pole determines the hinge plane.
export function hinge(
  root: Vec,
  target: Vec,
  pole: Vec,
  a: number,
  b: number,
  min: number,
  max: number,
) {
  const axis = target.clone().sub(root);
  const span = (angle: number) =>
    Math.sqrt(a * a + b * b + 2 * a * b * Math.cos(angle));
  const length = limit(axis.length(), span(max), span(min));
  if (axis.lengthSq() < 1e-10) axis.copy(down);
  axis.normalize();
  const normal = pole.clone().addScaledVector(axis, -pole.dot(axis));
  if (normal.lengthSq() < 1e-7) {
    normal.set(0, 0, 1);
    if (Math.abs(axis.z) > 0.95) normal.set(1, 0, 0);
    normal.addScaledVector(axis, -normal.dot(axis));
  }
  const along = (length * length + a * a - b * b) / (2 * length);
  const mid = root
    .clone()
    .addScaledVector(axis, along)
    .addScaledVector(
      normal.normalize(),
      Math.sqrt(Math.max(0, a * a - along * along)),
    );
  const end = root.clone().addScaledVector(axis, length);
  const upper = new Quaternion().setFromUnitVectors(
    down,
    mid.clone().sub(root).normalize(),
  );
  const lower = new Quaternion()
    .setFromUnitVectors(
      mid.clone().sub(root).normalize(),
      end.clone().sub(mid).normalize(),
    )
    .multiply(upper);
  return { mid, end, upper, lower };
}

export type Phase =
  "idle" | "ready" | "anticipation" | "action" | "follow" | "recovery";
// Blend *before* pinning endpoints. Preserve short-lived outgoing momentum
// across interrupts. Cuts and replay samples always rebuild from their clock.
export class PoseTransition {
  phase: Phase = "idle";
  private last = -Infinity;
  private start = -Infinity;
  private q = new Quaternion();
  private from = new Quaternion();
  private p = vec();
  private velocity = vec();
  private origin = vec();
  private carried = vec();
  sample(phase: Phase, time: number, p: Vec, q: Quaternion, cut: boolean) {
    const dt = time - this.last;
    if (cut || dt <= 0 || dt > 0.2) {
      this.start = -Infinity;
      this.velocity.setScalar(0);
    } else if (this.phase !== phase) {
      this.start = time - dt;
      this.from.copy(this.q);
      this.origin.copy(this.p);
      this.carried.copy(this.velocity).clampLength(0, 1.4);
    }
    const age = time - this.start;
    const duration =
      phase === "action" ? 0.043 : phase === "follow" ? 0.065 : 0.14;
    if (age < duration) {
      const w = 1 - ease(age / duration);
      p.lerp(this.origin, w).addScaledVector(this.carried, age * w);
      q.slerp(this.from, w);
    }
    if (dt > 0 && dt <= 0.2 && !cut)
      this.velocity.subVectors(p, this.p).divideScalar(dt);
    this.q.copy(q);
    this.p.copy(p);
    this.last = time;
    this.phase = phase;
  }
}

// Track root travel in metres. The contact portion advances in local Z at
// exactly the root's speed, pinning the shoe on a straight path.
export function runningStep(distance: number, side: number) {
  const period = 3.2,
    contact = 0.25;
  const u = (distance / period + (side > 0 ? 0.5 : 0)) % 1;
  if (u < contact) return { z: period * (u - contact / 2), y: 0, roll: 0 };
  const t = (u - contact) / (1 - contact),
    arc = Math.sin(Math.PI * t);
  return {
    z: period * (u - contact / 2 - ease(t)),
    y: 0.28 * arc * arc,
    roll: -0.55 * arc * arc,
  };
}

export function battingStep(
  side: number,
  load: number,
  plant: number,
  knee: number,
  step: number,
  charge: number,
  across = 0,
) {
  // One moving foot, one support. For a charge take two alternating steps,
  // reconstructing each anchor from absolute travel for replay seeking.
  const moving = side * plant < 0;
  const u = charge / 0.87;
  const travel = ease(2 * u - (side < 0 ? 0 : 1));
  const advance = charge - 0.87 * travel;
  const stride = moving ? plant : 0;
  const lift =
    0.08 * Math.sin(Math.PI * load) * (moving ? 1 : side > 0 ? knee : 0) +
    0.13 * Math.sin(Math.PI * travel);
  return vec(
    side * 0.176 + (moving ? across : 0),
    soleHeight + lift,
    side * 0.136 -
      (side < 0 ? 0.09 : 0.05) * step -
      stride +
      advance +
      (side > 0 ? 0.18 * knee : 0),
  );
}

export function createRig() {
  const bones: Bone[] = [];
  function bone(parent: Bone | null, name: string, x = 0, y = 0, z = 0) {
    const b = new Bone();
    b.name = name;
    b.position.set(x, y, z);
    parent?.add(b);
    bones.push(b);
    return b;
  }
  const pelvis = bone(null, "Pelvis", 0, 0.92);
  const spine = bone(pelvis, "Spine", 0, 0.13);
  const chest = bone(spine, "Chest", 0, 0.17);
  const neck = bone(chest, "Neck", 0, 0.24);
  const head = bone(neck, "Head", 0, 0.133, -0.026);
  const limbs = [-1, 1].map((side) => {
    const label = side < 0 ? ".L" : ".R";
    const clavicle = bone(chest, "Clavicle" + label, side * 0.042, 0.126);
    const shoulder = bone(clavicle, "Shoulder" + label, side * 0.153);
    const arm = bone(shoulder, "UpperArm" + label);
    const elbow = bone(arm, "Elbow" + label, 0, -upperArm);
    const lower = bone(elbow, "Forearm" + label);
    const wrist = bone(lower, "Wrist" + label, 0, -forearm);
    const hand = bone(wrist, "Hand" + label);
    const fingers = ["Thumb", "Index", "Middle", "Ring", "Little"].map((name) =>
      bone(hand, name + label),
    );
    const leg = bone(pelvis, "Thigh" + label, side * 0.09, -0.005);
    const knee = bone(leg, "Knee" + label, 0, -thigh);
    const calf = bone(knee, "Shin" + label);
    const ankle = bone(calf, "Ankle" + label, 0, -shin);
    const foot = bone(ankle, "Foot" + label);
    const toe = bone(foot, "Toe" + label, 0, -0.03, -0.12);
    return {
      side,
      clavicle,
      shoulder,
      arm,
      elbow,
      lower,
      wrist,
      hand,
      fingers,
      leg,
      knee,
      calf,
      ankle,
      foot,
      toe,
      hip: vec(),
      anchor: vec(),
      socket: vec(),
      target: vec(),
      base: vec(),
    };
  });
  pelvis.updateMatrixWorld(true);
  const skeleton = new Skeleton(bones);
  const waist = new Quaternion(),
    top = new Quaternion();
  const crown = vec(),
    gaze = vec();
  function body(
    position: Vec,
    rotation: Quaternion,
    look: Quaternion,
    handle?: Vec,
    hipLead = 0,
    kneel = 0,
  ) {
    // Distribute lean and twist. Lower the pelvis until both legs can reach
    // their pins. The root path remains owned by the match simulation.
    waist.identity().slerp(rotation, 0.23);
    if (hipLead)
      waist.premultiply(
        new Quaternion().setFromAxisAngle(vec(0, 1, 0), hipLead),
      );
    top.copy(rotation);
    for (const l of limbs) {
      l.hip.copy(l.leg.position).applyQuaternion(waist);
      const dx = position.x + l.hip.x - l.anchor.x,
        dz = position.z + l.hip.z - l.anchor.z;
      const available = Math.sqrt(
        Math.max(0.04, (thigh + shin - 0.003) ** 2 - dx * dx - dz * dz),
      );
      position.y = Math.min(position.y, l.anchor.y + available - l.hip.y);
    }
    // For sweeps, rest the back pad on the strip. Work back from the
    // planted boot through the shin to find the required hip height.
    if (kneel > 0) {
      const rear = limbs[1];
      const kneeY = 0.103;
      const z =
        rear.anchor.z - Math.sqrt(shin * shin - (kneeY - rear.anchor.y) ** 2);
      const x = position.x + rear.hip.x - rear.anchor.x;
      const length = Math.sqrt(
        Math.max(
          0.04,
          thigh * thigh - x * x - (position.z + rear.hip.z - z) ** 2,
        ),
      );
      position.y += (kneeY + length - rear.hip.y - position.y) * kneel;
    }
    pelvis.position.copy(position);
    pelvis.quaternion.copy(waist);
    const middle = waist.clone().slerp(top, 0.62);
    const lumbar = fk(position, waist, spine.position);
    // Bounded FABRIK pass from the rooted lumbar joint to the shoulder
    // midpoint. Only spend the extra solve when a hand needs more reach.
    if (handle) {
      const mid = fk(lumbar, middle, chest.position);
      const high = vec(0, 0.126, 0);
      const end = fk(mid, top, high);
      const delta = handle.clone().sub(end);
      const excess = delta.length() - 0.52;
      if (excess > 0) {
        const target = end.clone().add(delta.setLength(Math.min(0.09, excess)));
        for (let i = 0; i < 3; i++) {
          mid.sub(target).setLength(0.126).add(target);
          mid.sub(lumbar).setLength(0.17).add(lumbar);
          end.subVectors(target, mid).setLength(0.126).add(mid);
          if (end.distanceToSquared(target) < 1e-6) break;
        }
        function aim(q: Quaternion, axis: Vec, to: Vec) {
          const from = axis.clone().applyQuaternion(q).normalize();
          q.premultiply(
            bounded(
              new Quaternion().setFromUnitVectors(from, to.normalize()),
              0.24,
            ),
          );
        }
        aim(middle, chest.position, mid.clone().sub(lumbar));
        aim(top, high, end.sub(mid));
        rotation.copy(top);
      }
    }
    spine.quaternion.copy(local(waist, middle));
    chest.quaternion.copy(local(middle, top));
    const sternum = fk(lumbar, middle, chest.position);
    crown.copy(fk(sternum, top, neck.position));
    const tilt = bounded(local(top, look), 1.32);
    neck.quaternion.identity().slerp(tilt, 0.55);
    head.quaternion.copy(local(neck.quaternion, tilt));
    gaze.copy(fk(crown, top.clone().multiply(neck.quaternion), head.position));
    for (const l of limbs) {
      l.hip.add(position);
      l.base.copy(fk(sternum, top, l.clavicle.position));
      l.clavicle.quaternion.identity();
      l.socket.copy(fk(l.base, top, l.shoulder.position));
    }
    return { crown, gaze, look: top.clone().multiply(tilt) };
  }
  // Correct the shoulder girdle first (one bounded CCD step per clavicle).
  // Each grip socket defines a reach sphere for the *same* rigid handle.
  function grip(bat: Group, both: boolean, lock = 0) {
    const intended = lock ? bat.position.clone() : null;
    const active = both ? limbs : [limbs[1]];
    const radius = upperArm + forearm - 0.002;
    for (const l of active) {
      l.target
        .set(0, both ? (l.side < 0 ? 0.12 : 0.004) : 0.04, 0)
        .applyQuaternion(bat.quaternion);
      const desired = bat.position.clone().add(l.target).sub(l.socket);
      const reach = desired.length();
      const residual = reach - limit(reach, 0.19, radius - 0.035);
      if (residual !== 0) {
        const offset = l.shoulder.position.clone();
        const toward = desired
          .normalize()
          .applyQuaternion(top.clone().invert())
          .multiplyScalar(residual)
          .add(offset);
        l.clavicle.quaternion.copy(
          bounded(
            new Quaternion().setFromUnitVectors(
              offset.normalize(),
              toward.normalize(),
            ),
            0.48,
          ),
        );
        l.socket.copy(
          fk(
            l.base,
            top.clone().multiply(l.clavicle.quaternion),
            l.shoulder.position,
          ),
        );
      }
    }
    const up = vec(0, 1, 0).applyQuaternion(bat.quaternion);
    const minY =
      0.01 +
      0.755 * Math.max(0, up.y) +
      0.068 * Math.sqrt(Math.max(0, 1 - up.y * up.y));
    const delta = vec();
    const chestPoint = limbs[0].base.clone().lerp(limbs[1].base, 0.5);
    // Keep the handle and blade outside chest and helmet volumes. Push
    // toward the open side and then enforce both shoulder reach limits.
    function clear(centre: Vec, radius: number) {
      const along = limit(
        delta.subVectors(centre, bat.position).dot(up),
        -0.755,
        0.16,
      );
      delta.copy(bat.position).addScaledVector(up, along).sub(centre);
      if (delta.lengthSq() >= radius * radius) return false;
      if (delta.lengthSq() < 1e-8) delta.set(0, 0, -0.001);
      bat.position.addScaledVector(delta, radius / delta.length() - 1);
      return true;
    }
    for (let i = 0; i < 10; i++) {
      let solved = true;
      if (clear(chestPoint, 0.208)) solved = false;
      if (clear(gaze, 0.187)) solved = false;
      for (const l of active) {
        delta.copy(bat.position).add(l.target).sub(l.socket);
        const dist = delta.length();
        // Allow a tucked elbow for low sweep shots against a lower release.
        if (dist > radius || dist < 0.162) {
          if (dist < 1e-6) delta.set(0, 0, -1);
          bat.position.addScaledVector(
            delta.normalize(),
            limit(dist, 0.162, radius) - dist,
          );
          solved = false;
        }
      }
      if (bat.position.y < minY) {
        bat.position.y = minY;
        solved = false;
      }
      if (solved) break;
    }
    // At impact move the weight through the shot instead of pulling
    // the willow off its path. Keep the existing foot pins reachable.
    const shift = vec();
    if (intended) {
      shift
        .subVectors(intended, bat.position)
        .clampLength(0, 0.12)
        .multiplyScalar(lock);
      shift.y = Math.max(minY - bat.position.y, shift.y);
      const reach = thigh + shin - 0.001;
      for (const l of limbs) {
        const hip = l.hip.clone().sub(l.anchor);
        if (delta.copy(hip).add(shift).lengthSq() > reach * reach) {
          const b = hip.dot(shift),
            a = shift.lengthSq();
          if (a > 1e-10)
            shift.multiplyScalar(
              limit(
                (Math.sqrt(
                  Math.max(0, b * b + a * (reach * reach - hip.lengthSq())),
                ) -
                  b) /
                  a,
                0,
                1,
              ),
            );
        }
      }
      pelvis.position.add(shift);
      for (const l of limbs) {
        l.hip.add(shift);
        l.socket.add(shift);
        l.base.add(shift);
      }
      gaze.add(shift);
      bat.position.add(shift);
    }
    for (const l of active) l.target.add(bat.position);
    return shift;
  }

  type Limb = (typeof limbs)[number];
  function solveLeg(
    l: Limb,
    pole: Vec,
    shoe: Quaternion,
    roll: number,
    kneel = 0,
  ) {
    if (kneel && l.side > 0) {
      const pad = l.anchor.clone();
      pad.z -= Math.sqrt(shin * shin - (0.103 - pad.y) ** 2);
      pad.y = 0.103;
      pole.lerp(pad.sub(l.hip).normalize(), kneel);
    }
    const ik = hinge(l.hip, l.anchor, pole, thigh, shin, 0.065, 2.66);
    l.leg.quaternion.copy(local(waist, ik.upper));
    const bend = local(ik.upper, ik.lower);
    l.knee.quaternion.identity().slerp(bend, 0.5);
    l.calf.quaternion.copy(local(l.knee.quaternion, bend));
    l.ankle.quaternion.copy(local(ik.lower, shoe));
    l.foot.rotation.x = roll;
    l.toe.rotation.x = -roll * 0.5;
    return ik;
  }
  function solveArm(
    l: Limb,
    target: Vec,
    pole: Vec,
    orientation?: Quaternion,
    curl = 0,
    pronation = 0,
  ) {
    if (orientation) {
      // The hinge can swivel about the shoulder-to-grip line without
      // moving either endpoint. Bias its plane out of the helmet volume
      // before solving, especially when a drive crosses the face.
      const axis = target.clone().sub(l.socket).normalize();
      const away = l.socket.clone().sub(gaze);
      away.addScaledVector(axis, -away.dot(axis));
      const distance = away.length();
      if (distance < 0.38) {
        const weight = ease((0.38 - distance) / 0.17);
        pole.normalize().addScaledVector(away.normalize(), weight * 1.65);
      }
    }
    const ik = hinge(l.socket, target, pole, upperArm, forearm, 0.045, 2.67);
    const base = top.clone().multiply(l.clavicle.quaternion);
    const shoulder = local(base, ik.upper);
    l.shoulder.quaternion.identity().slerp(shoulder, 0.32);
    l.arm.quaternion.copy(local(l.shoulder.quaternion, shoulder));
    const bend = local(ik.upper, ik.lower);
    l.elbow.quaternion.identity().slerp(bend, 0.5);
    l.lower.quaternion.copy(local(l.elbow.quaternion, bend));
    // Axial forearm roll changes the glove approach without displacing the
    // wrist centre. The remaining rotation goes into the palm constraint.
    if (pronation) {
      const twist = new Quaternion().setFromAxisAngle(
        down,
        limit(pronation, -1.17, 1.17),
      );
      l.lower.quaternion.multiply(twist);
      ik.lower.multiply(twist);
    }
    const wrist = orientation ? local(ik.lower, orientation) : new Quaternion();
    l.wrist.quaternion.copy(bounded(wrist, 1.08));
    l.hand.quaternion.copy(local(l.wrist.quaternion, wrist));
    l.fingers.forEach(
      (finger, i) => (finger.rotation.x = (i === 0 ? -0.22 : 0.42) * curl),
    );
    return ik;
  }
  return {
    skeleton,
    pelvis,
    spine,
    chest,
    neck,
    head,
    limbs,
    body,
    solveLeg,
    solveArm,
    grip,
  };
}
export type Rig = ReturnType<typeof createRig>;
