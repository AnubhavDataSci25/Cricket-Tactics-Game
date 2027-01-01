import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { garment, jerseyShape } from "./kit";
import { ease, forearm, shin, thigh, upperArm, type Rig } from "./rig";

// The bind pose and weights are identical for every player. Only skeleton
// matrices, kit textures, flesh material and equipment vary by instance.
function buildSkin(r: Rig) {
  const index = (bone: T.Bone) => r.skeleton.bones.indexOf(bone);
  function weighted(
    g: T.BufferGeometry,
    weights: (y: number) => [T.Bone, T.Bone, number],
  ) {
    const p = g.attributes.position;
    const indices = new Uint16Array(p.count * 4);
    const values = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) {
      const [a, b, t] = weights(p.getY(i));
      indices.set([index(a), index(b)], 4 * i);
      values.set([1 - t, t], 4 * i);
    }
    g.setAttribute("skinIndex", new T.Uint16BufferAttribute(indices, 4));
    g.setAttribute("skinWeight", new T.Float32BufferAttribute(values, 4));
    return g;
  }
  const shirt = weighted(jerseyShape.clone().translate(0, 0.92, 0), (y) =>
    y < 1.1
      ? [r.pelvis, r.spine, ease((y - 0.94) / 0.16)]
      : [r.spine, r.chest, ease((y - 1.1) / 0.16)],
  );
  const kit: T.BufferGeometry[] = [],
    skin: T.BufferGeometry[] = [],
    trim: T.BufferGeometry[] = [];
  for (const l of r.limbs) {
    // Profile coordinates are distance down the limb and cross-section radius.
    // Intermediate rings rotate at half the hinge angle to preserve volume.
    function tube(
      profile: number[][],
      root: T.Bone,
      hinge: T.Bone,
      tip: T.Bone,
      d: number,
      depth = 1,
    ) {
      const p = new T.Vector3().setFromMatrixPosition(root.matrixWorld);
      const height = profile.at(-1)![0];
      const shape = garment(
        profile.map(([h, r]) => [r, height - h]).reverse(),
        depth,
        16,
        0.45,
      );
      shape.translate(p.x, p.y - height, p.z);
      return weighted(shape, (y) => {
        const delta = p.y - y - d;
        return delta < 0
          ? [root, hinge, ease(1 + delta / 0.105)]
          : [hinge, tip, ease(delta / 0.105)];
      });
    }
    const leg = (profile: number[][]) =>
      tube(profile, l.leg, l.knee, l.calf, thigh, 1.06);
    const arm = (profile: number[][]) =>
      tube(profile, l.arm, l.elbow, l.lower, upperArm, 1.02);
    kit.push(
      leg([
        [-0.07, 0],
        [-0.043, 0.078],
        [0, 0.099],
        [0.065, 0.106],
        [0.14, 0.105],
        [0.24, 0.094],
        [0.33, 0.084],
        [0.385, 0.081],
        [0.414, 0.082],
        [0.44, 0.082],
        [0.47, 0.081],
        [0.5, 0.077],
        [0.55, 0.08],
        [0.605, 0.081],
        [0.7, 0.07],
        [0.79, 0.057],
        [0.82, 0.061],
        [0.84, 0.058],
        [thigh + shin, 0.058],
        [thigh + shin + 0.008, 0],
      ]),
    );
    kit.push(
      arm([
        [-0.086, 0],
        [-0.075, 0.045],
        [-0.05, 0.075],
        [-0.014, 0.087],
        [0.04, 0.09],
        [0.12, 0.084],
        [0.19, 0.077],
        [0.232, 0.076],
        [0.24, 0.078],
        [0.25, 0.076],
        [0.251, 0],
      ]),
    );
    skin.push(
      arm([
        [0.15, 0],
        [0.182, 0.065],
        [0.235, 0.063],
        [0.29, 0.056],
        [0.32, 0.052],
        [0.345, 0.052],
        [0.37, 0.052],
        [0.403, 0.054],
        [0.455, 0.056],
        [0.51, 0.051],
        [0.59, 0.041],
        [0.645, 0.036],
        [forearm + upperArm, 0.034],
        [forearm + upperArm + 0.006, 0],
      ]),
    );
    for (const d of [0.21, 0.231])
      trim.push(
        arm([
          [d, 0.078],
          [d + 0.007, 0.079],
        ]),
      );
    trim.push(
      arm([
        [0.555, 0.049],
        [0.563, 0.05],
        [0.602, 0.046],
        [0.608, 0.043],
      ]),
    );
  }
  return [
    shirt,
    mergeGeometries(kit),
    mergeGeometries(skin),
    mergeGeometries(trim),
  ];
}
let geometries: ReturnType<typeof buildSkin> | undefined;
export function dressSkeleton(
  group: T.Group,
  rig: Rig,
  materials: T.Material[],
) {
  geometries ??= buildSkin(rig);
  group.add(rig.pelvis);
  return geometries.map((geometry, i) => {
    const mesh = new T.SkinnedMesh(geometry, materials[i]);
    mesh.bind(rig.skeleton, new T.Matrix4());
    mesh.castShadow = mesh.receiveShadow = true;
    // Conservative actor-local bounds include overhead throws and deep crouches.
    mesh.boundingSphere = new T.Sphere(new T.Vector3(0, 1, 0), 1.65);
    group.add(mesh);
    return mesh;
  });
}
