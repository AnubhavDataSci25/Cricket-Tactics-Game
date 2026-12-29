import { atDepth, sample, travelAt, type Path, type Delivery } from "./physics";
import { ballAt, mix, dist, clamp, type Live } from "./live";
import { sprint, reaction, type Point } from "./field";
import * as T from "three";
import { sunlight, lighting, contacts } from "./lighting";
import { wickets, turf, particles } from "./pitch";
import { leather, sharpen } from "./textures";
import { vec, mesh, mat, ballGeo, pi, basic, random, batch } from "./world";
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
  pad: false,
  charge: false,
  round: false,
  bat: true,
  delivery: null as Delivery | null,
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
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  parent.append(canvas);
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(39, 1.6, 0.12, 430);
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
    if (!m.showTarget || m.bat || m.t >= 0) return false;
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
    samples: 4,
    type: T.HalfFloatType,
  });
  let savedView = "",
    lastPanorama = -Infinity;
  const wear = turf(scene, () => invalidate()),
    wicket = wickets(scene),
    dust = particles(scene);
  const target = new T.WebGLCubeRenderTarget(64);
  const backdrop = new T.WebGLRenderTarget(128, 80, { samples: 4 });
  const probe = new T.CubeCamera(0.12, 420, target);
  const helmets = [
    enamel("#991e0e", target.texture),
    enamel("#062a78", target.texture),
  ];
  const scans = faces(() => invalidate());
  const players = Array.from({ length: 13 }, (_, i) =>
    athlete(scene, i, i < 2, helmets, scans),
  );
  const simplify = distantPlayers(scene, players);
  const [striker, partner, ...fielders] = players;
  const celebration = createCelebration(scene);
  const bowler = fielders[10];
  const ball = mesh(scene, ballGeo, leather());
  ball.castShadow = true;
  for (const offset of [-0.055, 0.055])
    mesh(
      ball,
      new T.TorusGeometry(1, 0.031, 5, 32),
      basic("#fff9cf"),
      0,
      offset,
      0,
    ).rotation.x = pi / 2;
  const updateContacts = contacts(
    scene,
    [...players.map((p) => p.group), ...umpires.groups],
    ball,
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
  const csm = sunlight(scene, camera, materials);
  let lastSize = "",
    lastProbe = -Infinity,
    lastFrame = -Infinity,
    request = 0,
    dirty = true,
    previous = "",
    readyNotified = false;
  const invalidate = () => {
    dirty = true;
    savedView = "";
    lastProbe = -Infinity;
  };
  const resize = new ResizeObserver(invalidate);
  resize.observe(parent);
  canvas.addEventListener("webglcontextrestored", invalidate);
  let scale = 1,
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
    const w = parent.clientWidth || 640,
      h = parent.clientHeight || 400,
      key = w + "x" + h + ":" + fov;
    if (key === lastSize) return;
    lastSize = key;
    camera.fov = fov;
    camera.aspect = w / h;
    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio, 1.45, 1440 / w) * scale,
    );
    renderer.setSize(w, h, false);
    camera.updateProjectionMatrix();
    csm.updateFrustums();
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
    const y = height * (t < ch.flight || ch.boundary ? 1 / 2.2 : 0.19);
    const size = 32 + Math.max(Math.abs(x) * 0.69, Math.abs(z) * 1.18, y * 1.5);
    if (!clip) view(48);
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
    const blend = chasing ? 1 - Math.exp(-delta * 0.012) : 1;
    chaseCamera.lerp(zoom, blend);
    chaseTarget.lerp(aim, blend);
    const cut = ease(travel / 350);
    camera.position.lerpVectors(initial, chaseCamera, cut);
    camera.lookAt(vec().lerpVectors(initialAim, chaseTarget, cut));
    chasing = true;
    ball.position.set(x, 0.12 + y, z);
    ball.scale.setScalar(0.007 * size);
    rings[2].position.set(x, 0.055, z);
    rings[2].scale.setScalar(size / 46);
    rings[2].visible = true;
    ch.points.forEach((p, i) => {
      const { group, pose } = fielders[i];
      const primary = i === ch.lead,
        relay = ch.relay,
        cut = relay?.i === i;
      const dest: Point = primary
        ? ch.point
        : cut
          ? relay.point
          : i === 9
            ? [0, -13]
            : i === 10
              ? [0, 12]
              : i === ch.backup
                ? mix(p, ch.point, 0.65)
                : p;
      const length = dist(p, dest),
        elapsed = Math.max(0, t - reaction(ch.players[i]));
      const dive = primary && ch.dive;
      const slide = dive
        ? ease((t - ch.pickup + 0.4) / 0.45) *
          (1 - ease((t - ch.pickup - 0.23) / 0.53))
        : 0;
      const fraction = clamp(
        (elapsed * sprint(ch.players[i]) +
          (dive ? ease((t - ch.pickup + 0.34) / 0.38) * 2 : 0)) /
          Math.max(0.01, length),
      );
      const [u, v] = mix(p, dest, fraction);
      const receive = primary
        ? ch.pickup
        : cut
          ? relay.receive
          : (i === 9 && ch.arm.end[1] < 0) || (i === 10 && ch.arm.end[1] > 0)
            ? ch.arrival
            : Infinity;
      const release = primary ? ch.release : cut ? relay.release : Infinity;
      const bend = (1 - clamp(Math.abs(t - receive) / 0.34)) * (1 - slide);
      const cast =
        ch.boundary || ch.caught ? 0 : 1 - ease(Math.abs(t - release) / 0.32);
      const aim = primary && relay ? relay.point : ch.arm.end;
      const [dx, dy] =
        t < release - 0.28 && length > 0.01
          ? [dest[0] - p[0], dest[1] - p[1]]
          : [aim[0] - u, aim[1] - v];
      group.position.set(u * m.sign, slide * 0.32, -v);
      group.rotation.set(-slide * 1.49, Math.atan2(-m.sign * dx, dy), 0, "YXZ");
      if (primary || cut) {
        const ring = rings[primary ? 0 : 1];
        ring.visible = true;
        ring.position.set(u * m.sign, 0.045, -v);
      }
      if (dive) dust(u * m.sign, -v, t - ch.pickup + 0.08, true);
      pose(
        fraction > 0 && fraction < 1
          ? Math.sin(elapsed * 17 + i) * (1 - slide)
          : 0,
        bend,
        cast,
        undefined,
        slide,
        undefined,
        fraction > 0 && fraction < 1 ? elapsed + i * 0.16 : undefined,
        ch.boundary || ch.caught ? undefined : t - release,
        t - receive,
        !!cut || ch.caught || !primary,
      );
    });
    const k = runs.progress(t),
      run = k > 0 && k < 1 ? Math.sin(t * 17) : 0;
    const end = runs.completed % 2 ? -1 : 1;
    for (const side of [1, -1]) {
      const p = side === 1 ? striker : partner;
      p.group.position.set(
        -side * 0.85 * m.sign,
        0,
        side * end * (1 - 2 * k) * 9.5,
      );
      p.group.rotation.y = side * end === 1 ? 0 : pi;
      p.pose(
        side * run,
        0,
        0,
        undefined,
        0,
        undefined,
        k > 0 && k < 1 ? t + (side < 0 ? 0.32 : 0) : undefined,
      );
    }
  }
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
    const batterPos = clampBatterOffset(m.x, m.y, m.sign);
    const stride = m.charge && playing ? ease((m.progress - 0.05) / 0.8) : 0;
    striker.group.position.set(
      batterPos.worldX,
      0,
      m.charge && playing ? 9.34 - 0.87 * stride : batterPos.worldZ,
    );
    striker.group.rotation.y = 0;
    striker.group.scale.x = m.sign;
    striker.pose(0, 0, 0, m);
    partner.group.position.set(m.round ? 1.66 : -1.66, 0, -9.32);
    partner.group.rotation.y = pi;
    partner.pose();
    m.points.forEach(([x, y], i) => {
      const f = fielders[i];
      f.group.position.set(x * m.sign, 0, -y);
      f.group.rotation.set(0, Math.atan2(x * m.sign, -y - 10), 0);
      f.group.visible = i !== 9 || m.view !== 0;
      f.pose(
        0,
        i === 9 ? 0.74 : 0.14,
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
    const run = playing
      ? clamp(
          1 + (m.progress * (flightMsFor(d.seconds) + 115)) / runUpMs(m.bat),
        )
      : 0;
    bowler.group.position.set(
      m.round ? -0.8 : 0.8,
      0,
      -15.8 + run * 8 + (playing ? clamp(m.progress) * 1.5 : 0),
    );
    bowler.group.rotation.set(0, pi, 0);
    const arm = playing
      ? Math.max(
          -1.1,
          Math.min(
            1,
            (m.progress * (flightMsFor(d.seconds) * 0.001 + 0.115)) / 0.32,
          ),
        )
      : undefined;
    bowler.pose(
      run ? Math.sin(run * 16) * clamp(1 - m.progress * 2) : 0,
      0,
      0,
      undefined,
      0,
      arm,
      playing && run > 0 && m.progress < 0.33 ? run * 1.48 : undefined,
    );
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
    ball.visible = !!playing;
    if (!playing) return;
    const contact =
      m.contact?.ball ??
      atDepth(
        d,
        (m.charge ? 1.04 : (-m.y * 0.52) / 6) +
          (m.shot === "Late cut" ? -0.3 : 0),
      );
    const time = clamp(m.progress) * contact.time;
    const p = sample(d, time),
      dt = Math.max(0, m.follow - 0.115);
    ball.position.set(p.x * m.sign, p.height + 0.043, deliveryZ(p.z));
    const breakAt = m.bowled ? wicketTime(d, contact.time) : Infinity;
    if (m.progress < 0) {
      bowler.hand.getWorldPosition(ball.position);
    } else if (dt > 0 && m.inPlay && m.path) {
      const path = travelAt(m.path, dt);
      const dx = m.dx / 9,
        dz = -m.dy / 6,
        v = Math.max(0.001, Math.hypot(dx, dz));
      ball.position.add(
        vec(
          (dx / v) * path.distance,
          path.height - p.height * clamp(dt / 0.31),
          (dz / v) * path.distance,
        ),
      );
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
    } else if (dt > 0) {
      ball.position.z += dt * 17;
      ball.position.y = Math.max(0.06, ball.position.y - 1.8 * dt);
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
      Math.max(0.06, camera.position.distanceTo(ball.position) * 0.005),
    );
  }

  // Keep presentation paced by the display, independently of the match clock.
  const schedule = window.requestAnimationFrame.bind(window);
  const cancel = window.cancelAnimationFrame.bind(window);
  function frame(now: number) {
    request = schedule(frame);
    clip = highlights.frame(performance.now());
    m = clip?.motion ?? motion;
    const victory = !clip && m.victory;
    const state = [
      victory ? now : "",
      clip?.cut,
      clip?.fraction,
      m.t,
      m.live?.time,
      m.x,
      m.y,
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
      !m.showTarget &&
      state === previous &&
      (m.t >= 0 || m.closeUp || now - lastFrame < 115)
    )
      return;
    delta = Math.min(100, Math.max(0, now - lastFrame));
    if (
      !dirty &&
      !pyroActive &&
      !umpireActive &&
      m.t >= 0 &&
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
    if (m.t >= 0 && delta < 96) {
      average = 0.87 * average + 0.13 * delta;
      if (++samples >= 22) {
        const next =
          average > 19
            ? Math.max(0.62, scale - 0.15)
            : average < 16.85
              ? Math.min(1, scale + 0.04)
              : scale;
        if (next !== scale) {
          scale = next;
          lastSize = "";
        }
        samples = 0;
      }
    }
    lastFrame = now;
    frameId++;
    if (!clip && !m.live && m.t < 0 && state === previous && !dirty) {
      stands(m.night, now * 0.001, m.team, m.runs, m.w, m.overs, m.strikerName);
      renderer.shadowMap.autoUpdate = false;
      renderer.render(scene, camera);
      renderer.shadowMap.autoUpdate = true;
      return;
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
    ball.material.color.set(m.night ? "#ffffff" : "#c20a1e");
    ball.material.emissive.set(m.night ? "#626c84" : "#460002");
    previous = state;
    dirty = false;
    wear(m.surface, m.patches);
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
    ball.rotation.set(m.follow * 18, 0.6, m.follow * 7);
    updateContacts();
    simplify(camera, victory ? !victory.user : m.bat);
    camera.updateMatrixWorld();
    csm.update();
    if (
      !victory &&
      !m.live &&
      (lastProbe === -Infinity || (m.closeUp && now - lastProbe > 420))
    ) {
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
      renderer.setRenderTarget(backdrop);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      subject.visible = true;
      const hidden = scene.children.filter(
        (o) => o !== subject && !(o instanceof T.Light) && o.visible,
      );
      hidden.forEach((o) => (o.visible = false));
      scene.background = backdrop.texture;
      renderer.render(scene, camera);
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
        parent.clientWidth,
        parent.clientHeight,
      ].join();
      const warmup = !clip && !m.live && savedView !== key;
      if (
        !clip &&
        !m.live &&
        (warmup || (m.t >= 0 && now - lastPanorama > 300))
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
      const cached = !clip && !m.live && (m.t >= 0 || warmup);
      const visible = cached ? scenery.filter((o) => o.visible) : [];
      if (cached) {
        visible.forEach((o) => (o.visible = false));
        scene.background = panorama.texture;
      }
      renderer.shadowMap.autoUpdate =
        scale > 0.9 || frameId % 2 === 0 || m.t < 0 || chasing;
      renderer.render(scene, camera);
      if (warmup && !ball.visible) renderer.compile(ball, camera, scene);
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
      cancel(request);
      resize.disconnect();
      canvas.removeEventListener("webglcontextrestored", invalidate);
      csm.lights.forEach((l) => l.shadow.dispose());
      csm.remove();
      csm.dispose();
      const geometry = new Set<T.BufferGeometry>();
      scene.traverse((o) => {
        if (o instanceof T.Mesh) geometry.add(o.geometry);
        if (o instanceof T.InstancedMesh) o.dispose();
      });
      geometry.forEach((g) => g.dispose());
      materials.forEach((m) => {
        for (const value of Object.values(m))
          if (value instanceof T.Texture) value.dispose();
        m.userData.relief?.dispose();
        m.dispose();
      });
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
