import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mesh, mat, vec, pi } from "./world";

// Compact replay rigs. Local -Z is the direction of the outstretched hand.
export function creasePlayer(
  scene: T.Scene,
  kit: T.Material,
  skin: T.Material,
  batter: boolean,
) {
  const group = new T.Group();
  scene.add(group);
  const pad = mat("#f4f6ee"),
    rubber = mat("#182238"),
    stripe = mat("#f5ac39");
  const sphere = new T.SphereGeometry(1, 16, 12);
  function joint(p: T.Vector3, m: T.Material, size: number) {
    const part = mesh(group, sphere, m, p.x, p.y, p.z);
    part.scale.setScalar(size);
    return part;
  }
  function segment(from: T.Vector3, to: T.Vector3, r: number, m: T.Material) {
    const part = mesh(
      group,
      new T.CylinderGeometry(r, r * 0.86, from.distanceTo(to), 14),
      m,
    );
    part.position.lerpVectors(from, to, 0.5);
    part.quaternion.setFromUnitVectors(
      vec(0, 1, 0),
      from.clone().sub(to).normalize(),
    );
    return part;
  }
  const pelvis = vec(0, 0.68, 0.34),
    shoulder = vec(0, 0.98, 0);
  joint(pelvis, kit, 0.16).scale.set(0.18, 0.13, 0.16);
  const body = mesh(
    group,
    new RoundedBoxGeometry(0.38, 0.5, 0.255, 4, 0.11),
    kit,
    0,
    0.845,
    0.158,
  );
  body.rotation.x = -0.8;
  for (const side of [-1, 1]) {
    const hip = pelvis.clone().add(vec(0.085 * side, 0, 0));
    const knee = vec(0.123 * side, 0.388, 0.025 + side * 0.16);
    const ankle = vec(0.143 * side, 0.095, 0.245 + side * 0.32);
    segment(hip, knee, 0.104, kit);
    joint(knee, kit, 0.083);
    segment(knee, ankle, 0.084, kit);
    if (batter) {
      const guard = segment(
        knee.clone().add(vec(0, 0.024, -0.07)),
        ankle.clone().add(vec(0, 0, -0.06)),
        0.091,
        pad,
      );
      guard.scale.z = 0.57;
      for (let i = -2; i <= 2; i++) {
        const offset = vec(i * 0.027, 0, -0.113);
        segment(
          knee.clone().add(offset),
          ankle.clone().add(offset),
          0.014,
          pad,
        );
      }
    }
    mesh(
      group,
      new RoundedBoxGeometry(0.122, 0.103, 0.26, 3, 0.037),
      pad,
      ankle.x,
      0.066,
      ankle.z - 0.054,
    );
    mesh(
      group,
      new RoundedBoxGeometry(0.125, 0.026, 0.27, 2, 0.012),
      rubber,
      ankle.x,
      0.019,
      ankle.z - 0.054,
    );
    joint(shoulder.clone().add(vec(0.151 * side, 0, 0)), kit, 0.09);
  }
  const elbow = vec(0.24, 0.775, 0.21);
  segment(shoulder.clone().add(vec(0.15, 0, 0)), elbow, 0.072, kit);
  joint(elbow, kit, 0.065);
  segment(elbow, vec(0.28, 0.64, 0.43), 0.06, skin);
  joint(vec(0.28, 0.64, 0.43), pad, 0.073);
  segment(shoulder, vec(0, 1.09, -0.095), 0.079, skin);
  joint(vec(0, 1.105, -0.16), skin, 0.121).scale.set(0.112, 0.144, 0.12);
  joint(vec(0, 1.164, -0.15), kit, 0.135).scale.set(0.135, 0.12, 0.14);
  mesh(
    group,
    new RoundedBoxGeometry(0.247, 0.018, 0.17, 2, 0.009),
    kit,
    0,
    1.135,
    -0.258,
  ).rotation.x = -0.22;
  joint(vec(0, 1.074, -0.28), skin, 0.018);
  for (const side of [-1, 1])
    joint(vec(0.068 * side, 1.089, -0.251), rubber, 0.014);
  if (batter) {
    for (let i = 0; i < 3; i++)
      mesh(
        group,
        new T.TorusGeometry(0.148, 0.005, 6, 24),
        rubber,
        0,
        1.069 - i * 0.034,
        -0.16,
      ).rotation.x = pi / 2;
  }
  segment(vec(-0.188, 0.96, -0.022), vec(-0.196, 0.735, 0.19), 0.016, stripe);
  if (!batter) group.rotation.y = pi;
  return group;
}
