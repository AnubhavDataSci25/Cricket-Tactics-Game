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
import { willow } from "./textures";
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { vec, mesh, mat, paint, ballGeo, up, pi, type Vec } from "./world";
import { clamp } from "./live";
import { shots } from "./contact";
import { deliveryZ } from "./crease";
import type { motion } from "./ground";

type M = typeof motion;
const white = mat("#f4f6fa"),
  ink = mat("#111c34"),
  wood = willow(),
  rubber = mat("#ec5331");
const teams = [mat("#c25934"), mat("#2563eb")],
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
) {
  const group = new T.Group();
  parent.add(group);
  const torso = new T.Group(),
    head = new T.Group();
  group.add(torso, head);
  const flesh = mat("#a06a45"),
    printing = uniform(batter || id === 12);
  shape(torso, printing.material, [0, 0, 0], [1, 1, 1], jerseyShape);
  shape(torso, bands[1], [0, 0.025, 0], [0.18, 0.052, 0.122]);
  shape(torso, teams[1], [0, -0.036, 0.012], [0.186, 0.112, 0.129]);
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
      mesh(head, new T.TubeGeometry(path, 24, 0.003, 6, false), ink);
    }
    for (const side of [-1, 1]) {
      shape(head, ink, [side * 0.097, -0.012, 0.003], [0.013, 0.056, 0.054]);
      shape(head, ink, [side * 0.058, -0.08, -0.147], [0.003, 0.04, 0.003]);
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
    shape(bat, ink, [0, 0.073, 0], [0.032, 0.39, 0.032], round);
    shape(bat, wood, [0, -0.435, 0], [0.125, 0.64, 0.064], round);
    shape(bat, rubber, [0, -0.735, 0], [0.124, 0.023, 0.065], round);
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
      new T.PlaneGeometry(0.116, 0.295),
      new T.MeshBasicMaterial({ map: decal }),
      0,
      -0.32,
      0.034,
    );
  }
  const limbs = [-1, 1].map((side) => {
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
    const palm = shape(
      group,
      batter ? white : flesh,
      [0, 0, 0],
      batter ? [0.124, 0.095, 0.125] : [0.06, 0.074, 0.06],
      batter ? round : joint,
    );
    const foot = shape(group, white, [0, 0, 0], [0.13, 0.099, 0.282], round);
    const thumb = shape(
      palm,
      batter ? white : flesh,
      [-side * 0.55, -0.04, -0.31],
      [0.25, 0.49, 0.23],
      joint,
    );
    thumb.rotation.x = 0.63;
    for (let f = 0; f < 4; f++) {
      const finger = shape(
        palm,
        batter ? white : flesh,
        [(f - 1.5) * (batter ? 0.22 : 0.36), batter ? -0.36 : -0.81, -0.24],
        [
          batter ? 0.118 : 0.183,
          batter ? 0.24 : 0.7 - Math.abs(f - 1.4) * 0.093,
          0.24,
        ],
        joint,
      );
      finger.rotation.x = 0.32;
    }
    shape(foot, bands[1], [0, -0.36, 0], [1.02, 0.22, 1.01], round);
    shape(foot, white, [0, 0.3, 0.17], [0.89, 0.58, 0.56], round);
    for (let j = 0; j < 3; j++)
      shape(
        foot,
        bands[1],
        [0, 0.51, -0.23 + 0.093 * j],
        [0.57, 0.032, 0.032],
        round,
      );
    const pad = new T.Group();
    group.add(pad);
    if (batter) {
      shape(pad, white, [0, 0.06, -0.066], [0.17, 0.52, 0.116], round);
      for (let i = -2; i <= 2; i++)
        shape(
          pad,
          white,
          [i * 0.034, 0.02, -0.126],
          [0.029, 0.39, 0.025],
          round,
        );
      for (const y of [-0.12, 0.095, 0.22])
        shape(pad, white, [0, y, 0], [0.182, 0.048, 0.212], round);
      shape(pad, ink, [0, 0.249, -0.127], [0.065, 0.034, 0.012], round);
      for (let i = 0; i < 3; i++)
        shape(palm, ink, [0, i * 0.22 - 0.18, 0.51], [0.7, 0.093, 0.06], round);
    }
    return {
      side,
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
    windup?: number,
    runTime?: number,
    releaseDelta?: number,
    receiveDelta?: number,
    high = false,
    motionProgress = 0,
    salute?: {
      time: number;
      kind: "bat" | "fist" | "appeal" | "applaud" | "cup";
    },
  ) {
    const beat = salute?.time ?? 0;
    const raise = clamp(beat * 2.7);
    const reachUp = raise * raise * (3 - 2 * raise);
    const pump = Math.sin(Math.max(0, beat - 0.27) * 8);
    const atBat = !!m;
    const playing = m && m.t >= 0;
    const lift = playing ? clamp((m.progress - 0.1) / 0.55) : 0;
    const dt = playing && m.swingAt !== -1 ? m.follow - m.swingAt : -1;
    const through = clamp(dt / 0.115),
      end = clamp((dt - 0.115) / 0.24);
    const sweep = m?.shot.toLowerCase().includes("sweep"),
      block = m?.shot.includes("defence") || m?.shot.includes("block");
    const step = atBat ? (m!.y / -6) * (0.28 + 0.72 * lift) : 0;
    const crouch = atBat ? 0.09 + lift * (sweep ? 0.27 : 0.08) : bend * 0.38;
    // Time-warp the recorded actions to contact, release and intercept.
    const stride =
      runTime === undefined ? null : capture("run", (runTime * 1.54) % 1);
    const pitch = windup !== undefined && windup > -1.09 && windup < 1;
    const fieldThrow =
      releaseDelta !== undefined && Math.abs(releaseDelta) < 0.44;
    const fieldReceive =
      receiveDelta !== undefined && Math.abs(receiveDelta) < 0.42;
    const phase =
      dt < 0
        ? lift * 0.44
        : dt < 0.115
          ? 0.44 + 0.2 * through
          : 0.64 + end * 0.36;
    const keeping =
      id === 11 &&
      !fieldThrow &&
      !fieldReceive &&
      stride === null &&
      bend > 0.25;
    const action = keeping
      ? capture("keeping", clamp((motionProgress + 0.24) * 0.83))
      : atBat
        ? capture("drive", phase * 0.86)
        : pitch
          ? capture("bowling", 0.81 + windup! * (windup! < 0 ? 0.81 : 0.19))
          : fieldThrow
            ? capture("pitch", 0.47 + releaseDelta! * 1.04)
            : fieldReceive
              ? capture(high ? "catch" : "pickup", 0.5 + receiveDelta! * 1.16)
              : stride;
    const weight = keeping
      ? 0.85
      : atBat
        ? 0.43 + 0.2 * lift
        : pitch
          ? clamp((1 - Math.abs(windup!)) * 4)
          : fieldThrow
            ? clamp((0.44 - Math.abs(releaseDelta!)) * 6)
            : fieldReceive
              ? clamp((0.42 - Math.abs(receiveDelta!)) * 7)
              : stride
                ? 0.94
                : 0;
    const blend = weight * (1 - dive);
    const hip =
      0.916 -
      crouch +
      Math.abs(run) * 0.04 +
      (action
        ? ((action.height - 0.9) * (fieldReceive && !fieldThrow ? 0.3 : 0.64) -
            Math.abs(run) * 0.04) *
          blend
        : 0);

    torso.position.set(0, hip, 0);
    torso.rotation.set(
      -(atBat ? 0.18 : 0.08) - bend * 0.85 - crouch * 0.5,
      atBat ? -0.42 + through * 0.48 + end * 0.34 : 0,
      atBat ? -0.16 - lift * 0.1 : run * 0.07,
    );
    if (salute) {
      torso.rotation.x += 0.16 * reachUp;
      torso.rotation.y += 0.21 * Math.sin(beat * 3.7) * reachUp;
      torso.rotation.z -= 0.08 * reachUp * pump;
    }
    if (action) {
      torso.rotation.order = "YXZ";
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
    head.position.set(
      atBat ? 0.11 : 0,
      hip + 0.678 - bend * 0.28,
      -0.108 - 0.43 * bend - crouch * 0.23,
    );
    const neck = vec(0, 0.545, 0)
      .applyQuaternion(torso.quaternion)
      .add(torso.position);
    head.position.lerp(neck.add(vec(0, 0.13, -0.026)), 0.87);
    head.rotation.y = atBat ? -0.18 : torso.rotation.y * 0.29;
    head.rotation.x = atBat ? -0.036 - lift * 0.11 : torso.rotation.x * 0.32;
    if (salute) {
      head.rotation.y += 0.33 * Math.sin(beat * 3.3);
      head.rotation.x += reachUp * (0.14 + 0.07 * pump);
    }
    const grip = vec(0.38, 0.79, -0.32);
    if (salute && batter) {
      grip.set(0.34 + reachUp * 0.18, hip + 0.78 * reachUp, -0.22);
      bat.position.copy(grip);
      bat.rotation.set(0.03, -0.32, 0.38 + reachUp * (2.4 + 0.13 * pump));
    } else if (atBat) {
      const p = m!,
        v = (shots[p.shot] ?? shots["Straight drive"])[4];
      const strike = p.contact;
      const rise = lift * (1 - through);
      const finish = block ? 0.16 * end : end;
      const angle =
        0.42 +
        rise * 1.94 +
        through * (v - 0.42) +
        finish * (p.shot === "Reverse sweep" ? -2.2 : 2.46);
      const direction = vec(
        Math.sin(angle),
        -Math.cos(angle),
        0.08 + rise * 0.35 - through * 0.28,
      ).normalize();
      grip.add(vec(0.09 * rise, 0.48 * rise, 0.16 * rise));
      if (strike && !strike.miss) {
        const centre = vec(
          0.46 - (p.x * p.sign) / 29 + strike.faceX,
          strike.faceH + 0.043,
          deliveryZ(strike.ball.z) - group.position.z + 0.062,
        );
        const goal = centre.addScaledVector(direction, -0.55);
        grip.lerp(goal, through * (1 - end));
      }
      grip.add(vec(-0.35 * finish, 0.55 * finish, -0.38 * finish));
      bat.position.copy(grip);
      bat.quaternion.setFromUnitVectors(vec(0, -1, 0), direction);
    } else if (batter) {
      bat.position.set(0.34, hip, 0.05);
      bat.rotation.set(-0.88, 0, 0.4);
    }
    for (const l of limbs) {
      const { side: s } = l;
      const a = vec(s * 0.084, hip - 0.005, 0);
      const ankle = vec(
        s * (atBat ? 0.176 : 0.125),
        0.09 + Math.max(0, s * run) * 0.28,
        atBat
          ? s * 0.136 + (s < 0 ? -0.32 * step : -0.18 * step)
          : s * run * 0.395,
      );
      if (action) {
        const foot = action.joint(4, s);
        const height = Math.max(0.077, foot.y + action.height + 0.01);
        if (atBat) {
          ankle.x += foot.x * 0.21 * blend;
          ankle.y += Math.max(0, height - 0.1) * blend * 0.5;
          ankle.z += foot.z * blend * 0.32;
        } else {
          ankle.lerp(
            vec(foot.x, height, foot.z),
            blend * (pitch || fieldThrow ? 0.72 : 0.92),
          );
        }
      }
      const k = a
        .clone()
        .lerp(ankle, 0.52)
        .add(vec(0, 0, -0.085 - crouch * 0.46 - 0.09 * Math.abs(run)));
      if (action)
        k.lerp(
          action.joint(3, s).add(vec(0, hip, 0)),
          blend * (atBat ? 0.3 : 0.72),
        );
      l.thigh(a, k);
      l.calf(k, ankle);
      l.knee.position.copy(k);
      l.pad.position.copy(k).lerp(ankle, 0.5);
      l.pad.quaternion.setFromUnitVectors(up, k.clone().sub(ankle).normalize());
      l.foot.position.copy(ankle).add(vec(0.017, -0.019, -0.055));
      l.foot.rotation.y = atBat ? -0.55 : 0;
      const shoulder = vec(s * 0.195, 0.426, 0)
        .multiply(torso.scale)
        .applyQuaternion(torso.quaternion)
        .add(torso.position);
      l.shoulder.position.copy(shoulder);
      const hand = atBat
        ? grip.clone().add(vec(s * 0.023, s * 0.066, 0))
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
      if (pitch) {
        const theta = windup! * pi;
        const reach = shoulder
          .clone()
          .add(
            vec(
              0.11 * s,
              0.7 * Math.cos(theta) * s,
              -0.7 * Math.sin(theta) * s,
            ),
          );
        hand.lerp(
          reach,
          clamp((1 - Math.abs(windup!)) * 4) * (s === 1 ? 1 : 0.45),
        );
      }
      const elbow = shoulder
        .clone()
        .lerp(hand, 0.51)
        .add(
          vec(
            s * 0.105,
            -0.07,
            atBat ? (s < 0 ? -0.225 : 0.105) : 0.088,
          ).multiplyScalar(windup !== undefined ? 0.22 : 1 - 0.8 * dive),
        );
      if (action) {
        const captured = action.joint(1, s).add(vec(0, hip, 0));
        // Elbow pole follows the actor, while grip and straight bowling arm stay constrained.
        const axis = hand.clone().sub(shoulder);
        const distance = axis.length();
        axis.normalize();
        const pole = captured.clone().sub(shoulder);
        pole.addScaledVector(axis, -pole.dot(axis)).normalize();
        const joint = shoulder
          .clone()
          .lerp(hand, 0.49)
          .addScaledVector(
            pole,
            Math.sqrt(Math.max(0, 0.34 ** 2 - (distance * 0.5) ** 2)),
          );
        elbow.lerp(joint, blend * (pitch && s === 1 ? 0.09 : 1));
      }
      l.palm.position.copy(hand);
      l.elbow.position.copy(elbow);
      l.upper(shoulder, elbow);
      l.arm(elbow, hand);
    }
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
  return { group, pose, dress, head, hand: limbs[1].palm, proxy, celebrate };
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
  return (camera: T.Camera, blue: boolean) => {
    for (const p of pools) p.count = 0;
    players.forEach(({ group, proxy }, i) => {
      if (
        !group.visible ||
        group.position.distanceTo(camera.position) <
          (i < 2 ? 38 : i === 12 ? 21 : 12)
      )
        return;
      group.updateMatrixWorld(true);
      group.visible = false;
      for (const { part, kind } of proxy) {
        const pool = pools[kind];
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
