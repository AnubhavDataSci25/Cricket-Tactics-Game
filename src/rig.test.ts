import { blade, bladeFrame } from "./blade";
import { it, expect, vi } from "vitest";
import * as T from "three";
import { athlete } from "./player";
import { RELEASE_Z } from "./crease";
import {
  bowlingPose,
  bowlingRoot,
  paceActions,
  type Action,
} from "./bowlingMotion";
import { vec } from "./world";
import { shots, choices, contact } from "./contact";
import { squad } from "./engine";
import { deliver } from "./physics";
import {
  battingStep,
  runningStep,
  soleHeight,
  hinge,
  PoseTransition,
} from "./rig";
import type { motion } from "./ground";

// Exercise the production athlete without a browser canvas or a GL context.
vi.mock("./world", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./world")>()),
  paint: () => new T.Texture(),
}));
function actor(id = 0, skinned = true) {
  const material = new T.MeshStandardMaterial();
  return athlete(
    new T.Scene(),
    id,
    id < 2,
    [material, material],
    {
      geometry: new T.BufferGeometry(),
      face: () => ({ material, set: () => {} }),
    },
    skinned,
  );
}
const d = deliver(squad(1)[7], 0, 0, 0, 0, 1, false, 0, undefined, 0, 4);
function swing(shot: string, sign: number) {
  const mode = choices.findIndex((group) => group.includes(shot));
  return {
    shot,
    sign,
    x: 0,
    y: 0,
    t: 1,
    follow: 0.115,
    swingAt: 0,
    progress: 1,
    effort: 75,
    battingMode: mode,
    contact: contact(d, squad(0)[0], mode, shot, 0, 0, 0, undefined, 0, {
      power: 75,
    }),
  } as typeof motion;
}
it("deforms the weighted mesh, with independent skeletons and normalized weights", () => {
  const a = actor(),
    b = actor();
  const meshes = a.group.children.filter(
    (o): o is T.SkinnedMesh => o instanceof T.SkinnedMesh,
  );
  expect(meshes).toHaveLength(4);
  expect(a.rig.pelvis).not.toBe(b.rig.pelvis);
  const sample = () => meshes[1].getVertexPosition(90, vec());
  a.pose();
  a.group.updateMatrixWorld(true);
  const before = sample();
  a.pose(0, 0, 0, swing("Sweep", 1));
  a.group.updateMatrixWorld(true);
  expect(before.distanceTo(sample())).toBeGreaterThan(0.05);
  for (const mesh of meshes) {
    const w = mesh.geometry.getAttribute("skinWeight");
    let blends = 0;
    for (let i = 0; i < w.count; i++) {
      if (Math.abs(w.getX(i) + w.getY(i) - 1) > 1e-6) throw Error("weight sum");
      if (w.getX(i) * w.getY(i) > 0) blends++;
    }
    // The cuff stripes stay rigidly on their arm segment.
    if (mesh !== meshes[3]) expect(blends).toBeGreaterThan(0);
    else expect(blends).toBe(0);
  }
});
it("keeps both wrists on the handle and locks planted feet on all mirrored strokes", () => {
  const a = actor();
  let worst = 0,
    drift = 0;
  for (const sign of [-1, 1])
    for (const shot of Object.keys(shots)) {
      const m = swing(shot, sign);
      a.group.scale.x = sign;
      a.group.position.set(0.13, 0, 9.76);
      a.group.rotation.y = 0.23;
      const pins: T.Vector3[] = [];
      for (let i = 0; i <= 50; i++) {
        m.progress = i / 35;
        m.follow = (i - 35) / 50 + 0.115;
        a.sampleAt(m.follow, false);
        a.pose(0, 0, 0, m);
        a.group.updateMatrixWorld(true);
        for (const [j, l] of a.rig.limbs.entries()) {
          const socket = vec(0, l.side < 0 ? 0.12 : 0.004, 0).applyMatrix4(
            a.bat.matrixWorld,
          );
          const wrist = vec().setFromMatrixPosition(l.hand.matrixWorld);
          worst = Math.max(worst, wrist.distanceTo(socket));
          if (i >= 23) {
            const foot = vec().setFromMatrixPosition(l.foot.matrixWorld);
            pins[j] ??= foot;
            drift = Math.max(
              drift,
              foot.distanceTo(pins[j]),
              Math.abs(foot.y - soleHeight),
            );
          }
        }
      }
    }
  expect(worst).toBeLessThan(0.001);
  expect(drift).toBeLessThan(0.001);
});
it("pins the support shoe during a charge and the ground phase of a sprint", () => {
  for (let i = 0; i <= 40; i++) {
    const travel = i * 0.01;
    const support = battingStep(1, i / 40, i * 0.004, 0, 0, travel);
    expect(support.z - travel).toBeCloseTo(0.136, 6);
    expect(support.y).toBeCloseTo(soleHeight);
    const stride = runningStep(travel, -1);
    expect(stride.z - travel).toBeCloseTo(-0.4);
    expect(stride.y).toBe(0);
  }
});
it("preserves bone lengths even at singular poles and unreachable targets", () => {
  for (const p of [
    vec(),
    vec(0, 3, 0),
    vec(0, -0.02, 0),
    vec(0.17, 0.44, -0.2),
  ]) {
    const { mid, end } = hinge(vec(), p, p, 0.345, 0.335, 0.045, 2.64);
    expect(mid.length()).toBeCloseTo(0.345, 6);
    expect(mid.distanceTo(end)).toBeCloseTo(0.335, 6);
  }
});
it("grounds the rear pad and keeps the front foot planted through each sweep", () => {
  const player = actor();
  for (const shot of ["Sweep", "Paddle sweep", "Reverse sweep", "Slog sweep"]) {
    const m = swing(shot, 1);
    for (const follow of [0.03, 0.115, 0.22]) {
      player.sampleAt(follow, true);
      player.pose(0, 0, 0, { ...m, follow });
      player.group.updateMatrixWorld(true);
      const [front, back] = player.rig.limbs;
      expect(front.foot.getWorldPosition(vec()).y).toBeCloseTo(soleHeight, 5);
      expect(back.knee.getWorldPosition(vec()).y).toBeCloseTo(0.103, 4);
    }
  }
});
it("keeps the leading elbow and forearm clear of the helmet through the drive", () => {
  const player = actor();
  for (const shot of [
    "Lofted drive",
    "Straight drive",
    "Cover drive",
    "On drive",
  ]) {
    const m = swing(shot, 1);
    player.group.position.z = 9.76;
    let clearance = Infinity;
    for (let i = 0; i < 65; i++) {
      const follow = i * 0.0075 - 0.04;
      player.sampleAt(follow, true);
      player.pose(0, 0, 0, {
        ...m,
        progress: 1 + (follow - 0.115) / 0.96,
        follow,
      });
      player.group.updateMatrixWorld(true);
      const lead = player.rig.limbs[0];
      const head = player.rig.head.getWorldPosition(vec());
      const arm = new T.Line3(
        lead.elbow.getWorldPosition(vec()),
        lead.wrist.getWorldPosition(vec()),
      );
      clearance = Math.min(
        clearance,
        arm.closestPointToPoint(head, true, vec()).distanceTo(head),
      );
    }
    expect(clearance, shot).toBeGreaterThan(0.175);
  }
});
it("supports bowlers, keepers, running, dives, throws and celebrations without invalid bones", () => {
  for (const id of [0, 1, 4, 11, 12])
    for (const enabled of [true, false]) {
      const a = actor(id, enabled);
      function check() {
        a.rig.pelvis.updateMatrixWorld(true);
        for (const bone of a.rig.skeleton.bones)
          if (!bone.matrixWorld.elements.every(Number.isFinite))
            throw Error(bone.name);
      }
      a.pose(0, 0.74);
      check();
      for (let i = -10; i < 11; i++) {
        const t = i / 10;
        a.pose(t, 0, 0, undefined, 0, undefined, 1 + t);
        check();
        a.pose(
          0,
          1,
          0,
          undefined,
          1 - Math.abs(t),
          undefined,
          undefined,
          t,
          t + 0.4,
        );
        check();
      }
      for (const kind of ["cup", "fist", "bat", "appeal", "applaud"] as const) {
        a.celebrate(kind, 2.1);
        check();
      }
    }
});
it("blends interrupted poses and discards the history on replay seeks", () => {
  const blend = new PoseTransition(),
    q = new T.Quaternion();
  blend.sample("idle", 1, vec(), q, false);
  const p = vec(1);
  blend.sample("ready", 1.016, p, q, false);
  expect(p.x).toBeGreaterThan(0);
  expect(p.x).toBeLessThan(0.1);
  blend.sample("action", 1.032, vec(2), q, false);
  const rewind = vec(-1);
  blend.sample("action", 0.2, rewind, q, true);
  expect(rewind.x).toBe(-1);
});
it("recreates the same solved pose on a seek after a celebration", () => {
  const a = actor();
  function seek() {
    a.sampleAt(0.115, true);
    a.pose(0, 0, 0, swing("Cover drive", 1));
    a.group.updateMatrixWorld(true);
    return a.rig.skeleton.bones.flatMap((b) => [...b.matrixWorld.elements]);
  }
  const first = seek();
  a.celebrate("bat", 0.79);
  expect(seek()).toEqual(first);
});

