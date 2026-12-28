import * as T from "three";
import { mat, mesh, pi } from "./world";

export type UmpireSignal =
  "NONE" | "SIX" | "FOUR" | "WICKET" | "WIDE" | "NOT_OUT" | "REFER";

interface UmpireRig {
  root: T.Group;
  head: T.Group;
  finger: T.Mesh;
  pointer: T.Mesh;
  rightArm: T.Group;
  leftArm: T.Group;
  rightForearm: T.Group;
  leftForearm: T.Group;
}

function buildUmpire(
  parent: T.Scene,
  shirtMat: T.Material,
  trouserMat: T.Material,
  hatMat: T.Material,
  skinMat: T.Material,
  shoeMat: T.Material,
): UmpireRig {
  const root = new T.Group();

  // Legs / trousers
  for (const side of [-1, 1]) {
    const leg = mesh(
      root,
      new T.CylinderGeometry(0.082, 0.07, 0.86, 10),
      trouserMat,
      side * 0.11,
      0.46,
      0,
    );
    leg.castShadow = false;
    mesh(
      root,
      new T.BoxGeometry(0.11, 0.08, 0.22),
      shoeMat,
      side * 0.11,
      0.04,
      0.04,
    );
  }

  // Torso (crisp umpire shirt)
  mesh(
    root,
    new T.CylinderGeometry(0.18, 0.155, 0.54, 12),
    shirtMat,
    0,
    1.15,
    0,
  );
  // Dark belt
  mesh(
    root,
    new T.CylinderGeometry(0.16, 0.16, 0.055, 12),
    trouserMat,
    0,
    0.89,
    0,
  );
  // Neck & head
  mesh(root, new T.CylinderGeometry(0.055, 0.06, 0.1, 8), skinMat, 0, 1.44, 0);
  const head = new T.Group();
  head.position.y = 1.56;
  root.add(head);
  mesh(head, new T.SphereGeometry(0.12, 20, 16), skinMat).scale.set(
    0.89,
    1.14,
    1,
  );
  for (const side of [-1, 1]) {
    mesh(
      head,
      new T.SphereGeometry(0.023, 10, 8),
      skinMat,
      0.102 * side,
      -0.02,
      0,
    );
    mesh(
      head,
      new T.SphereGeometry(0.043, 16, 8),
      trouserMat,
      0.045 * side,
      0.006,
      0.108,
    ).scale.set(1, 0.67, 0.33);
  }
  mesh(head, new T.BoxGeometry(0.028, 0.009, 0.01), trouserMat, 0, 0.01, 0.113);
  mesh(head, new T.SphereGeometry(0.017, 10, 8), skinMat, 0, -0.022, 0.118);
  mesh(
    head,
    new T.BoxGeometry(0.044, 0.005, 0.01),
    trouserMat,
    0,
    -0.063,
    0.105,
  );
  for (const y of [1.19, 1.27, 1.35])
    mesh(root, new T.SphereGeometry(0.009, 8, 6), trouserMat, 0, y, 0.18);
  // Classic wide-brimmed white sun hat
  mesh(root, new T.CylinderGeometry(0.24, 0.26, 0.025, 16), hatMat, 0, 1.63, 0);
  mesh(root, new T.CylinderGeometry(0.11, 0.13, 0.11, 14), hatMat, 0, 1.69, 0);
  // Hat band
  mesh(
    root,
    new T.CylinderGeometry(0.128, 0.131, 0.026, 14),
    trouserMat,
    0,
    1.655,
    0,
  );

  // Articulated arms (shoulder pivot -> upper arm -> elbow pivot -> forearm -> hand)
  function makeArm(side: -1 | 1) {
    const shoulder = new T.Group();
    shoulder.position.set(side * 0.22, 1.37, 0);
    root.add(shoulder);

    mesh(shoulder, new T.SphereGeometry(0.062, 8, 8), shirtMat, 0, 0, 0);
    mesh(
      shoulder,
      new T.CylinderGeometry(0.055, 0.048, 0.28, 8),
      shirtMat,
      0,
      -0.14,
      0,
    );

    const elbow = new T.Group();
    elbow.position.set(0, -0.28, 0);
    shoulder.add(elbow);

    mesh(
      elbow,
      new T.CylinderGeometry(0.044, 0.038, 0.26, 8),
      skinMat,
      0,
      -0.13,
      0,
    );
    mesh(elbow, new T.SphereGeometry(0.045, 8, 8), skinMat, 0, -0.28, 0);
    const finger = mesh(
      elbow,
      new T.CapsuleGeometry(0.012, 0.075, 5, 8),
      skinMat,
      side * 0.016,
      -0.349,
      0.006,
    );
    finger.visible = false;
    return { shoulder, elbow, finger };
  }

  const left = makeArm(1);
  const right = makeArm(-1);

  parent.add(root);
  return {
    root,
    head,
    finger: right.finger,
    pointer: left.finger,
    rightArm: right.shoulder,
    leftArm: left.shoulder,
    rightForearm: right.elbow,
    leftForearm: left.elbow,
  };
}

