import { flightRotation, rotateSpin } from "./aerodynamics";
import { blade as spec, bladeFrame, ballCentre } from "./blade";
import { creasePlayer } from "./creasePlayers";
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mat, mesh, vec, pi, basic, paint, random } from "./world";
import { finish } from "./surfaceMaps";
import { willow, cricketBall, sharpen } from "./textures";
import { shots, type Contact } from "./contact";
import { atDepth, type Delivery } from "./physics";
import { createUmpires } from "./umpires";
import { batDistance, type CreaseCheck } from "./thirdUmpire";
import {
  trackingPoint,
  trackingTime,
  replayOffset,
  clamp01,
  keyFrame,
  type ReplayMode,
} from "./replayClock";
import soil from "./assets/brown_mud_dry_diff_1k.jpg";
import grass from "./assets/Ground037_1K-JPG_Color.jpg";

const ease = (n: number) => clamp01(n) ** 2 * (3 - 2 * clamp01(n));
const point = (d: Delivery, t: number) => {
  const { x, y, z } = trackingPoint(d, t);
  return vec(x, y, z);
};

export function reviewScene(
  canvas: HTMLCanvasElement,
  d: Delivery,
  c: Contact,
  check: CreaseCheck | null,
  verdict: boolean | undefined,
  redraw: () => void,
  night = false,
) {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false });
  if (!gl) return;
  const renderer = new T.WebGLRenderer({
    canvas,
    context: gl,
    antialias: true,
  });
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.autoClear = false;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(32, 2, 0.012, 80);
  scene.background = new T.Color(night ? "#1c2540" : "#b5daed");
  scene.fog = new T.FogExp2("#d3e5eb", 0.017);
  // Distant tiers repeat around the outside of the review pitch.
  const stands = paint(1024, 256, (ctx) => {
    const rand = random(252);
    ctx.fillStyle = "#263751";
    ctx.fillRect(0, 0, 1024, 256);
    for (let row = 0; row < 20; row++) {
      const y = 24 + row * 9 + (row > 8 ? 17 : 0);
      for (let i = 0; i < 1024; i += 6) {
        if (i % 170 < 16) continue;
        ctx.fillStyle = ["#e5d2b4", "#253046", "#388ac1", "#f17d38", "#6d89aa"][
          Math.floor(rand() * 5)
        ];
        ctx.fillRect(i, y + rand() * 3, 5, 7);
      }
    }
    for (const y of [0, 102, 220]) {
      ctx.fillStyle = "#ecdec1";
      ctx.fillRect(0, y, 1024, 6);
      ctx.fillStyle = "#617080";
      ctx.fillRect(0, y + 6, 1024, 6);
    }
    ctx.fillStyle = "#225190";
    ctx.fillRect(0, 232, 1024, 24);
    ctx.fillStyle = "#edf8ff";
    ctx.font = "italic bold 14px sans-serif";
    for (let i = 0; i < 1024; i += 128) ctx.fillText("CRICKET", i + 22, 249);
  });
  stands.wrapS = T.RepeatWrapping;
  stands.repeat.x = -7;
  mesh(
    scene,
    new T.CylinderGeometry(34, 29, 8, 80, 1, true),
    new T.MeshBasicMaterial({ map: stands, side: T.BackSide }),
    0,
    3.99,
    7,
  );
  const light = new T.DirectionalLight(night ? "#dce9ff" : "#ffead2", 2.4);
  light.position.set(4, 7, -2);
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  Object.assign(light.shadow.camera, {
    left: -3,
    right: 3,
    top: 3,
    bottom: -3,
    near: 0.1,
    far: 18,
  });
  light.shadow.normalBias = 0.001;
  scene.add(
    light,
    new T.HemisphereLight(
      night ? "#9fb2ff" : "#e1f4ff",
      night ? "#768893" : "#d2a573",
      1.45,
    ),
  );
  const cube = new T.BoxGeometry(),
    white = mat("#fffcf0"),
    blue = mat("#183b66"),
    wood = willow(),
    post = finish("ash", "#ffebcb"),
    padded = finish("glove", "#fffdf9");
  const block = (
    p: T.Object3D,
    m: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    l: number,
  ) => {
    const a = mesh(p, cube, m, x, y, z);
    a.scale.set(w, h, l);
    return a;
  };
  let disposed = false;
  function surface(
    src: string,
    w: number,
    l: number,
    y: number,
    color: string,
  ) {
    const map = new T.TextureLoader().load(src, () => {
      if (!disposed) redraw();
    });
    map.colorSpace = T.SRGBColorSpace;
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.repeat.set(w / 2, l / 2);
    map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const ground = mesh(
      scene,
      new T.PlaneGeometry(w, l),
      mat(color, { map, bumpMap: map, bumpScale: 0.008 }),
      0,
      y,
      9,
    );
    ground.rotation.x = -pi / 2;
    ground.receiveShadow = true;
  }
  surface(grass, 110, 110, -0.008, "#76ad53");
  surface(soil, 3.05, 24.4, 0, "#ffe6bd");
  for (const z of [0, 1.2, 19.24, 20.44])
    block(scene, white, 0, 0.002, z, 3.15, 0.003, 0.04);
  for (const x of [-1.32, 1.32])
    block(scene, white, x, 0.002, -0.25, 0.04, 0.004, 3.05);
  const leds = finish("ash", "#fffff8"),
    bails: T.Group[] = [];
  for (const x of [-0.095, 0, 0.095]) {
    mesh(
      scene,
      new T.CylinderGeometry(0.019, 0.019, 0.711, 18),
      post,
      x,
      0.3555,
      0,
    );
    for (const y of [0.12, 0.16, 0.51, 0.55, 0.59])
      mesh(
        scene,
        new T.CylinderGeometry(0.0195, 0.0195, 0.018, 16),
        blue,
        x,
        y,
        0,
      );
    mesh(
      scene,
      new T.CylinderGeometry(0.0196, 0.0196, 0.058, 16),
      leds,
      x,
      0.674,
      0,
    );
  }
  for (const side of [-1, 1]) {
    const bail = new T.Group();
    scene.add(bail);
    bails.push(bail);
    mesh(
      bail,
      new T.CylinderGeometry(0.009, 0.009, 0.107, 12),
      leds,
    ).rotation.z = pi / 2;
    mesh(
      bail,
      new T.CylinderGeometry(0.015, 0.015, 0.057, 16),
      post,
    ).rotation.z = pi / 2;
  }
  const { ball, thread } = cricketBall(scene, 0.036);
  if (night) {
    ball.material.color.set("#fffdf4");
    thread.color.set("#394059");
  }
  const blade = new T.Group();
  scene.add(blade);
  mesh(
    blade,
    new RoundedBoxGeometry(spec.width, spec.length, spec.thickness, 3, 0.004),
    wood,
    0,
    spec.sweet - spec.centre,
  );
  block(blade, blue, 0, 0.226, 0, 0.109, 0.135, spec.thickness + 0.001);
  block(blade, white, 0, 0.157, 0, 0.109, 0.012, spec.thickness + 0.002);
  block(blade, blue, 0, -0.184, 0, 0.103, 0.011, spec.thickness + 0.001);
  mesh(
    blade,
    new T.CylinderGeometry(0.016, 0.019, 0.35, 16),
    finish("grip", "#252d43"),
    0,
    0.51,
  );
  // Padded grip, wrist strap and forearm follow the moving bat.
  const sleeve = finish("knit", "#22689d"),
    flesh = mat("#9a5539");
  const runner = check && creasePlayer(scene, sleeve, flesh, true);
  const receiver =
    check && !check.direct && creasePlayer(scene, blue, flesh, false);
  mesh(
    blade,
    new RoundedBoxGeometry(0.119, 0.126, 0.114, 3, 0.038),
    padded,
    -0.012,
    0.54,
    0,
  );
  for (let i = 0; i < 4; i++)
    mesh(
      blade,
      new RoundedBoxGeometry(0.066, 0.027, 0.105, 2, 0.012),
      padded,
      -0.061,
      0.5 + 0.029 * i,
      0,
    );
  mesh(
    blade,
    new T.CylinderGeometry(0.057, 0.052, 0.062, 16),
    blue,
    0,
    0.61,
    0,
  );
  const wrist = mesh(scene, new T.CylinderGeometry(0.052, 0.078, 1, 16), flesh);
  const arm = mesh(scene, new T.CylinderGeometry(0.073, 0.093, 1, 16), sleeve);
  const keeperArm = mesh(
    scene,
    new T.CylinderGeometry(0.07, 0.092, 1, 16),
    blue,
  );
  function limb(part: T.Mesh, from: T.Vector3, to: T.Vector3) {
    part.position.lerpVectors(from, to, 0.5);
    part.scale.y = from.distanceTo(to);
    part.quaternion.setFromUnitVectors(
      vec(0, 1, 0),
      from.clone().sub(to).normalize(),
    );
  }
  const glove = new T.Group();
  scene.add(glove);
  mesh(
    glove,
    new RoundedBoxGeometry(0.143, 0.14, 0.09, 3, 0.034),
    padded,
    0,
    -0.01,
    -0.057,
  );
  for (let i = 0; i < 4; i++)
    mesh(
      glove,
      new RoundedBoxGeometry(0.032, 0.125 - i * 0.009, 0.055, 3, 0.015),
      padded,
      i * 0.034 - 0.051,
      0.07,
      -0.036,
    );
  mesh(
    glove,
    new RoundedBoxGeometry(0.043, 0.102, 0.06, 3, 0.021),
    padded,
    0.074,
    0.017,
    -0.014,
  ).rotation.z = -0.6;
  mesh(
    glove,
    new T.CylinderGeometry(0.065, 0.074, 0.12, 14),
    blue,
    0,
    -0.11,
    -0.076,
  );
  const stumpTime = atDepth(d, -1.12).time;
  const path = new T.Group();
  scene.add(path);
  const traces = [
    [0, d.bounceAt, "#63eaff"],
    [d.bounceAt, c.ball.time, "#c3ff4d"],
    [c.ball.time, stumpTime, "#ff8a27"],
  ].map(([from, to, color], i) => {
    const a = Number(from),
      b = Number(to);
    const line = new T.CatmullRomCurve3(
      Array.from({ length: 64 }, (_, j) => point(d, a + ((b - a) * j) / 63)),
    );
    const tube = new T.TubeGeometry(line, 120, i === 2 ? 0.013 : 0.016, 8);
    const object = mesh(path, tube, basic(String(color)));
    return (t: number) => {
      const progress = clamp01((t - a) / Math.max(0.00001, b - a));
      object.geometry.setDrawRange(0, Math.floor(progress * 120) * 48);
    };
  });
  const pitch = point(d, d.bounceAt),
    impact = point(d, c.ball.time);
  const spot = mesh(
    path,
    new T.RingGeometry(0.083, 0.121, 40),
    basic("#c3ff4d"),
    pitch.x,
    0.007,
    pitch.z,
  );
  spot.rotation.x = -pi / 2;
  const pad = mesh(
    path,
    new T.SphereGeometry(0.041, 20, 16),
    basic("#ffbc45"),
    ...impact.toArray(),
  );
  const lineMat = basic("#55eeff");
  for (const x of [-0.1143, 0.1143])
    block(path, lineMat, x, 0.005, 5, 0.009, 0.004, 10);
  const crease = block(scene, lineMat, 0, 0.006, 1.22, 3.1, 0.004, 0.01);
  const batGuide = block(
    scene,
    basic("#e7fc92"),
    -0.41,
    0.008,
    1,
    0.44,
    0.006,
    0.011,
  );
  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
  // Reviews have a second WebGL context. Share the baked pixels but give
  // the review its own texture handles so teardown cannot evict live maps.
  const localMaps = new Map<T.DataTexture, T.DataTexture>();
  const prepared = new Set<T.Material>();
  scene.traverse((obj) => {
    if (obj instanceof T.Mesh && !prepared.has(obj.material)) {
      prepared.add(obj.material);
      for (const [key, value] of Object.entries(obj.material)) {
        if (!(value instanceof T.DataTexture)) continue;
        if (!localMaps.has(value)) localMaps.set(value, value.clone());
        obj.material[key] = localMaps.get(value);
      }
      sharpen(obj.material, maxAnisotropy);
    }
    if (
      obj instanceof T.Mesh &&
      obj.material instanceof T.MeshStandardMaterial &&
      !obj.receiveShadow
    )
      obj.castShadow = true;
  });

  // A second camera shows the actual umpire rig in an isolated broadcast inset.
  const booth = new T.Scene(),
    ump = createUmpires(booth),
    close = new T.PerspectiveCamera(30, 1, 0.05, 10);
  booth.background = new T.Color("#203952");
  booth.add(new T.HemisphereLight("#fff8e3", "#a3b9e1", 2.4));
  const fill = new T.DirectionalLight("#fff6db", 1.7);
  fill.position.set(3, 4, 5);
  booth.add(fill);
  ump.groups[0].position.set(0, 0, 0);
  close.position.set(0.12, 1.48, 2.18);
  close.lookAt(0, 1.48, 0);

  function draw(mode: ReplayMode, ms: number, other: boolean) {
    const ratio = Math.min(devicePixelRatio, 1.6);
    const w = Math.max(1, Math.round(canvas.clientWidth * ratio)),
      h = Math.max(1, Math.round(canvas.clientHeight * ratio));
    if (canvas.width !== w || canvas.height !== h)
      renderer.setSize(w, h, false);
    const offset = replayOffset(mode, ms);
    const checking = mode === "Crease" && !!check;
    const broken = checking && offset >= 0;
    leds.emissive.set(broken ? "#ff1029" : "#000000");
    leds.color.set(broken ? "#ff153a" : "#e4f3ff");
    bails.forEach((b, i) => {
      const side = i * 2 - 1,
        age = broken ? Math.min(0.16, offset + 0.003) : 0;
      b.position.set(
        side * (0.048 + age * 0.72),
        0.723 + age * (1.8 + i * 0.45) - 4.9 * age * age,
        age * (i ? 0.7 : -0.42),
      );
      b.rotation.set(age * 8, side * age * 11, side * age * 15);
    });
    path.visible = mode === "Tracking";
    blade.visible = !path.visible;
    glove.visible = checking && !check!.direct;
    if (runner) runner.visible = checking;
    if (receiver) receiver.visible = glove.visible;
    crease.visible = batGuide.visible = checking;
    camera.aspect = w / h;
    camera.fov = 32;
    if (d.flight && !checking) {
      const hit = mode !== "Tracking" && c.collision && offset > 0;
      const t =
        mode === "Tracking"
          ? trackingTime(d, c, ms)
          : c.ball.time + (hit ? 0 : offset);
      flightRotation(d.flight, Math.max(0, t), d.side, ball.quaternion);
      if (hit && c.collision)
        rotateSpin(
          ball.quaternion,
          c.collision.spin,
          offset,
          d.flight.air.damping,
          d.side,
        );
      // The review camera reflects the longitudinal axis.
      ball.quaternion.x *= -1;
      ball.quaternion.y *= -1;
    } else ball.rotation.set(ms * 0.012, 0.32, ms * 0.002);
    if (mode === "Tracking") {
      const t = trackingTime(d, c, ms),
        p = point(d, t);
      ball.position.copy(p);
      traces.forEach((update) => update(t));
      spot.visible = t >= d.bounceAt;
      pad.visible = t > c.ball.time + 0.001;
      const zoom = ease((ms - 1150) / 2300);
      const back = other ? 2.8 : 1.9;
      const centre = point(d, stumpTime);
      const aim = vec(p.x * 0.56, Math.max(0.33, p.y * 0.66), p.z * 0.83);
      aim.lerp(
        vec(centre.x * 0.55, Math.max(0.36, centre.y * 0.55), 0.03),
        zoom,
      );
      const far = vec(other ? -5.6 : 2.7, 4.7, p.z + 7);
      far.lerp(vec(other ? -2.2 : 0.38, other ? 1.15 : 0.94, back), zoom);
      camera.position.copy(far);
      camera.lookAt(aim);
    } else if (checking && check) {
      // The batter approaches the wicket from positive Z. The line's back edge is 1.22 m.
      const reach = batDistance(check, offset);
      const toe = 1.22 - reach;
      const angle = 1.02;
      const toTip = spec.centre + spec.length / 2 - spec.sweet;
      const half = spec.thickness / 2;
      blade.scale.set(1, 1, 1);
      blade.rotation.set(angle, 0, 0);
      blade.position.set(
        -0.41,
        toTip * Math.cos(angle) + half * Math.sin(angle) + 0.002,
        toe + toTip * Math.sin(angle) - half * Math.cos(angle),
      );
      batGuide.position.z = toe;
      runner!.position.set(-0.235, 0, toe + 1.08);
      const progress = clamp01(1 + (offset + check.recovery) / check.flight);
      const transfer = clamp01(1 + offset / Math.max(0.001, check.recovery));
      const z = check.kind === "Stumping" ? 0.42 : 0;
      const x = T.MathUtils.lerp(check.source[0], check.error, progress);
      const landing = T.MathUtils.lerp(check.source[1], z, progress);
      ball.position.set(
        x * (1 - transfer),
        0.65 + 0.04 * transfer + Math.sin(progress * pi) * 0.34,
        -landing * (1 - transfer) + 0.04,
      );
      if (check.direct) {
        ball.position.set(
          x - 0.7 * Math.max(0, offset),
          0.32 + Math.sin(progress * pi) * 0.6,
          -landing + 0.22 * Math.max(0, offset),
        );
      }
      // Wait for the throw before carrying the ball to the bails.
      glove.position.set(
        check.error * (1 - transfer),
        0.65 + 0.04 * transfer,
        0.04 - z * (1 - transfer),
      );
      const shift = glove.position.x * 0.68;
      if (receiver) receiver.position.set(0.222 + shift, 0, -0.53);
      glove.rotation.x = 1.02;
      limb(
        keeperArm,
        glove.localToWorld(vec(0, -0.12, -0.076)),
        vec(0.07 + shift, 0.98, -0.53),
      );
      // Keep both the wicket and the grounding point inside the frame, even
      // when the runner is several metres short or the phone is narrow.
      const extent = Math.max(2.36, toe + 1.05);
      const distance = Math.max(2.65, (extent + 0.82) / (0.52 * camera.aspect));
      const centre = extent * 0.5;
      if (other) {
        camera.position.set(-0.08, distance + 0.85, centre);
        camera.up.set(-1, 0, 0);
        camera.lookAt(0, 0, centre);
      } else {
        camera.position.set(-distance, 0.18 * distance + 0.12, centre);
        camera.lookAt(0, 0.38, centre);
      }
    } else {
      if (c.track) {
        const t = c.ball.time + offset;
        const { grip, q } = bladeFrame(c.track, t);
        // Review cameras use the opposite longitudinal axis. Mirror
        // positions and conjugate the rotation by the same reflection.
        const sign = d.side;
        const axes = vec(sign, 1, -1);
        const origin = ballCentre(d, c.ball.time);
        const sweet = grip.add(vec(0, -spec.sweet, 0).applyQuaternion(q));
        blade.position.copy(impact).add(sweet.sub(origin).multiply(axes));
        blade.scale.copy(axes);
        blade.quaternion.set(-q.x, -sign * q.y, sign * q.z, q.w);
        const delta =
          offset > 0 && c.collision
            ? vec()
                .fromArray(c.collision.velocity)
                .multiplyScalar(offset)
                .add(vec(0, -4.905 * offset * offset, 0))
            : ballCentre(d, t).sub(origin);
        ball.position.copy(impact).add(delta.multiply(axes));
      } else {
        // Legacy reviews did not store a blade path.
        blade.scale.set(1, 1, 1);
        const tilt = shots[c.shot]?.[4] ?? 0;
        const sign = d.side;
        blade.rotation.set(0, 0, -tilt * sign);
        const swing = offset * (c.shot.includes("defence") ? 2 : 9);
        const gap = c.miss && c.rim <= 0.036 ? Math.sign(c.late) * 0.16 : 0;
        blade.position.set(
          c.faceX * sign,
          c.faceH,
          impact.z - 0.059 + swing - gap,
        );
        const t = c.ball.time + offset;
        if (c.miss || offset <= 0) ball.position.copy(point(d, t));
        else
          ball.position
            .copy(impact)
            .addScaledVector(
              vec(
                Math.sin(c.angle) * sign,
                Math.sin(c.elevation),
                Math.cos(c.angle),
              ),
              offset * c.exitSpeed,
            );
      }
      const target = impact.clone().lerp(blade.position, 0.16);
      camera.position
        .copy(target)
        .add(other ? vec(0.98, 0.16, 0.29) : vec(0.13, 0.12, 0.93));
      camera.lookAt(target);
    }
    camera.up.set(0, 1, 0);
    keeperArm.visible = glove.visible;
    arm.visible = wrist.visible = blade.visible;
    if (blade.visible) {
      const grip = blade.localToWorld(vec(0, 0.62, 0));
      const elbow = grip
        .clone()
        .add(
          checking ? vec(0.02, 0.235, 0.29) : vec(-0.24 * d.side, 0.25, -0.12),
        );
      limb(wrist, grip, elbow);
      limb(
        arm,
        elbow,
        checking
          ? runner!.position.clone().add(vec(-0.15, 0.98, 0))
          : elbow.clone().add(vec(-0.23 * d.side, 0.24, -0.12)),
      );
    }
    camera.updateProjectionMatrix();
    renderer.setViewport(0, 0, w, h);
    renderer.clear();
    renderer.render(scene, camera);
    if (verdict !== undefined) {
      const age = (ms - keyFrame[mode]) / 1000;
      ump.poseAt(
        age < 0 ? "REFER" : verdict ? "WICKET" : "NOT_OUT",
        age < 0 ? Math.min(1.17, ms / 1000) : age,
      );
      const size = Math.round(Math.min(w * 0.19, h * 0.39));
      renderer.setScissorTest(true);
      renderer.setScissor(w - size - 8, 8, size, size);
      renderer.setViewport(w - size - 8, 8, size, size);
      renderer.clear();
      renderer.render(booth, close);
      renderer.setScissorTest(false);
    }
  }
  function dispose() {
    disposed = true;
    const materials = new Set<T.Material>(),
      geos = new Set<T.BufferGeometry>(),
      textures = new Set<T.Texture>();
    scene.traverse((obj) => {
      if (obj instanceof T.Mesh) {
        geos.add(obj.geometry);
        materials.add(obj.material);
      }
    });
    materials.forEach((m) => {
      for (const v of Object.values(m))
        if (v instanceof T.Texture) textures.add(v);
      m.dispose();
    });
    textures.forEach((t) => t.dispose());
    geos.forEach((g) => g.dispose());
    ump.dispose();
    light.shadow.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
  return { draw, dispose };
}