it("keeps the rendered bat on the collider through mirrored impacts", () => {
  const a = actor();
  for (const sign of [-1, 1])
    for (const shot of Object.keys(shots)) {
      const m = swing(shot, sign),
        c = m.contact!;
      if (!c.collision) continue;
      m.follow = c.impactAt;
      a.group.scale.x = sign;
      a.group.position.set(-0.46 * sign, 0, 9.76);
      a.sampleAt(m.follow, true);
      a.pose(0, 0, 0, m);
      a.group.updateMatrixWorld(true);
      const frame = bladeFrame(c.track!, c.ball.time);
      const rendered = vec(0, -blade.centre, 0).applyMatrix4(a.bat.matrixWorld);
      frame.centre.x *= sign;
      expect(rendered.distanceTo(frame.centre), shot).toBeLessThan(0.001);
      const point = vec()
        .fromArray(c.collision.local)
        .add(vec(0, -blade.centre, 0))
        .applyMatrix4(a.bat.matrixWorld);
      const expected = vec().fromArray(c.collision.point);
      expected.x *= sign;
      expect(point.distanceTo(expected), shot).toBeLessThan(0.001);
    }
});

it("releases at the actual bowling hand for both arms, every style and both wicket sides", () => {
  const player = actor(12);
  const centre = vec();
  for (const arm of [-1, 1] as const)
    for (const style of [...paceActions, "Spin"] as const) {
      for (let variation = 0; variation < 8; variation++)
        for (const round of [false, true]) {
          const a: Action = { arm, style, variation };
          const d = deliver(
            { ...squad(0)[7], bowlingArm: arm, spin: style === "Spin" },
            variation,
            3,
            0,
            0,
            1,
            true,
            0,
            undefined,
            0,
            4,
            round,
            style === "Spin" ? undefined : style,
          );
          const b = bowlingPose(a, 0, true);
          player.group.position.copy(bowlingRoot(a, b, d.releaseX * d.side));
          player.group.rotation.y = Math.PI;
          player.bowl(b, centre);
          player.group.updateMatrixWorld(true);
          const error = centre.distanceTo(
            vec(d.releaseX * d.side, d.h + 0.043, RELEASE_Z),
          );
          expect(
            player.rig.limbs[arm === 1 ? 0 : 1].foot.getWorldPosition(vec()).z,
          ).toBeLessThanOrEqual(-9);
          expect(error, style + variation).toBeLessThan(0.001);
          const socket = player.rig.limbs[arm > 0 ? 1 : 0].hand.localToWorld(
            vec(0, -0.084, 0.024),
          );
          expect(centre.distanceTo(socket), style).toBeLessThan(0.001);
        }
    }
});
it("plants both bowling shoes in sequence and keeps the ball at the fingers through the bound", () => {
  const a = actor(12),
    ball = vec();
  for (const arm of [-1, 1] as const)
    for (const style of ["Fast", "Spin", "Sling"] as const) {
      const action = { style, arm, variation: 0 };
      const front = style === "Spin" ? -0.123 : -0.092;
      const back = style === "Spin" ? -0.226 : -0.209;
      const indices = [arm > 0 ? 1 : 0, arm > 0 ? 0 : 1];
      const pins: T.Vector3[] = [];
      let peak = 0;
      for (let n = -380; n <= 68; n += 4) {
        const t = n / 1000;
        const b = bowlingPose(action, t, false);
        a.group.position.copy(bowlingRoot(action, b, 0.49 * arm));
        a.group.rotation.y = Math.PI;
        a.bowl(b, ball);
        a.group.updateMatrixWorld(true);
        peak = Math.max(peak, a.rig.pelvis.position.y);
        expect(a.rig.pelvis.position.y).toBeGreaterThan(0.67);
        if (t < 0) {
          const finger = a.rig.limbs[indices[0]].hand.localToWorld(
            vec(0, -0.084, 0.024),
          );
          expect(ball.distanceTo(finger)).toBeLessThan(0.001);
        }
        for (const [j, index] of indices.entries()) {
          if (j === 0 ? t < back || t > front - 0.025 : t < front || t > 0.065)
            continue;
          const shoe = a.rig.limbs[index].foot.getWorldPosition(vec());
          pins[j] ??= shoe;
          expect(shoe.distanceTo(pins[j]), style + " " + t).toBeLessThan(0.001);
          expect(shoe.y).toBeCloseTo(soleHeight, 4);
        }
      }
      expect(pins).toHaveLength(2);
      if (style === "Fast") expect(peak).toBeGreaterThan(0.948);
    }
});
