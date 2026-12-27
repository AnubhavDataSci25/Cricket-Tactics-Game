import fs from "node:fs";
import * as T from "three";
import { BVHLoader } from "three/examples/jsm/loaders/BVHLoader.js";
function read(id) {
  const { skeleton, clip } = new BVHLoader().parse(
    fs.readFileSync(
      (process.argv[2] || "test-results") + "/" + id + ".bvh",
      "utf8",
    ),
  );
  const root = skeleton.bones[0],
    mix = new T.AnimationMixer(root);
  mix.clipAction(clip).play();
  let frames = [];
  for (let i = 0; i < Math.round(clip.duration * 120); i++) {
    mix.setTime(i / 120);
    root.updateMatrixWorld(true);
    let frame = {};
    for (let b of skeleton.bones)
      frame[b.name] = new T.Vector3().setFromMatrixPosition(b.matrixWorld);
    frames.push(frame);
  }
  return frames;
}

// CMU Graphics Lab via Bruce Hahne's BVH conversion. 120 Hz sources.
// Store actor-relative joints in millimetres. In-game paths supply root motion.
const clips = {};
for (const [name, id, start, end, yaw] of [
  ["swing", "124_07", 246, 402, Math.PI],
  ["pitch", "124_01", 370, 526, Math.PI],
  ["run", "02_03", 42, 130, Math.PI],
  ["catch", "143_20", 312, 408, -Math.PI / 2],
  ["pickup", "26_09", 122, 406, Math.PI / 2],
]) {
  const frames = read(id),
    result = [];
  const scale = 0.92 / frames[1].Hips.y;
  const joints = [
    "LeftArm",
    "RightArm",
    "LeftForeArm",
    "RightForeArm",
    "LeftHand",
    "RightHand",
    "LeftLeg",
    "RightLeg",
    "LeftFoot",
    "RightFoot",
    "Head",
  ];
  for (let i = start; i <= end; i += 4) {
    const f = frames[i],
      values = [Math.round(f.Hips.y * scale * 1000)];
    for (const key of joints) {
      const v = f[key]
        .clone()
        .sub(f.Hips)
        .applyAxisAngle(new T.Vector3(0, 1, 0), yaw);
      values.push(...v.toArray().map((c) => Math.round(c * scale * 1000)));
    }
    result.push(values);
  }
  clips[name] = result;
}
fs.writeFileSync("src/assets/motion.json", JSON.stringify(clips));
