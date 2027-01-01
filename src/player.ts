import { gripOffset, type FieldPose } from "./fieldMotion";
import { ballGrip, type BowlingPose } from "./bowlingMotion";
import {
  garment,
  uniform,
  jerseyShape,
  identity,
  kitRevision,
  playerSeed,
} from "./kit";
import type { Faces } from "./faces";
import { capture } from "./capture";
import { finish } from "./surfaceMaps";
import { willow } from "./textures";
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { vec, mesh, mat, paint, ballGeo, up, pi, type Vec } from "./world";
import { clamp } from "./live";
import {
  createRig,
  battingStep,
  runningStep,
  soleHeight,
  PoseTransition,
  ease,
  type Phase,
} from "./rig";
import { dressSkeleton } from "./athleteSkin";
import { battingPose } from "./battingMotion";
import { blade } from "./blade";
import type { motion } from "./ground";

type M = typeof motion;
const white = mat("#f4f6fa"),
  ink = mat("#111c34"),
  wood = willow(),
  rubber = finish("grip", "#ec5331"),
  handle = finish("grip", "#252d43"),
  grille = finish("steel", "#747f91"),
  pads = finish("pads", "#fffbf2"),
  glove = finish("glove", "#fffdf9"),
  shoe = finish("shoe", "#f7fbff");
const teams = [finish("knit", "#c25934"), finish("knit", "#2563eb")],
  bands = [mat("#431407"), mat("#0b1a4a")];
