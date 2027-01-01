import {
  fieldPose,
  planField,
  returnBall,
  runnerPose,
  keeperPose,
} from "./fieldMotion";
import { flightRotation, rotateSpin } from "./aerodynamics";
import {
  bowlingPose,
  bowlingRoot,
  seamFrame,
  type Action,
} from "./bowlingMotion";
import {
  atDepth,
  sample,
  shotSample,
  shotRotation,
  travelAt,
  type Path,
  type Delivery,
} from "./physics";
import { ballAt, clamp, type Live } from "./live";
import { type Point } from "./field";
import * as T from "three";
import { groundShadows } from "./shadows";
import { safeStorage } from "./storage";
import { sunlight, lighting, tuneShadows } from "./lighting";
import { wickets, turf, particles } from "./pitch";
import { cricketBall, sharpen } from "./textures";
import { vec, mesh, mat, pi, basic, random, batch } from "./world";
import { stadium } from "./stadium";
import { enamel } from "./materials";
import { athlete, distantPlayers, setTeamMaterials } from "./player";
import { setKitThemes } from "./kit";
import { TEAMS, type TeamConfig } from "./teams";
import { faces } from "./faces";
import type { Highlights, HighlightFrame } from "./highlights";
import { directHighlight } from "./replayCamera";
import { createCelebration, type Victory } from "./victory";
import { wicketTime } from "./physics";
import { deliveryZ, STUMP_Z } from "./crease";
import { runUpMs, flightMsFor } from "./tempo";
import { fireworks, type FireworkKind } from "./fireworks";
import { createUmpires, type UmpireSignal } from "./umpires";
import {
  clampBatterOffset,
  lengthZone,
  targetToWorld,
  worldToTarget,
} from "./crease";

let activePyro: ReturnType<typeof fireworks> | null = null;
let activeUmpires: ReturnType<typeof createUmpires> | null = null;
export function triggerFireworks(
  kind: FireworkKind,
  primaryHex?: string,
  secondaryHex?: string,
) {
  activePyro?.trigger(kind, primaryHex, secondaryHex);
}
export function clearFireworks() {
  activePyro?.clear();
}
export function signalUmpire(kind: UmpireSignal) {
  activeUmpires?.signal(kind);
}

export const motion = {
  paused: false,
  victory: null as Victory | null,
  strikerName: "",
  partnerName: "",
  view: 1,
  night: false,
  userTeam: TEAMS[0] as TeamConfig,
  aiTeam: TEAMS[1] as TeamConfig,
  team: "Gemini Kings",
  runs: 0,
  w: 0,
  overs: "0.0",
  closeUp: false,
  defenders: [] as string[],
  path: null as Path | null,
  bowled: false,
  stumping: 0,
  appeal: false,
  pad: false,
  charge: false,
  round: false,
  bat: true,
  delivery: null as Delivery | null,
  action: { style: "Fast", arm: 1, variation: 0 } as Action,
  preview: null as Delivery | null,
  freezeRelease: false,
  inspectSeam: false,
  progress: 0,
  surface: 0,
  patches: [] as number[],
  contact: null as import("./contact").Contact | null,
  inPlay: false,
  follow: 0,
  swingAt: -1,
  effort: 75,
  battingMode: 0,
  shot: "",
  live: null as Live | null,
  points: [] as Point[],
  sign: 1,
  x: 0,
  y: 0,
  targetLine: 0,
  targetLength: 4.8,
  showTarget: false,
  onPickTarget: null as ((line: number, length: number) => void) | null,
  t: -1,
  hit: -1,
  dx: 0,
  dy: 0,
  loft: false,
  line: 0,
  spin: false,
};