/**
 * Two articulated 3D cricket umpires (standing bowler's end + square leg)
 * that perform clear decision signals for SIX, FOUR, WICKET, and WIDE.
 */
export function createUmpires(scene: T.Scene) {
  const shirtMat = mat("#c8e3f5", { roughness: 0.72 });
  const trouserMat = mat("#1c2432", { roughness: 0.85 });
  const hatMat = mat("#f4f6fa", { roughness: 0.65 });
  const skinMat = mat("#a66a46", { roughness: 0.78 });
  const shoeMat = mat("#e5e7eb", { roughness: 0.62 });

  const standing = buildUmpire(
    scene,
    shirtMat,
    trouserMat,
    hatMat,
    skinMat,
    shoeMat,
  );
  standing.root.position.set(0, 0, -12.5);
  standing.root.rotation.y = 0; // Facing batter's end (+Z)

  const squareLeg = buildUmpire(
    scene,
    shirtMat,
    trouserMat,
    hatMat,
    skinMat,
    shoeMat,
  );
  squareLeg.root.position.set(-18.2, 0, 9.8);
  squareLeg.root.rotation.y = pi / 2; // Facing pitch

  let current: UmpireSignal = "NONE";
  let timer = 0;
  let elapsed = 0;

  function signal(kind: UmpireSignal) {
    current = kind;
    elapsed = 0;
    timer = kind === "WIDE" ? 1.9 : kind === "NONE" ? 0 : 2.6;
  }

  function damp(a: number, b: number, rate: number, dt: number) {
    return a + (b - a) * (1 - Math.exp(-rate * dt));
  }

  function applyPose(
    rig: UmpireRig,
    kind: UmpireSignal,
    t: number,
    dt: number,
  ) {
    rig.head.rotation.y =
      kind === "NOT_OUT"
        ? 0.52 * Math.sin(11 * t) * Math.min(1, t * 6, Math.max(0, 2 - t))
        : 0;
    rig.finger.visible = kind === "WICKET" || kind === "REFER";
    rig.pointer.visible = kind === "REFER";
    if (kind === "REFER") {
      // Two hands trace opposite sides of the television rectangle.
      const u = Math.min(3, t * 2.6);
      const width = 0.33 * Math.min(1, u, 3 - u);
      const h = 1.62 - 0.39 * Math.max(0, Math.min(1, u - 1));
      for (const side of [-1, 1]) {
        const arm = side < 0 ? rig.rightArm : rig.leftArm;
        const fore = side < 0 ? rig.rightForearm : rig.leftForearm;
        const target = new T.Vector3(side * width, h - 1.37, 0.36);
        target.x -= side * 0.22;
        const elbow = new T.Vector3(side * 0.11, -0.2, 0.16).setLength(0.28);
        arm.quaternion.setFromUnitVectors(
          new T.Vector3(0, -1, 0),
          elbow.clone().normalize(),
        );
        fore.quaternion.setFromUnitVectors(
          new T.Vector3(0, -1, 0),
          target
            .sub(elbow)
            .normalize()
            .applyQuaternion(arm.quaternion.clone().invert()),
        );
      }
      return;
    }
    rig.rightArm.rotation.y = rig.leftArm.rotation.y = 0;
    rig.rightForearm.rotation.y = rig.leftForearm.rotation.y = 0;
    rig.rightForearm.rotation.z = rig.leftForearm.rotation.z = 0;
    let rZ = -0.1,
      rX = 0,
      lZ = 0.1,
      lX = 0,
      rfX = -0.18,
      lfX = -0.18;

    if (kind === "SIX") {
      // Both arms raised straight overhead
      rZ = -pi + 0.14;
      lZ = pi - 0.14;
      rfX = 0;
      lfX = 0;
    } else if (kind === "FOUR") {
      // Right arm sweeping horizontally across chest (classic boundary signal)
      rZ = -pi / 2;
      rX = Math.sin(t * 7.5) * 0.65;
      rfX = -0.35;
      lZ = 0.12;
      lX = 0;
      lfX = -0.2;
    } else if (kind === "WICKET") {
      // Right arm raised straight up (dismissal signal)
      const lift = Math.min(1, t * 2.4);
      rZ = -0.1 - (pi - 0.23) * lift;
      rfX = -0.9 * (1 - lift);
      lZ = 0.14;
      lX = 0;
      lfX = -0.22;
    } else if (kind === "WIDE") {
      // Both arms extended horizontally straight out
      rZ = -pi / 2;
      lZ = pi / 2;
      rfX = 0;
      lfX = 0;
    } else {
      // Subtle idle posture
      const breath = Math.sin(t * 1.9) * 0.02;
      rZ = -0.09 + breath;
      lZ = 0.09 - breath;
    }

    const rate = kind === "NONE" ? 6 : 12;
    rig.rightArm.rotation.z = damp(rig.rightArm.rotation.z, rZ, rate, dt);
    rig.rightArm.rotation.x = damp(rig.rightArm.rotation.x, rX, rate, dt);
    rig.leftArm.rotation.z = damp(rig.leftArm.rotation.z, lZ, rate, dt);
    rig.leftArm.rotation.x = damp(rig.leftArm.rotation.x, lX, rate, dt);
    rig.rightForearm.rotation.x = damp(
      rig.rightForearm.rotation.x,
      rfX,
      rate,
      dt,
    );
    rig.leftForearm.rotation.x = damp(
      rig.leftForearm.rotation.x,
      lfX,
      rate,
      dt,
    );
  }

  function update(dt: number, sign: number) {
    const step = Math.min(0.05, Math.max(0.001, dt));
    elapsed += step;
    if (timer > 0) {
      timer -= step;
      if (timer <= 0) {
        current = "NONE";
        timer = 0;
      }
    }

    // Keep square leg umpire on the leg side for both LHB and RHB
    squareLeg.root.position.set(-18.2 * sign, 0, 9.8);
    squareLeg.root.rotation.y = (pi / 2) * sign;

    applyPose(standing, current, elapsed, step);
    applyPose(squareLeg, "NONE", elapsed, step);
  }

  function isSignaling() {
    return current !== "NONE";
  }

  function dispose() {
    const geos = new Set<T.BufferGeometry>();
    for (const rig of [standing, squareLeg]) {
      rig.root.traverse((o) => {
        if (o instanceof T.Mesh) geos.add(o.geometry);
      });
      scene.remove(rig.root);
    }
    geos.forEach((g) => g.dispose());
    shirtMat.dispose();
    trouserMat.dispose();
    hatMat.dispose();
    skinMat.dispose();
    shoeMat.dispose();
  }

  const groups = [standing.root, squareLeg.root];
  for (const root of groups)
    root.traverse((object) => {
      if (object instanceof T.Mesh) object.castShadow = true;
    });
  function poseAt(kind: UmpireSignal, time: number) {
    applyPose(standing, kind, time, 10);
  }
  return { signal, update, isSignaling, dispose, groups, poseAt };
}