export function setTeamMaterials(
  userMid: string,
  userDeep: string,
  aiMid: string,
  aiDeep: string,
) {
  teams[1].color.set(userMid);
  bands[1].color.set(userDeep);
  teams[0].color.set(aiMid);
  bands[0].color.set(aiDeep);
}
const shapes = {
  thigh: garment(
    [
      [0.7, 0],
      [0.8, 0.08],
      [0.86, 0.17],
      [0.83, 0.23],
      [0.96, 0.45],
      [1.02, 0.65],
      [1.05, 0.9],
      [0.95, 1],
    ],
    1,
    20,
    0.8,
  ),
  shin: garment(
    [
      [0.75, 0],
      [0.83, 0.07],
      [0.77, 0.12],
      [0.89, 0.4],
      [1, 0.66],
      [0.99, 0.78],
      [0.92, 0.91],
      [0.9, 1],
    ],
    1,
    18,
    0.8,
  ),
  sleeve: garment(
    [
      [0, 0],
      [0.88, 0.005],
      [0.9, 0.08],
      [0.99, 0.28],
      [1.05, 0.48],
      [1.18, 0.73],
      [1.18, 0.84],
      [1.07, 0.9],
      [0.8, 0.95],
      [0.52, 0.98],
      [0, 1],
    ],
    1,
    32,
    0.6,
  ),
  muscle: garment(
    [
      [0.63, 0],
      [0.66, 0.12],
      [0.85, 0.36],
      [1, 0.62],
      [0.97, 0.78],
      [0.81, 0.98],
      [0.72, 1],
    ],
    1.07,
  ),
};
for (const shape of Object.values(shapes)) shape.translate(0, -0.5, 0);
const joint = new T.SphereGeometry(1, 14, 10);
const releaseHand = new T.SphereGeometry(1, 32, 22);
const round = new RoundedBoxGeometry(1, 1, 1, 2, 0.12);
function rod(
  parent: T.Object3D,
  material: T.Material,
  width: number,
  part: keyof typeof shapes,
) {
  const o = mesh(parent, shapes[part], material);
  o.receiveShadow = true;
  if (part === "sleeve") {
    for (const [h, r] of [
      [-0.47, 0.925],
      [-0.414, 0.954],
    ]) {
      const piping = mesh(
        o,
        new T.CylinderGeometry(r, r, 0.024, 24),
        white,
        0,
        h,
        0,
      );
      piping.receiveShadow = true;
    }
  }
  if (part === "muscle" && width > 0.052)
    mesh(o, new T.CylinderGeometry(0.74, 0.69, 0.14, 16), white, 0, -0.37, 0);
  o.castShadow = true;
  return (a: Vec, b: Vec) => {
    const delta = a.clone().sub(b);
    o.position.copy(a).lerp(b, 0.5);
    o.scale.set(
      width,
      delta.length() + (part === "sleeve" ? 0.11 : 0.035),
      width,
    );
    if (part === "sleeve") o.position.addScaledVector(delta, 0.09);
    o.quaternion.setFromUnitVectors(up, delta.normalize());
  };
}
function shape(
  parent: T.Object3D,
  material: T.Material,
  xyz: number[],
  scale: number[],
  geo: T.BufferGeometry = ballGeo,
) {
  const o = mesh(parent, geo, material, ...xyz);
  o.scale.set(...(scale as [number, number, number]));
  o.castShadow = true;
  o.receiveShadow = true;
  return o;
}
export function athlete(
  parent: T.Scene,
  id: number,
  batter: boolean,
  helmet: T.Material[],
  faces: Faces,
  skinned = true,
) {
  const group = new T.Group();
  parent.add(group);
  const torso = new T.Group(),
    head = new T.Group();
  group.add(torso, head);
  const flesh = mat("#a06a45"),
    printing = uniform(batter || id === 12);
  const rig = createRig();
  const transition = new PoseTransition();
  let stationary = false;
  let time = 0,
    cut = false;
  function sampleAt(seconds: number, seek: boolean) {
    time = seconds;
    cut = seek;
  }
  if (skinned)
    dressSkeleton(group, rig, [printing.material, teams[1], flesh, white]);
  const waist = skinned ? rig.pelvis : torso;
  const shirt = shape(
    torso,
    printing.material,
    [0, 0, 0],
    [1, 1, 1],
    jerseyShape,
  );
  shirt.visible = !skinned;
  shape(waist, bands[1], [0, 0.025, 0], [0.18, 0.052, 0.122]);
  shape(waist, teams[1], [0, -0.036, 0.012], [0.186, 0.112, 0.129]);
  shape(torso, flesh, [0, 0.568, 0], [0.074, 0.117, 0.081]);
  shape(torso, bands[1], [0, 0.528, 0], [0.113, 0.026, 0.102]);
  shape(torso, white, [0, 0.541, 0], [0.109, 0.009, 0.099]);
  const face = faces.face();
  const skull = shape(
    head,
    face.material,
    [0, 0, 0],
    [1, 1, 1],
    faces.geometry,
  );
  skull.rotation.y = pi;
  const detail = new T.LOD();
  const distant = shape(
    head,
    flesh,
    [0, -0.021, 0],
    [0.094, 0.12, 0.11],
    joint,
  );
  detail.addLevel(skull, 0);
  detail.addLevel(distant, 12);
  head.add(detail);
  const hat = shape(
    head,
    helmet[1],
    [0, 0.044, 0.006],
    [0.107, 0.103, 0.125],
    new T.SphereGeometry(1, 36, 20, 0, 2 * pi, 0, pi * 0.52),
  );
  shape(head, ink, [0, 0.039, 0], [0.109, 0.009, 0.127]);
  const peak = shape(
    head,
    batter ? ink : teams[1],
    [0, 0.038, -0.111],
    [0.104, 0.009, 0.078],
  );
  peak.rotation.x = -0.05;
  const badge = paint(128, 128, (c) => {
    c.fillStyle = "#e4efef";
    c.beginPath();
    c.moveTo(10, 28);
    c.lineTo(64, 6);
    c.lineTo(118, 28);
    c.lineTo(110, 91);
    c.lineTo(64, 123);
    c.lineTo(18, 91);
    c.fill();
    c.fillStyle = "#12264a";
    c.font = "italic 900 53px Arial";
    c.fillText("CT", 25, 84);
  });
  const crest = mesh(
    head,
    new T.PlaneGeometry(0.045, 0.046),
    new T.MeshBasicMaterial({ transparent: true, map: badge }),
    0,
    0.079,
    -0.112,
  );
  crest.rotation.set(-0.41, pi, 0, "YXZ");
  crest.position.z = -0.12;
  shape(head, ink, [0, 0.016, 0.071], [0.088, 0.055, 0.044]);
  if (batter) {
    for (const y of [-0.046, -0.082, -0.115]) {
      const path = new T.CatmullRomCurve3([
        vec(-0.099, y + 0.048, 0.009),
        vec(-0.112, y, -0.097),
        vec(0, y, -0.155),
        vec(0.112, y, -0.097),
        vec(0.099, y + 0.048, 0.009),
      ]);
      mesh(head, new T.TubeGeometry(path, 24, 0.003, 6, false), grille);
    }
    for (const side of [-1, 1]) {
      shape(head, ink, [side * 0.097, -0.012, 0.003], [0.013, 0.056, 0.054]);
      shape(head, grille, [side * 0.058, -0.08, -0.147], [0.003, 0.04, 0.003]);
    }
    for (let j = 0; j < 4; j++)
      shape(
        head,
        ink,
        [(j - 1.5) * 0.03, 0.078, 0.122 - Math.abs(j - 1.5) * 0.006],
        [0.008, 0.004, 0.006],
      );
  }
  let lastName = "";
  const bat = new T.Group();
  group.add(bat);
  bat.visible = batter;
  if (batter) {
    shape(
      bat,
      handle,
      [0, 0.073, 0],
      [0.032, 0.39, 0.032],
      new T.CylinderGeometry(0.49, 0.52, 1, 16),
    );
    shape(
      bat,
      wood,
      [0, -blade.centre, 0],
      [blade.width, blade.length, blade.thickness],
      round,
    );
    shape(
      bat,
      rubber,
      [0, -0.735, 0],
      [blade.width, 0.023, blade.thickness + 0.001],
      round,
    );
    const decal = paint(96, 256, (c) => {
      c.fillStyle = "#132653";
      c.fillRect(0, 0, 96, 256);
      c.fillStyle = "#befb42";
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(90, 105);
      c.lineTo(8, 90);
      c.lineTo(96, 171);
      c.lineTo(0, 121);
      c.fill();
      c.fillStyle = "white";
      c.font = "italic 900 56px Arial";
      c.fillText("CT", 8, 235);
    });
    mesh(
      bat,
      new T.PlaneGeometry(0.102, 0.295),
      new T.MeshBasicMaterial({ map: decal }),
      0,
      -0.32,
      blade.thickness / 2 + 0.001,
    );
  }
  const gloves = batter || id === 11;
  const handGeometry = id === 12 ? releaseHand : joint;
  const limbs = rig.limbs.map((bones) => {
    const side = bones.side;
    const start = group.children.length;
    const thigh = rod(group, teams[1], 0.101, "thigh"),
      calf = rod(group, teams[1], 0.082, "shin"),
      upper = rod(group, teams[1], 0.074, "sleeve"),
      arm = rod(group, flesh, 0.056, "muscle");
    const elbow = shape(group, flesh, [0, 0, 0], [0.064, 0.065, 0.064], joint);
    const knee = shape(
      group,
      teams[1],
      [0, 0, 0],
      [0.084, 0.096, 0.085],
      joint,
    );
    const shoulder = shape(
      group,
      teams[1],
      [0, 0, 0],
      [0.064, 0.064, 0.069],
      joint,
    );
    if (skinned)
      for (const item of group.children.slice(start)) item.visible = false;
    const palm = shape(
      group,
      gloves ? glove : flesh,
      [0, 0, 0],
      id === 11
        ? [0.143, 0.145, 0.119]
        : gloves
          ? [0.124, 0.095, 0.125]
          : [0.06, 0.074, 0.06],
      gloves ? round : handGeometry,
    );
    const foot = shape(group, shoe, [0, 0, 0], [0.13, 0.099, 0.282], round);
    const thumb = shape(
      palm,
      gloves ? glove : flesh,
      [-side * 0.55, -0.04, -0.31],
      [0.25, 0.49, 0.23],
      handGeometry,
    );
    thumb.rotation.x = 0.63;
    for (let f = 0; f < 4; f++) {
      const finger = shape(
        palm,
        gloves ? glove : flesh,
        [(f - 1.5) * (gloves ? 0.22 : 0.36), gloves ? -0.36 : -0.81, -0.24],
        [
          gloves ? 0.118 : 0.183,
          gloves ? 0.24 : 0.7 - Math.abs(f - 1.4) * 0.093,
          0.24,
        ],
        handGeometry,
      );
      finger.rotation.x = 0.32;
    }
    shape(foot, bands[1], [0, -0.36, 0], [1.02, 0.22, 1.01], round);
    shape(foot, shoe, [0, 0.3, 0.17], [0.89, 0.58, 0.56], round);
    for (let j = 0; j < 3; j++)
      shape(
        foot,
        bands[1],
        [0, 0.51, -0.23 + 0.093 * j],
        [0.57, 0.032, 0.032],
        round,
      );
    if (skinned) {
      // Finger origins live on the palm in metres. Leave glove graphics
      // attached to the palm while the digits close around the handle.
      [...palm.children].forEach((digit, i) => {
        const finger = bones.fingers[i];
        finger.position.copy(digit.position).multiply(palm.scale);
        digit.position.setScalar(0);
        digit.scale.multiply(palm.scale);
        finger.add(digit);
      });
      shape(
        bones.toe,
        bands[1],
        [0, -0.018, -0.047],
        [0.098, 0.013, 0.038],
        round,
      );
    }
    const pad = new T.Group();
    group.add(pad);
    if (batter) {
      shape(pad, pads, [0, 0.06, -0.066], [0.17, 0.52, 0.116], round);
      for (let i = -2; i <= 2; i++)
        shape(
          pad,
          pads,
          [i * 0.034, 0.02, -0.126],
          [0.029, 0.39, 0.025],
          round,
        );
      for (const y of [-0.12, 0.095, 0.22])
        shape(pad, pads, [0, y, 0], [0.182, 0.048, 0.212], round);
      shape(pad, ink, [0, 0.249, -0.127], [0.065, 0.034, 0.012], round);
      for (let i = 0; i < 3; i++)
        shape(palm, ink, [0, i * 0.22 - 0.18, 0.51], [0.7, 0.093, 0.06], round);
    }
    return {
      side,
      bones,
      calf,
      thigh,
      upper,
      arm,
      foot,
      palm,
      pad,
      elbow,
      knee,
      shoulder,
    };
  });
  const parts: T.Mesh[] = [];
  group.traverse((o) => {
    if (o instanceof T.Mesh) parts.push(o);
  });
  // Keep the silhouette, bat, pads and skin in the broadcast view. The
  // stitching, laces and finger geometry only resolve at closer distances.
  const details: T.Object3D[] = [crest];
  for (const l of limbs) {
    details.push(
      ...l.bones.fingers,
      ...l.foot.children.slice(2),
      ...l.palm.children,
      ...l.pad.children.slice(1),
    );
  }
  for (const part of parts) {
    if (
      part.geometry instanceof T.TubeGeometry ||
      (part.parent === head && part.scale.x < 0.015)
    )
      details.push(part);
    // Skip tiny casters even in replays. A glove or boot provides its own shadow.
    if (
      (part.parent instanceof T.Bone && part.parent !== rig.pelvis) ||
      (part.parent === head &&
        part !== hat &&
        part !== distant &&
        part !== skull) ||
      details.includes(part)
    )
      part.castShadow = false;
  }
  let detailed = true;
  function detailAt(distance: number) {
    const near = distance < (detailed ? 10 : 9);
    if (near === detailed) return;
    detailed = near;
    for (const item of details) item.visible = near;
  }
  let kit = 1;
  function dress(blue: boolean, label: string, mirror = false) {
    const team = Number(blue);
    if (team !== kit) {
      for (const obj of parts) {
        if (obj.material === teams[kit]) obj.material = teams[team];
        else if (obj.material === bands[kit]) obj.material = bands[team];
      }
      kit = team;
    }
    hat.material = batter ? helmet[team] : teams[team];
    if (lastName !== label + kit + mirror + ":" + kitRevision()) {
      lastName = label + kit + mirror + ":" + kitRevision();
      const n = identity(blue, label);
      const seed = playerSeed(blue, n);
      torso.scale.set(
        1 + 0.062 * Math.sin(3.3 * seed),
        1 + 0.033 * Math.cos(seed),
        1 + 0.055 * Math.cos(2.4 * seed),
      );
      printing.print(blue, label, n, mirror);
      face.set(seed);
      skull.scale.set(
        0.96 + (n % 5) * 0.016,
        1 + 0.018 * Math.sin(n),
        0.98 + (n % 3) * 0.018,
      );
      flesh.color.set(
        (seed % 40 < 20
          ? ["#a76341", "#8f4b30", "#ba7957", "#834731"]
          : ["#d1997a", "#b87657", "#9e654a", "#e3ad8c"])[
          (seed + (seed % 40 < 20 ? 0 : 13)) % 4
        ],
      );
    }
  }
  function pose(
    run = 0,
    bend = 0,
    throwing = 0,
    m?: M,
    dive = 0,
    delivery?: BowlingPose,
    runTime?: number,
    releaseDelta?: number,
    receiveDelta?: number,
    high = false,
    motionProgress = 0,
    salute?: {
      time: number;
      kind: "bat" | "fist" | "appeal" | "applaud" | "cup";
    },
    travel?: number,
    launch?: { motion: M; z: number; weight: number },
    field?: FieldPose,
  ) {
    // Reuse the off-ball ready pose while the delivery plays. Kit changes
    // and proxy transforms are updated separately from the bone palette.
    const waiting =
      id >= 2 &&
      id <= 10 &&
      !salute &&
      bend === 0.14 &&
      runTime === undefined &&
      receiveDelta === undefined &&
      releaseDelta === undefined &&
      !dive &&
      !throwing;
    if (stationary && waiting) return;
    stationary = waiting;
    const beat = salute?.time ?? 0;
    const raise = clamp(beat * 2.7);
    const reachUp = raise * raise * (3 - 2 * raise);
    const pump = Math.sin(Math.max(0, beat - 0.27) * 8);
    const atBat = !!m;
    const stroke = m && battingPose(m, group.position.z, time);
    const lift = stroke?.load ?? 0;
    const through = stroke?.through ?? 0,
      end = stroke?.end ?? 0;
    const crouch = stroke ? 0.09 + stroke.sink : bend * 0.38;
    // Time-warp the recorded actions to contact, release and intercept.
    const stride =
      runTime === undefined ? null : capture("run", (runTime * 1.54) % 1);
    const fieldThrow =
      releaseDelta !== undefined && Math.abs(releaseDelta) < 0.44;
    const fieldReceive =
      receiveDelta !== undefined && Math.abs(receiveDelta) < 0.42;
    const phase = lift * 0.44 + through * 0.2 + end * 0.36;
    const keeping =
      !field &&
      id === 11 &&
      !fieldThrow &&
      !fieldReceive &&
      stride === null &&
      bend > 0.25;
    const action = keeping
      ? capture("keeping", clamp((motionProgress + 0.24) * 0.83))
      : atBat
        ? capture("drive", phase * 0.86)
        : fieldThrow
          ? capture("pitch", 0.47 + releaseDelta! * 1.04)
          : fieldReceive
            ? capture(high ? "catch" : "pickup", 0.5 + receiveDelta! * 1.16)
            : stride;
    const weight = keeping
      ? 0.85
      : atBat
        ? 0.34 + 0.14 * lift
        : fieldThrow
          ? clamp((0.44 - Math.abs(releaseDelta!)) * 6)
          : fieldReceive
            ? clamp((0.42 - Math.abs(receiveDelta!)) * 7)
            : stride
              ? 0.94
              : 0;
    const blend = ease(weight) * (1 - dive);
    const hip =
      0.916 -
      crouch +
      Math.abs(run) * 0.04 +
      (action
        ? ((action.height - 0.9) * (fieldReceive && !fieldThrow ? 0.3 : 0.64) -
            Math.abs(run) * 0.04) *
          blend
        : 0);

    const shift = stroke
      ? 0.059 * lift + 0.061 * stroke.turn + stroke.weightX
      : 0;
    torso.position.set(shift, hip, stroke?.weightZ ?? 0);
    torso.rotation.set(
      -(atBat ? 0.18 : 0.08) - bend * 0.85 - crouch * 0.5,
      atBat ? -0.42 : 0,
      atBat ? -0.16 - lift * 0.1 : run * 0.07,
      "YXZ",
    );
    if (salute) {
      torso.rotation.x += 0.16 * reachUp;
      torso.rotation.y += 0.21 * Math.sin(beat * 3.7) * reachUp;
      torso.rotation.z -= 0.08 * reachUp * pump;
    }
    if (action) {
      torso.rotation.y +=
        Math.atan2(
          Math.sin(action.yaw - torso.rotation.y),
          Math.cos(action.yaw - torso.rotation.y),
        ) *
        blend *
        0.75;
      torso.rotation.z += (action.roll - torso.rotation.z) * blend * 0.6;
      torso.rotation.x += (action.lean - torso.rotation.x) * blend * 0.56;
    }
    if (stroke) {
      torso.rotation.y += stroke.turn;
      torso.rotation.x += stroke.lean;
      torso.rotation.z += stroke.recoil - stroke.plant * 0.38;
    }
    if (delivery) {
      torso.position.set(0, delivery.hip, 0);
      torso.rotation.set(delivery.lean, delivery.yaw, delivery.roll, "YXZ");
    }
    if (field) {
      torso.position.set(0, field.hip, 0);
      torso.rotation.set(field.lean, field.twist, field.roll, "YXZ");
    }
    const phaseName: Phase = salute
      ? "recovery"
      : stroke
        ? m!.t < 0
          ? "idle"
          : lift === 0
            ? "ready"
            : end > 0.94
              ? "recovery"
              : end > 0
                ? "follow"
                : through > 0
                  ? "action"
                  : "anticipation"
        : delivery
          ? "action"
          : fieldThrow || fieldReceive || dive > 0 || stride
            ? "action"
            : bend
              ? "ready"
              : "idle";
    transition.sample(
      phaseName,
      time,
      torso.position,
      torso.quaternion,
      cut || waiting || !!delivery || !!field,
    );
    const feet = limbs.map(({ side: s, bones }, i) => {
      const shoe = new T.Quaternion().setFromAxisAngle(
        up,
        stroke ? -0.52 : -s * 0.08,
      );
      let roll = 0;
      if (field) {
        bones.anchor.copy(field.feet[i]);
        roll = field.toe[i];
      } else if (delivery) {
        const target = delivery.feet[i];
        bones.anchor.copy(target.anchor);
        shoe.setFromAxisAngle(up, target.yaw);
        roll = target.roll;
      } else if (stroke) {
        const charge =
          m!.charge && m!.t >= 0 ? Math.max(0, 9.34 - group.position.z) : 0;
        bones.anchor.copy(
          battingStep(
            s,
            stroke.foot,
            stroke.plant,
            stroke.knee,
            m!.y / -6,
            charge,
            stroke.strideX,
          ),
        );
      } else if (travel !== undefined || stride) {
        const foot = runningStep(travel ?? runTime! * 4.9, s);
        bones.anchor.set(0.114 * s, soleHeight + foot.y, foot.z);
        roll = foot.roll;
      } else {
        bones.anchor.set(s * 0.145, soleHeight, 0);
      }
      return { shoe, roll };
    });
    // Rebuild all axes on a seek, including residual roll from the neck solve.
    head.rotation.set(
      delivery ? -0.052 : (stroke?.headPitch ?? torso.rotation.x * 0.32),
      delivery
        ? delivery.yaw * 0.12
        : stroke
          ? -0.18 + stroke.gaze
          : torso.rotation.y * 0.29,
      0,
    );
    if (salute) {
      head.rotation.y += 0.33 * Math.sin(beat * 3.3);
      head.rotation.x += reachUp * (0.14 + 0.07 * pump);
    }
    if (field) head.rotation.set(field.look, field.gaze, 0, "YXZ");
    const spine = rig.body(
      torso.position,
      torso.quaternion,
      head.quaternion,
      field?.grip ?? stroke?.grip,
      field?.hipLead ?? delivery?.hipLead ?? stroke?.hipLead,
      stroke?.knee,
    );
    head.position.copy(spine.gaze);
    head.quaternion.copy(spine.look);
    // Keep the collar centred on the last spine joint.
    const trunk = torso.position.clone();
    torso.position
      .copy(spine.crown)
      .sub(
        vec(0, 0.54, 0).multiply(torso.scale).applyQuaternion(torso.quaternion),
      );
    const grip = vec(0.38, 0.79, -0.32);
    if (salute && batter) {
      grip.set(0.34 + reachUp * 0.18, hip + 0.78 * reachUp, -0.22);
      bat.position.copy(grip);
      bat.rotation.set(0.03, -0.32, 0.38 + reachUp * (2.4 + 0.13 * pump));
    } else if (stroke) {
      grip.copy(stroke.grip);
      bat.position.copy(grip);
      bat.quaternion.copy(stroke.orientation);
    } else if (batter) {
      bat.position.set(0.34, hip, 0.05);
      bat.rotation.set(-0.88, 0, 0.4);
      if (field?.grip && field.bat) {
        bat.position.copy(field.grip);
        bat.quaternion.copy(field.bat);
      }
      if (launch) {
        const finish = battingPose(launch.motion, launch.z);
        const orientation = finish.orientation;
        bat.position.lerp(finish.grip, launch.weight);
        bat.quaternion.slerp(orientation, launch.weight);
      }
    }
    if (batter) {
      // A grounded rear knee already fixes the pelvis during sweeps.
      const shift = rig.grip(
        bat,
        !!stroke,
        stroke && stroke.lock * (1 - stroke.knee),
      );
      head.position.add(shift);
      torso.position.add(shift);
      trunk.add(shift);
    }
    for (const [i, l] of limbs.entries()) {
      const { side: s, bones } = l;
      const { shoe, roll } = feet[i];
      const pole = vec(0.15 * s, 0, -1).applyQuaternion(shoe);
      if (action && !stroke)
        pole.addScaledVector(action.joint(3, s), blend * 0.55);
      if (stroke && s > 0) pole.y -= stroke.knee * 0.85;
      const {
        mid: k,
        end: ankle,
        lower,
      } = rig.solveLeg(bones, pole, shoe, roll, stroke?.knee);
      l.thigh(bones.hip, k);
      l.calf(k, ankle);
      l.knee.position.copy(k);
      l.pad.position.copy(k).lerp(ankle, 0.5);
      l.pad.quaternion.copy(lower);
      l.foot.quaternion.copy(shoe);
      l.foot.rotateX(roll);
      l.foot.position
        .copy(ankle)
        .add(vec(0, -0.019, -0.055).applyQuaternion(l.foot.quaternion));
      const shoulder = bones.socket;
      l.shoulder.position.copy(shoulder);
      const hand = stroke
        ? bones.target
        : vec(
            s * 0.31,
            hip -
              0.07 +
              0.17 * Math.abs(run) -
              bend * 0.52 +
              (s === 1 ? throwing * 1.13 : 0),
            s === 1 && throwing > 0
              ? -0.28
              : -0.16 - run * s * 0.37 - 0.36 * bend,
          );
      if (action && !atBat) {
        const wrist = action.joint(2, s).add(vec(0, hip, 0));
        hand.lerp(wrist, blend);
      }
      if (salute) {
        if (salute.kind === "cup") {
          const u = clamp((beat - 1.25) / 0.8);
          const lift = u * u * (3 - 2 * u);
          hand.set(
            s * 0.243,
            1.18 + lift * (0.88 + 0.025 * pump),
            -0.48 + 0.245 * lift,
          );
        } else if (salute.kind === "bat" && s === 1) hand.copy(grip);
        else if (salute.kind === "applaud") {
          hand.lerp(
            vec(s * (0.079 + 0.2 * Math.abs(Math.cos(beat * 9))), 1.4, -0.47),
            reachUp,
          );
        } else {
          const high =
            salute.kind === "appeal" || (salute.kind === "fist" && s === 1);
          hand.lerp(
            high
              ? vec(s * (0.48 + 0.09 * pump), 1.82 + 0.115 * pump, -0.17)
              : vec(s * 0.29, 1.22 + 0.13 * pump, -0.39),
            reachUp,
          );
        }
      }
      if (dive > 0)
        hand.lerp(shoulder.clone().add(vec(-s * 0.12, 0.66, -0.31)), dive);
      // Sweep the straight bowling arm over the shoulder and through release.
      const delivering = delivery && s === delivery.arm;
      if (delivery)
        hand.copy(shoulder).add(delivering ? delivery.bowling : delivery.guide);
      if (field) hand.copy(field.hands[i]);
      const gripping = batter && (!!stroke || s === 1);
      if (launch && s < 0)
        hand.lerp(
          vec(0, 0.12, 0).applyQuaternion(bat.quaternion).add(bat.position),
          launch.weight,
        );
      // Captured poles steer the flexion plane, with a stable outward bias
      // even when the wrist passes directly in front of the shoulder.
      const hint = vec(s * 0.8, -0.58, atBat && s < 0 ? -0.48 : 0.56);
      if (stroke) {
        hint.y += s < 0 ? 0.91 * stroke.elbow : -0.26 * stroke.elbow;
        hint.z += s < 0 ? -0.74 * stroke.elbow : 0.27 * stroke.twist;
      }
      if (action)
        hint.addScaledVector(
          action.joint(1, s).add(trunk).sub(shoulder),
          blend * 1.1,
        );
      if (field && s > 0) hint.y += field.elbow;
      const armPose = rig.solveArm(
        bones,
        gripping ? bones.target : hand,
        hint,
        delivering ? delivery.wrist : gripping ? bat.quaternion : undefined,
        delivering
          ? delivery.curl
          : gripping
            ? 1
            : (field?.curl[i] ?? throwing * 0.55),
        delivering
          ? delivery.twist
          : stroke
            ? stroke.wrist * (s < 0 ? 0.64 : 1.04)
            : (field?.wrist[i] ?? 0),
      );
      l.palm.position.copy(armPose.end);
      l.palm.quaternion.copy(
        delivering ? delivery.wrist : gripping ? bat.quaternion : armPose.lower,
      );
      if (delivering) {
        // Index and middle finger peel away at different rates. The thumb
        // opposes them on a flipper, the middle finger flicks on a carrom ball.
        for (let j = 0; j < bones.fingers.length; j++) {
          const finger = bones.fingers[j];
          const bias = j === 1 ? 1 : j === 2 ? -1 : j === 0 ? -0.45 : 0;
          finger.rotation.x += delivery.digit * bias * 0.65;
          if (!skinned) l.palm.children[j].rotation.x = finger.rotation.x;
        }
      }
      l.elbow.position.copy(armPose.mid);
      l.upper(shoulder, armPose.mid);
      l.arm(armPose.mid, armPose.end);
    }
  }
  function fieldAction(
    a: FieldPose,
    launch?: { motion: M; z: number; weight: number },
  ) {
    group.position.copy(a.root);
    group.rotation.set(a.pitch, a.yaw, 0, "YXZ");
    pose(
      0,
      0,
      0,
      undefined,
      0,
      undefined,
      undefined,
      undefined,
      undefined,
      false,
      0,
      undefined,
      undefined,
      launch,
      a,
    );
  }
  // Position the ball between the solved palms or in the throwing hand.
  function inHands(out: Vec, one = 0) {
    return out
      .copy(limbs[0].palm.position)
      .lerp(limbs[1].palm.position, 0.5 + 0.5 * one)
      .add(gripOffset)
      .multiply(group.scale)
      .applyQuaternion(group.quaternion)
      .add(group.position);
  }
  // Distant bodies share four draw calls. Their transforms still come from the full rig.
  const proxy = parts.flatMap((part) => {
    const g = part.geometry;
    const kind =
      g === jerseyShape
        ? 0
        : Object.values(shapes).includes(g as T.LatheGeometry)
          ? 1
          : part === hat ||
              part === distant ||
              part === limbs[0].knee ||
              part === limbs[1].knee ||
              part === limbs[0].elbow ||
              part === limbs[1].elbow
            ? 2
            : g === round &&
                part.parent !== limbs[0].palm &&
                part.parent !== limbs[1].palm &&
                part.scale.x < 0.25
              ? 3
              : -1;
    return kind < 0 ? [] : [{ part, kind }];
  });
  function celebrate(
    kind: "bat" | "fist" | "appeal" | "applaud" | "cup",
    time: number,
  ) {
    // Rebuild the articulated limbs each frame, keeping the feet planted.
    pose(
      0,
      0.17 * Math.max(0, 1 - time * 3),
      0,
      undefined,
      0,
      undefined,
      undefined,
      undefined,
      undefined,
      false,
      0,
      { kind, time },
    );
  }
  function bowl(b: BowlingPose, centre: T.Vector3) {
    pose(0, 0, 0, undefined, 0, b);
    const hand = limbs[b.arm > 0 ? 1 : 0].palm;
    // The palm mesh has a nonuniform display scale. Use its rigid frame
    // so the grip offset is measured in metres, even for distant players.
    centre
      .copy(ballGrip)
      .applyQuaternion(hand.quaternion)
      .add(hand.position)
      .applyQuaternion(group.quaternion)
      .add(group.position);
  }
  return {
    group,
    limbs,
    bowl,
    fieldAction,
    inHands,
    pose,
    dress,
    head,
    rig,
    bat,
    sampleAt,
    detailAt,
    hand: limbs[1].palm,
    proxy,
    celebrate,
  };
}