const ease = (n: number) => clamp(n) ** 2 * (3 - 2 * clamp(n));
export function startGround(
  parent: HTMLDivElement,
  highlights: Highlights,
  onReady?: () => void,
) {
  let m = motion;
  let clip: HighlightFrame | undefined;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgl2", {
    antialias: true,
    powerPreference: "high-performance",
  });
  if (!context) {
    parent.textContent =
      "3D requires WebGL 2. Enable hardware acceleration in your browser and reload.";
    return {
      destroy(_: boolean) {
        parent.textContent = "";
      },
    };
  }
  const renderer = new T.WebGLRenderer({
    canvas,
    context,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  const lowPower =
    safeStorage.getItem("ct-shadows") === "projected" ||
    renderer.capabilities.maxTextureSize < 4096;
  renderer.shadowMap.enabled = !lowPower;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  parent.append(canvas);
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(39, 1.6, 0.12, 430);
  // Hidden full rigs are represented by the instance pools. Updating the
  // visible roots once also avoids repeating bone work on each probe face.
  scene.matrixWorldAutoUpdate = false;
  const lights = lighting(scene, renderer);
  const stands = stadium(scene);
  const scenery = scene.children.filter((obj) => !(obj instanceof T.Light));
  const pyro = fireworks(scene);
  activePyro = pyro;
  const umpires = createUmpires(scene);
  activeUmpires = umpires;

  // 3D Bowling Pitch Target Locator Marker
  const pitchTargetGroup = new T.Group();
  const targetOuterMat = new T.MeshBasicMaterial({
    color: "#38bdf8",
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const targetInnerMat = new T.MeshBasicMaterial({
    color: "#ffffff",
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  const targetOuter = mesh(
    pitchTargetGroup,
    new T.RingGeometry(0.24, 0.34, 32),
    targetOuterMat,
  );
  targetOuter.rotation.x = -pi / 2;
  const targetDot = mesh(
    pitchTargetGroup,
    new T.CircleGeometry(0.08, 20),
    targetInnerMat,
  );
  targetDot.rotation.x = -pi / 2;
  pitchTargetGroup.position.set(0, 0.036, 5.2);
  pitchTargetGroup.visible = false;
  pitchTargetGroup.renderOrder = 5;
  scene.add(pitchTargetGroup);

  const raycaster = new T.Raycaster();
  const groundPlane = new T.Plane(new T.Vector3(0, 1, 0), -0.01);
  const pointerNdc = new T.Vector2();
  const hitPoint = new T.Vector3();
  let draggingTarget = false;

  function pickPitchFromEvent(e: PointerEvent) {
    if (!m.showTarget || m.closeUp || m.bat || m.t >= 0) return false;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    if (!raycaster.ray.intersectPlane(groundPlane, hitPoint)) return false;
    // Ignore taps far outside the bowling strip
    if (hitPoint.z < 0.2 || hitPoint.z > 9.6 || Math.abs(hitPoint.x) > 2.2) {
      return false;
    }
    const picked = worldToTarget(hitPoint.x, hitPoint.z, m.sign);
    m.targetLine = picked.line;
    m.targetLength = picked.length;
    m.onPickTarget?.(picked.line, picked.length);
    dirty = true;
    return true;
  }

  function onCanvasPointerDown(e: PointerEvent) {
    if (pickPitchFromEvent(e)) {
      draggingTarget = true;
      canvas.setPointerCapture(e.pointerId);
    }
  }
  function onCanvasPointerMove(e: PointerEvent) {
    if (draggingTarget) pickPitchFromEvent(e);
  }
  function onCanvasPointerUp() {
    draggingTarget = false;
  }
  canvas.addEventListener("pointerdown", onCanvasPointerDown);
  canvas.addEventListener("pointermove", onCanvasPointerMove);
  canvas.addEventListener("pointerup", onCanvasPointerUp);
  canvas.addEventListener("pointercancel", onCanvasPointerUp);
  const panorama = new T.WebGLRenderTarget(1, 1, {
    samples: 2,
    type: T.HalfFloatType,
  });
  let savedView = "",
    lastPanorama = -Infinity,
    warmBall = true;
  const bails: T.Mesh[] = [];
  const wear = turf(scene, () => invalidate()),
    wicket = wickets(scene, bails),
    dust = particles(scene);
  const target = new T.WebGLCubeRenderTarget(64, {
    type: renderer.extensions.has("EXT_color_buffer_float")
      ? T.HalfFloatType
      : T.UnsignedByteType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  });
  const backdrop = new T.WebGLRenderTarget(288, 176, {
    samples: 2,
    type: target.texture.type,
  });
  const probe = new T.CubeCamera(0.12, 420, target);
  const helmets = [
    enamel("#991e0e", target.texture),
    enamel("#062a78", target.texture),
  ];
  // The broadcast view can hide every high-detail head until the first
  // chase. Upload both scan textures as soon as their images are ready.
  let disposed = false;
  const scans = faces((texture) => {
    if (disposed) return;
    if (texture) renderer.initTexture(texture);
    invalidate();
  });
  const players = Array.from({ length: 13 }, (_, i) =>
    athlete(
      scene,
      i,
      i < 2,
      helmets,
      scans,
      renderer.capabilities.maxVertexTextures > 0,
    ),
  );
  const simplify = distantPlayers(scene, players);
  const [striker, partner, ...fielders] = players;
  const celebration = createCelebration(scene);
  const bowler = fielders[10];
  const { ball, thread, stitches } = cricketBall(scene);
  // The ball has its own height-dependent projection every rendered frame.
  const updateContacts = groundShadows(
    scene,
    players,
    umpires.groups,
    ball,
    bails,
  );
  const rings = ["#cbff47", "#37eaff", "#ffffff"].map((c, i) => {
    const r = mesh(
      scene,
      new T.RingGeometry(i === 2 ? 0.43 : 0.89, i === 2 ? 0.54 : 1, 40),
      basic(c),
    );
    r.rotation.x = -pi / 2;
    return r;
  });
  const materials = new Set<T.Material>();
  for (const blue of [true, false]) {
    players.forEach((p) => p.dress(blue, ""));
    scene.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.Sprite)
        materials.add(o.material);
    });
  }
  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
  materials.forEach((m) => sharpen(m, maxAnisotropy));
  const csm = sunlight(scene, camera, materials, lowPower);
  let economical = lowPower,
    wasProjected = lowPower;
  let lastSize = "",
    probeNight: boolean | undefined,
    lastProbe = -Infinity,
    lastFrame = -Infinity,
    request = 0,
    dirty = true,
    previous = "",
    readyNotified = false;
  const invalidate = () => {
    dirty = true;
    savedView = "";
    warmBall = true;
    lastProbe = -Infinity;
  };
  // Switching the shot controls for the running bar changes CSS height.
  // Read the new aspect asynchronously and keep the existing MSAA buffers
  // through the camera cut. A layout read in the render loop stalls Chrome.
  let width = parent.clientWidth || 640,
    height = parent.clientHeight || 400;
  let bufferHeight = height;
  const resize = new ResizeObserver(([entry]) => {
    const w = Math.round(entry.contentRect.width),
      h = Math.round(entry.contentRect.height);
    if (!w || !h || (width === w && height === h)) return;
    if (w !== width || !motion.live) bufferHeight = h;
    width = w;
    height = h;
    dirty = true;
    savedView = "";
  });
  resize.observe(parent);
  canvas.addEventListener("webglcontextrestored", invalidate);
  let scale = 1,
    stableWindows = 0,
    lastCut = "",
    compiled = false,
    idleTime = 0,
    average = 16.67,
    samples = 0,
    deadline = 0;
  const chaseCamera = vec(),
    chaseTarget = vec();
  let chasing = false,
    delta = 0,
    frameId = 0,
    travel = 0;
  const initial = vec(),
    initialAim = vec();
  function view(fov: number) {
    const w = width,
      h = height;
    if (!m.live) bufferHeight = h;
    const key = w + "x" + h + ":" + fov + ":" + bufferHeight;
    if (key === lastSize) return;
    lastSize = key;
    camera.fov = fov;
    camera.aspect = w / h;
    // A lens change alone must not reallocate the multisample buffers.
    const ratio = Math.min(window.devicePixelRatio, 1.45, 1440 / w) * scale;
    if (
      canvas.width !== Math.floor(w * ratio) ||
      canvas.height !== Math.floor(bufferHeight * ratio)
    )
      renderer.setDrawingBufferSize(w, bufferHeight, ratio);
    camera.updateProjectionMatrix();
    if (!lowPower) csm.updateFrustums();
  }
  function field(live: Live) {
    ball.visible = true;
    const { ch, time: t, runs } = live;
    const {
      position: [bx, by],
      height,
    } = ballAt(ch, t, live.loft);
    const x = bx * m.sign,
      z = -by;
    // Ballistic heights are already in metres. Only legacy throw arcs
    // and the fallback flight path are in display units.
    const flight = t < ch.flight || ch.boundary;
    const y =
      height *
      (flight
        ? ch.path
          ? 1
          : 1 / 2.2
        : ch.caught || (ch.drop && t < ch.release)
          ? 1
          : 0.19);
    const size = 32 + Math.max(Math.abs(x) * 0.69, Math.abs(z) * 1.18, y * 1.5);
    const zoom = vec(
        x * 0.48,
        size,
        z * 0.48 + size * (m.view === 1 ? -0.55 : 0.55),
      ),
      aim = vec(x * 0.48, 0, z * 0.48);
    if (!chasing) {
      initial.copy(camera.position);
      camera.getWorldDirection(initialAim).multiplyScalar(17).add(initial);
      travel = 0;
    }
    travel += delta;
    // Keep the current lens and its cached stadium for the first two
    // frames of contact while the fielders start moving.
    const hold = travel <= 35 && !clip && savedView !== "";
    if (!clip && !hold) view(48);
    const blend = chasing ? 1 - Math.exp(-delta * 0.012) : 1;
    chaseCamera.lerp(zoom, blend);
    chaseTarget.lerp(aim, blend);
    const cut = ease((travel - 35) / 315);
    camera.position.lerpVectors(initial, chaseCamera, cut);
    camera.lookAt(vec().lerpVectors(initialAim, chaseTarget, cut));
    chasing = true;
    ball.position.set(x, 0.043 + y, z);
    ball.scale.setScalar(0.0042 * size);
    rings[2].position.set(x, 0.055, z);
    rings[2].scale.setScalar(size / 46);
    rings[2].visible = true;
    const time = t + (live.settle ?? 0);
    const routes = planField(ch, m.sign);
    ch.points.forEach((_, i) => {
      const player = fielders[i],
        r = routes[i];
      if (!r.primary && !r.relay && !r.receiver && r.length < 0.01) {
        player.group.position.copy(r.from);
        player.group.rotation.set(0, r.initial, 0);
        player.pose(0, 0.14);
        return;
      }
      const a = fieldPose(ch, i, time, m.sign);
      player.fieldAction(a);
      if (r.primary || r.relay) {
        const ring = rings[r.primary ? 0 : 1];
        ring.visible = true;
        ring.position.set(a.root.x, 0.045, a.root.z);
      }
      if (r.dive) dust(a.root.x, a.root.z, time - ch.pickup + 0.08, true);
      const held =
        !ch.boundary &&
        time >= r.event &&
        time < r.release &&
        (r.primary || r.relay) &&
        (!r.primary || !ch.drop || time >= r.event + 0.58);
      if (held) player.inHands(ball.position, a.hold);
    });
    if (
      !ch.boundary &&
      !ch.caught &&
      time >= ch.release &&
      (!ch.relay || time < ch.relay.receive || time >= ch.relay.release)
    ) {
      ball.position.copy(returnBall(ch, time, m.sign));
    }
    rings[2].position.set(ball.position.x, 0.055, ball.position.z);
    if (
      !ch.caught &&
      !ch.boundary &&
      time >= ch.deadline &&
      (ch.arm.direct || runs.start < ch.deadline)
    )
      wicket(time - ch.deadline, -Math.sign(ch.arm.end[1]));
    const k = runs.progress(t);
    if (runs.completed === 0 && k === 0) {
      battingEnds(true);
      return;
    }
    const stance = clampBatterOffset(m.x, m.y, m.sign);
    const creaseZ = m.charge ? 8.47 : stance.worldZ;
    for (const side of [1, -1]) {
      const p = side === 1 ? striker : partner;
      const launch = runs.completed === 0 ? 1 - ease(k / 0.095) : 0;
      const a = runnerPose(
        time,
        k,
        side,
        runs.completed,
        m.sign,
        runs.duration,
        runs.lastHome,
        ch.caught || ch.boundary ? Infinity : ch.deadline,
        Math.sign(ch.arm.end[1]),
      );
      if (launch > 0)
        a.root.lerp(
          side === 1
            ? vec(stance.worldX, 0, creaseZ)
            : vec(
                (m.round ? 1.66 : -1.66) * (m.delivery?.action?.arm ?? 1),
                0,
                -9.32,
              ),
          launch,
        );
      p.group.scale.x = side === 1 ? m.sign : 1;
      p.fieldAction(
        a,
        launch > 0 && side === 1
          ? { motion: m, z: creaseZ, weight: launch }
          : undefined,
      );
    }
  }
  function battingEnds(playing: boolean) {
    const batterPos = clampBatterOffset(m.x, m.y, m.sign);
    const stride = m.charge && playing ? ease((m.progress - 0.05) / 0.8) : 0;
    striker.group.position.set(
      batterPos.worldX,
      0,
      m.charge && playing ? 9.34 - 0.87 * stride : batterPos.worldZ,
    );
    striker.group.rotation.set(0, 0, 0);
    striker.group.scale.x = m.sign;
    striker.pose(0, 0, 0, m);
    partner.group.position.set(
      (m.round ? 1.66 : -1.66) *
        (m.delivery && m.t >= 0 ? (m.delivery.action?.arm ?? 1) : m.action.arm),
      0,
      -9.32,
    );
    partner.group.rotation.set(0, pi, 0);
    partner.pose();
  }
  const heldBall = vec();
  let previewTime = 0,
    lastPreview = "";
  function delivery() {
    chasing = false;
    if (!clip) view(m.view === 0 ? 42 : m.view === 1 ? 32 : 29);
    if (m.view === 0) {
      camera.position.set(0.37 * m.sign, 2.27, 15.16);
      camera.lookAt(0, 1.13, 4.6);
    } else if (m.view === 1) {
      camera.position.set(m.round ? 2.45 : -2.45, 3.85, -24.1);
      camera.lookAt(0, 1.15, 3.5);
    } else {
      camera.position.set(35, 4.2, -1.85);
      camera.lookAt(0, 0.9, -1.85);
    }
    const d = m.delivery,
      playing = m.t >= 0 && d;
    const preview = !playing && m.closeUp && !m.bat ? m.preview : null;
    if (preview) {
      for (const p of players) p.group.visible = p === bowler;
      umpires.groups.forEach((g) => (g.visible = false));
    } else battingEnds(!!playing);
    if (!preview)
      m.points.forEach(([x, y], i) => {
        const f = fielders[i];
        f.group.position.set(x * m.sign, 0, -y);
        f.group.rotation.set(0, Math.atan2(x * m.sign, -y - 10), 0);
        f.group.visible = i !== 9 || m.view !== 0;
        if (i === 9) {
          if (!playing || !m.contact?.miss || m.bowled || m.pad || m.inPlay)
            f.fieldAction(
              keeperPose(
                x * m.sign,
                -y,
                playing ? m.progress : 0,
                vec(),
                -1,
                0,
                false,
              ),
            );
          return;
        }
        f.pose(
          0,
          0.14,
          0,
          undefined,
          0,
          undefined,
          undefined,
          undefined,
          undefined,
          false,
          playing ? m.progress : 0,
        );
      });
    const action = playing && d.action ? d.action : m.action;
    const previewKey = preview
      ? [action.style, action.variation, action.arm, m.round].join()
      : "";
    if (previewKey !== lastPreview) {
      previewTime = 0;
      lastPreview = previewKey;
    }
    if (preview)
      previewTime = m.freezeRelease
        ? 1.45 + 0.4245 / 0.19
        : (previewTime + delta * 0.001) % 5.25;
    // Slow the gather and release for inspection. Never advance the match.
    const clock = playing
      ? m.progress * (flightMsFor(d.seconds) + 115) * 0.001
      : preview && m.freezeRelease
        ? 0
        : preview
          ? previewTime < 1.45
            ? -1.251 + previewTime * 0.57
            : previewTime < 4.35
              ? -0.4245 + (previewTime - 1.45) * 0.19
              : 0.1265 + (previewTime - 4.35) * 0.7
          : -runUpMs(m.bat) * 0.001;
    const pose = bowlingPose(action, clock, m.bat);
    const lane = playing
      ? d.releaseX * d.side
      : (m.round ? -1.11 : 0.49) * action.arm;
    bowler.group.position.copy(bowlingRoot(action, pose, lane));
    bowler.group.rotation.set(0, pi, 0);
    bowler.bowl(pose, heldBall);
    if (preview) {
      view(32);
      const root = bowler.group.position;
      camera.position.set(root.x - 3.88 * action.arm, 1.31, root.z + 2.24);
      camera.lookAt(root.x, 1.11, root.z + 0.23);
      if (m.freezeRelease) {
        camera.position.copy(heldBall).add(vec(-1.62 * action.arm, 0.12, 1.39));
        camera.lookAt(
          heldBall.x + 0.14 * action.arm,
          heldBall.y - 0.35,
          heldBall.z,
        );
      }
      ball.visible = clock < 0.16;
      ball.scale.setScalar(0.036);
      const elapsed =
        (Math.max(0, clock) * preview.seconds) /
        (flightMsFor(preview.seconds) * 0.001 + 0.115);
      if (pose.held) ball.position.copy(heldBall);
      else {
        const p = sample(preview, elapsed);
        ball.position.set(p.x * preview.side, p.height + 0.043, deliveryZ(p.z));
      }
      if (!pose.held && preview.flight)
        flightRotation(preview.flight, elapsed, preview.side, ball.quaternion);
      else seamFrame(action, pose, elapsed, ball.quaternion);
      if (m.freezeRelease && m.inspectSeam) {
        // Sight along the seam with a slight offset to show its height.
        // Rotate the camera only, keeping the real wrist and spin axis.
        const axis = vec(0, 1, 0).applyQuaternion(ball.quaternion);
        const eye = vec(0, 0.65, 1).projectOnPlane(axis).normalize();
        eye.addScaledVector(axis, -0.22 * action.arm).setLength(0.38);
        view(20);
        camera.position.copy(ball.position).add(eye);
        camera.lookAt(ball.position);
      }
      return;
    }
    if (m.closeUp && !playing) {
      view(31);
      const focus = m.bat ? striker : bowler;
      const centre = focus.group.position.clone().add(focus.head.position);
      if (m.bat) centre.x += focus.head.position.x * (m.sign - 1);
      camera.position
        .copy(centre)
        .add(vec(m.bat ? 0.44 * m.sign : -0.45, -0.033, m.bat ? -1.03 : 1.06));
      camera.lookAt(centre.add(vec(0, -0.143, 0)));
    }
    ball.visible = !!playing || !m.bat;
    if (!playing) {
      if (ball.visible) {
        ball.position.copy(heldBall);
        ball.scale.setScalar(0.036);
        seamFrame(action, pose, 0, ball.quaternion);
      }
      return;
    }
    const contact =
      m.contact?.ball ??
      atDepth(
        d,
        (m.charge ? 1.04 : (-m.y * 0.52) / 6) +
          (m.shot === "Late cut" ? -0.3 : 0),
      );
    const offset = m.follow - (m.contact?.impactAt ?? 0.115);
    const time = m.contact?.rate
      ? Math.max(0, contact.time + Math.min(0, offset) * m.contact.rate)
      : clamp(m.progress) * contact.time;
    const p = sample(d, time),
      dt = Math.max(0, offset);
    const take =
      m.contact?.miss && !m.bowled && !m.pad && !m.inPlay && m.points[9];
    if (take) {
      const [kx, ky] = take;
      const plane = atDepth(d, -1.55);
      const start = deliveryZ(plane.z);
      const end = -ky - 0.43;
      const extra = Math.max(0, (end - start) / (d.outgoing * 1.03));
      const gather = plane.time - contact.time + extra;
      const before = sample(d, plane.time - 0.01);
      // Extend the last delivery sample to a keeper standing back.
      const carry = (sec: number) =>
        vec(
          (plane.x + 100 * sec * (plane.x - before.x)) * m.sign,
          Math.max(
            0.08,
            0.043 +
              plane.height +
              100 * sec * (plane.height - before.height) -
              4.905 * sec * sec,
          ),
          start + sec * d.outgoing * 1.03,
        );
      const target = carry(extra);
      const keeper = fielders[9];
      const a = keeperPose(
        kx * m.sign,
        -ky,
        m.progress,
        target,
        offset - gather,
        m.stumping,
        m.appeal,
      );
      keeper.fieldAction(a);
      if (dt >= gather && Math.abs(target.x - kx * m.sign) < 2.15) {
        keeper.inHands(ball.position, a.hold);
      } else if (contact.time + dt > plane.time)
        ball.position.copy(carry(contact.time + dt - plane.time));
      else if (dt > 0) {
        const next = sample(d, contact.time + dt);
        ball.position.set(
          next.x * m.sign,
          next.height + 0.043,
          deliveryZ(next.z),
        );
      }
      if (m.stumping && m.appeal && offset > gather + m.stumping)
        wicket(offset - gather - m.stumping, 1);
    }
    if (!take || !dt)
      ball.position.set(p.x * m.sign, p.height + 0.043, deliveryZ(p.z));
    const breakAt = m.bowled ? wicketTime(d, contact.time) : Infinity;
    if (!pose.held && d.flight)
      flightRotation(d.flight, time + dt, d.side, ball.quaternion);
    else seamFrame(action, pose, time, ball.quaternion);
    if (pose.held) {
      ball.position.copy(heldBall);
    } else if (dt > 0 && m.inPlay && m.path) {
      if (m.path.arc) {
        const {
          position: [x, y],
          height,
        } = shotSample(m.path, dt);
        ball.position.set(x * m.sign, height + 0.043, -y);
      } else {
        const path = travelAt(m.path, dt);
        const dx = m.dx / 9,
          dz = -m.dy / 6,
          v = Math.max(0.001, Math.hypot(dx, dz));
        ball.position.add(
          vec(
            (dx / v) * path.distance,
            path.height - p.height,
            (dz / v) * path.distance,
          ),
        );
      }
    } else if (dt > 0 && m.bowled) {
      const post = atDepth(d, -1.12),
        age = Math.max(0, m.follow - breakAt);
      ball.position.lerp(
        vec(post.x * m.sign, post.height + 0.043, STUMP_Z),
        clamp(dt / (breakAt - 0.115)),
      );
      ball.position.add(vec(age * 1.7, -age * age * 4.9, age * 1.2));
      ball.position.y = Math.max(0.05, ball.position.y);
    } else if (dt > 0 && m.pad) {
      ball.position.z -= Math.min(dt, 0.42) * 1.6;
      ball.position.y = Math.max(0.04, ball.position.y - 4.9 * dt * dt);
    } else if (dt > 0 && !take) {
      const next = sample(d, contact.time + dt);
      ball.position.set(
        next.x * m.sign,
        0.043 + next.height,
        deliveryZ(next.z),
      );
    }
    const landing = sample(d, d.bounceAt);
    const since = time - d.bounceAt + dt;
    const broke = m.follow >= breakAt;
    const impact = broke ? m.follow - breakAt : since;
    if (broke) dust(0, STUMP_Z, impact);
    else dust(landing.x * m.sign, deliveryZ(landing.z), since);
    if (impact > 0 && impact < 0.17) {
      const shake = Math.exp(-impact * 24) * (broke ? 0.006 : 0.0019);
      camera.rotation.x += shake * Math.sin(143 * impact);
      camera.rotation.y += shake * 0.65 * Math.sin(111 * impact);
    }
    ball.scale.setScalar(
      0.036 +
        ease(time / 0.085) *
          ease((Math.abs(offset) - 0.018) / 0.085) *
          Math.max(
            0,
            camera.position.distanceTo(ball.position) * 0.005 - 0.036,
          ),
    );
  }

  // Keep presentation paced by the display, independently of the match clock.
  const schedule = window.requestAnimationFrame.bind(window);
  const cancel = window.cancelAnimationFrame.bind(window);
  function frame(now: number) {
    request = schedule(frame);
    if (motion.paused) return;
    clip = highlights.frame(performance.now());
    m = clip?.motion ?? motion;
    const victory = !clip && m.victory;
    const state = [
      victory ? now : "",
      clip?.cut,
      clip?.fraction,
      m.t,
      m.live?.time,
      m.live?.settle,
      m.x,
      m.y,
      m.action.style,
      m.action.arm,
      m.action.variation,
      m.freezeRelease,
      m.inspectSeam,
      m.targetLine,
      m.targetLength,
      m.showTarget,
      m.round,
      m.sign,
      m.strikerName,
      m.partnerName,
      m.bat,
      m.surface,
      m.view,
      m.closeUp,
      m.night,
      m.runs,
      m.w,
      m.overs,
      ...m.defenders,
      ...m.patches,
      ...m.points,
    ].join();
    const pyroActive = pyro.isActive();
    const umpireActive = umpires.isSignaling();
    if (
      !dirty &&
      !pyroActive &&
      !umpireActive &&
      (!m.showTarget || m.closeUp) &&
      state === previous &&
      (m.t >= 0 ||
        (m.preview && m.freezeRelease) ||
        now - lastFrame < (m.preview ? 16 : m.closeUp ? 46 : 40))
    )
      return;
    delta = Math.min(100, Math.max(0, now - lastFrame));
    if (
      !dirty &&
      !pyroActive &&
      !umpireActive &&
      (m.t >= 0 || m.preview) &&
      now < deadline - 0.8 &&
      now >= lastFrame
    )
      return;
    deadline = Math.max(now, Math.min(now + 1000 / 60, deadline + 1000 / 60));
    pyro.update(delta * 0.001);
    umpires.update(delta * 0.001, m.sign);

    // Update glowing 3D pitch target locator
    const showRing = m.showTarget && !m.bat && m.t < 0 && !m.closeUp;
    pitchTargetGroup.visible = showRing;
    if (showRing) {
      const world = targetToWorld(m.targetLine, m.targetLength, m.sign);
      pitchTargetGroup.position.set(world.x, 0.036, world.z);
      const pulse = 1 + 0.14 * Math.sin(now * 0.008);
      targetOuter.scale.setScalar(pulse);
      const zColor = lengthZone(m.targetLength).color;
      targetOuterMat.color.set(zColor);
    }
    const cutKey = victory
      ? "victory"
      : (clip?.cut ??
        (m.live ? "chase" : m.closeUp && m.t < 0 ? "portrait" : "pitch"));
    const cutChanged = lastCut !== cutKey;
    const goingWide = cutKey === "chase" && lastCut === "pitch";
    lastCut = cutKey;
    if (cutChanged) {
      samples = 0;
      average = 16.67;
      stableWindows = 0;
    }
    if (m.t >= 0 && delta < 96 && !cutChanged) {
      average = 0.87 * average + 0.13 * delta;
      // A resize allocates a new multisample buffer. Avoid resizing around
      // impact, and require sustained headroom before raising resolution.
      if (++samples >= 32 && (m.live || m.progress < 0)) {
        stableWindows = average < 16.85 ? stableWindows + 1 : 0;
        if (average > 19.4) economical = true;
        else if (!lowPower && stableWindows >= 4 && scale === 1)
          economical = false;
        const next =
          average > 18.5
            ? Math.max(0.62, scale - 0.125)
            : stableWindows >= 4
              ? Math.min(1, scale + 0.0625)
              : scale;
        if (next !== scale) {
          stableWindows = 0;
          scale = next;
          lastSize = "";
        }
        samples = 0;
      }
    }
    lastFrame = now;
    frameId++;
    if (!clip && m.t < 0) idleTime += delta * 0.001;
    if (probeNight !== m.night) {
      probeNight = m.night;
      invalidate();
      ball.material.color.set(m.night ? "#fffdf4" : "#b60922");
      thread.color.set(m.night ? "#394059" : "#fff1cc");
      ball.material.emissive.set(m.night ? "#545c71" : "#370002");
    }
    lights.set(m.night, csm);
    const board = clip?.cut === "celebrate" ? motion : m;
    stands(
      m.night,
      now * 0.001,
      board.team,
      board.runs,
      board.w,
      board.overs,
      board.strikerName,
    );
    previous = state;
    dirty = false;
    wear(m.surface, m.patches, m.night);
    setKitThemes(m.userTeam, m.aiTeam);
    setTeamMaterials(
      m.userTeam.colors.mid,
      m.userTeam.colors.deep,
      m.aiTeam.colors.mid,
      m.aiTeam.colors.deep,
    );
    helmets[1].color.set(m.userTeam.colors.helmet);
    helmets[0].color.set(m.aiTeam.colors.helmet);
    wicket(
      m.t >= 0 && m.bowled && m.contact && m.delivery
        ? Math.max(0, m.follow - wicketTime(m.delivery, m.contact.ball.time))
        : 0,
    );
    dust(0, 0, 0);
    rings.forEach((r) => (r.visible = false));
    celebration.root.visible = !!victory;
    // Live poses advance on the delivery timeline. Replays are random-access.
    for (const player of players)
      player.sampleAt(m.t >= 0 ? m.follow : idleTime, !!clip || !compiled);
    umpires.groups.forEach((g) => (g.visible = !victory));
    if (victory) {
      view(33);
      ball.visible = striker.group.visible = partner.group.visible = false;
      celebration.pose(victory, performance.now(), camera, fielders);
      chasing = false;
      savedView = "";
    } else {
      players.forEach((p, i) => {
        p.group.visible = true;
        p.dress(
          i < 2 ? m.bat : !m.bat,
          i === 0
            ? m.strikerName
            : i === 1
              ? m.partnerName
              : (m.defenders[i - 2] ?? ""),
          i === 0 && m.sign === -1,
        );
      });
      if (m.live) field(m.live);
      else delivery();
    }
    if (clip) {
      view(clip.cut === "contact" ? 34 : 36);
      rings.forEach((r) => (r.visible = false));
      directHighlight(clip, camera, ball, players, wicket);
      chasing = false;
    }
    const spin = m.contact?.collision?.spin;
    const elapsed = m.follow - (m.contact?.impactAt ?? 0.115);
    if (spin && elapsed >= 0) {
      const flight = m.delivery?.flight;
      if (flight)
        flightRotation(flight, m.contact!.ball.time, m.sign, ball.quaternion);
      else ball.quaternion.identity();
      const shotTime = m.live
        ? Math.min(m.live.time, m.live.ch.flight)
        : elapsed;
      if (m.path?.arc) shotRotation(m.path, shotTime, m.sign, ball.quaternion);
      else
        rotateSpin(
          ball.quaternion,
          spin,
          shotTime,
          flight?.air.damping ?? 0,
          m.sign,
        );
    } else if (m.live) ball.rotation.set(m.follow * 18, 0.6, m.follow * 7);
    const projected =
      lowPower || (!clip && !victory && !m.closeUp && (economical || !!m.live));
    const resetMaps = wasProjected && !projected;
    wasProjected = projected;
    updateContacts(csm.lightDirection, projected, m.night);
    // Keep the enlarged broadcast marker tangent to the turf. Its
    // shadow and all match physics use the original centre above.
    if (m.live && !clip)
      ball.position.y = Math.max(ball.position.y, ball.scale.x + 0.008);
    simplify(camera, victory ? !victory.user : m.bat, !!m.live && !clip);
    // Skip the thread batch when each row is well below a pixel.
    stitches.visible =
      warmBall || camera.position.distanceToSquared(ball.position) < 16;
    camera.updateMatrixWorld();
    if (!projected) csm.update();
    tuneShadows(csm, m.night, projected);
    for (const root of scene.children)
      if (root.visible) root.updateMatrixWorld();
    // Queue screen-space programs for every material before entering play.
    // The panorama and reflection passes use different render targets and
    // otherwise leave the first outfield camera cut compiling on demand.
    if (!compiled) {
      renderer.compile(scene, camera);
      // The cached pitch background normally draws stadium materials only
      // to a texture. Prime their screen variants before the first chase.
      const shadows = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      rings.forEach((r) => (r.visible = true));
      dust(0, 0, 0.05);
      renderer.render(scene, camera);
      dust(0, 0, 0);
      rings.forEach((r) => (r.visible = false));
      renderer.shadowMap.autoUpdate = shadows;
      compiled = true;
    }
    if (!victory && !m.live && lastProbe === -Infinity) {
      lastProbe = now;
      const a = striker.group.visible,
        b = partner.group.visible;
      striker.group.visible = partner.group.visible = false;
      probe.position.copy(striker.group.position).add(striker.head.position);
      renderer.shadowMap.autoUpdate = false;
      probe.update(renderer, scene);
      renderer.shadowMap.autoUpdate = true;
      striker.group.visible = a;
      partner.group.visible = b;
    }
    if (victory) {
      renderer.render(scene, camera);
    } else if (m.closeUp && m.t < 0) {
      // Portrait focus. Filter the distant stadium separately from the subject.
      const subject = (m.bat ? striker : bowler).group;
      subject.visible = false;
      const showBall = ball.visible;
      ball.visible = false;
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(backdrop);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      subject.visible = true;
      ball.visible = showBall;
      const hidden = scene.children.filter(
        (o) =>
          o !== subject && o !== ball && !(o instanceof T.Light) && o.visible,
      );
      hidden.forEach((o) => (o.visible = false));
      scene.background = backdrop.texture;
      renderer.shadowMap.autoUpdate =
        !projected &&
        (resetMaps || cutChanged || warmBall || frameId % 2 === 0);
      renderer.render(scene, camera);
      renderer.shadowMap.autoUpdate = true;
      scene.background = null;
      hidden.forEach((o) => (o.visible = true));
    } else {
      // Reuse the stationary background during the delivery. The pitch, ball,
      // players, equipment and shadows remain live at the presentation rate.
      const key = [
        m.view,
        m.round,
        m.sign,
        m.night,
        m.team,
        m.runs,
        m.w,
        m.overs,
        m.strikerName,
        width,
        height,
      ].join();
      const warmup = !clip && !m.live && savedView !== key;
      if (
        !clip &&
        !m.live &&
        (warmup || (m.t < 0 && now - lastPanorama > 250))
      ) {
        const hidden = scene.children.filter(
          (o) => o.visible && !scenery.includes(o) && !(o instanceof T.Light),
        );
        hidden.forEach((o) => (o.visible = false));
        panorama.setSize(canvas.width, canvas.height);
        renderer.setRenderTarget(panorama);
        renderer.shadowMap.autoUpdate = false;
        renderer.render(scene, camera);
        renderer.setRenderTarget(null);
        hidden.forEach((o) => (o.visible = true));
        savedView = key;
        lastPanorama = now;
      }
      const cached = !clip && (!m.live || (travel <= 35 && savedView !== ""));
      const visible = cached ? scenery.filter((o) => o.visible) : [];
      if (cached) {
        visible.forEach((o) => (o.visible = false));
        scene.background = panorama.texture;
      }
      // The broadcast camera needs the crease and bowler cascades.
      // Chase silhouettes track every joint in one batch without a depth pass.
      const refreshAll = resetMaps || warmup || (cutChanged && !goingWide);
      const fixed = cached && m.view < 2;
      const cascade = fixed ? (frameId >> 1) % 2 : frameId % 3;
      for (let i = 0; i < csm.lights.length; i++) {
        csm.lights[i].shadow.autoUpdate = refreshAll || i === cascade;
      }
      // Reuse depth while the controls switch at the start of the run-up
      // and just before the follow-through hands over to the chase camera.
      // The ball and foot projections still follow the live pose each frame.
      const switching =
        !clip && m.t >= 0 && (m.t < 0.022 || (m.inPlay && elapsed > 0.22));
      renderer.shadowMap.autoUpdate =
        !projected &&
        (refreshAll || (!switching && (!fixed || frameId % 2 === 0)));
      // Actually submit the leather and seam shaders before the timer
      // starts. compile() alone can defer driver work to the first draw.
      const prime = warmBall && !ball.visible;
      if (prime) {
        ball.visible = true;
        ball.position.set(0, -0.12, 0);
        ball.scale.setScalar(0.001);
        ball.updateMatrixWorld();
      }
      renderer.render(scene, camera);
      if (prime) {
        ball.visible = false;
      }
      warmBall = false;
      for (const light of csm.lights) light.shadow.autoUpdate = true;
      if (cached) {
        visible.forEach((o) => (o.visible = true));
        scene.background = null;
      }
      renderer.shadowMap.autoUpdate = true;
    }
    if (!readyNotified) {
      readyNotified = true;
      onReady?.();
    }
  }
  request = schedule(frame);
  return {
    destroy(_: boolean) {
      disposed = true;
      cancel(request);
      resize.disconnect();
      canvas.removeEventListener("webglcontextrestored", invalidate);
      csm.lights.forEach((l) => l.shadow.dispose());
      csm.remove();
      csm.dispose();
      players.forEach((p) => p.rig.skeleton.dispose());
      const geometry = new Set<T.BufferGeometry>();
      scene.traverse((o) => {
        if (o instanceof T.Mesh) geometry.add(o.geometry);
        if (o instanceof T.InstancedMesh) o.dispose();
      });
      geometry.forEach((g) => g.dispose());
      const textures = new Set<T.Texture>();
      materials.forEach((m) => {
        for (const value of [
          ...Object.values(m),
          m.userData.relief,
          ...(m.userData.lightmaps ?? []),
        ])
          if (value instanceof T.Texture && !value.isRenderTargetTexture)
            textures.add(value);
        m.dispose();
      });
      textures.forEach((t) => t.dispose());
      canvas.removeEventListener("pointerdown", onCanvasPointerDown);
      canvas.removeEventListener("pointermove", onCanvasPointerMove);
      canvas.removeEventListener("pointerup", onCanvasPointerUp);
      canvas.removeEventListener("pointercancel", onCanvasPointerUp);
      targetOuterMat.dispose();
      targetInnerMat.dispose();
      scene.remove(pitchTargetGroup);
      umpires.dispose();
      if (activeUmpires === umpires) activeUmpires = null;
      pyro.dispose();
      if (activePyro === pyro) activePyro = null;
      lights.dispose();
      target.dispose();
      backdrop.dispose();
      panorama.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