export function distantPlayers(
  scene: T.Scene,
  players: ReturnType<typeof athlete>[],
) {
  const shirt = garment(
    [
      [0.16, 0],
      [0.175, 0.21],
      [0.227, 0.44],
      [0.087, 0.54],
    ],
    0.72,
    10,
  );
  const pools = [
    shirt,
    new T.CylinderGeometry(1, 0.83, 1, 7),
    new T.SphereGeometry(1, 8, 5),
    new T.BoxGeometry(),
  ].map((g) => {
    const inst = new T.InstancedMesh(g, new T.MeshLambertMaterial(), 260);
    inst.count = 0;
    inst.castShadow = true;
    inst.receiveShadow = true;
    inst.frustumCulled = false;
    inst.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(inst);
    return inst;
  });
  const mx = new T.Matrix4(),
    flip = new T.Matrix4().makeScale(-1, 1, 1);
  return (camera: T.Camera, blue: boolean, wide = false) => {
    for (const p of pools) p.count = 0;
    players.forEach(({ group, proxy, detailAt }, i) => {
      if (!group.visible) return;
      const distance = group.position.distanceTo(camera.position);
      detailAt(distance);
      if (distance < (wide ? 10 : i < 2 ? 38 : i === 12 ? 21 : 12)) return;
      // Only the transforms referenced by proxy instances are needed here.
      // The renderer will update the full scene once for the main view.
      group.updateWorldMatrix(false, false);
      group.visible = false;
      for (const { part, kind } of proxy) {
        const pool = pools[kind];
        if (part.parent !== group) part.parent!.updateWorldMatrix(true, false);
        part.updateWorldMatrix(false, false);
        mx.copy(part.matrixWorld);
        if (group.scale.x < 0) mx.multiply(flip);
        pool.setMatrixAt(pool.count, mx);
        pool.setColorAt(
          pool.count++,
          kind === 0
            ? teams[Number(i < 2 ? blue : !blue)].color
            : (part.material as T.MeshStandardMaterial).color,
        );
      }
    });
    for (const p of pools) {
      p.instanceMatrix.needsUpdate = true;
      if (p.instanceColor) p.instanceColor.needsUpdate = true;
    }
  };
}
