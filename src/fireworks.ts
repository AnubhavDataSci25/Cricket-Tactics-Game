import * as T from "three";

export type FireworkKind = "SIX" | "FOUR" | "WICKET" | "WIN";

const MAX_PARTICLES = 960;
const GRAVITY = 12.5;
const DRAG = 0.96;

interface PendingBurst {
  delay: number;
  x: number;
  y: number;
  z: number;
  count: number;
  speed: number;
  colors: string[];
  life: number;
}

interface BurstPreset {
  bursts: number;
  perBurst: number;
  speed: number;
  life: number;
  stagger: number;
  colors: (primary: string, secondary: string) => string[];
}

const PRESETS: Record<FireworkKind, BurstPreset> = {
  SIX: {
    bursts: 5,
    perBurst: 110,
    speed: 19,
    life: 2.1,
    stagger: 0.22,
    colors: (p, s) => ["#ffd54f", "#f59e0b", "#ffffff", p, "#a78bfa", s],
  },
  FOUR: {
    bursts: 3,
    perBurst: 90,
    speed: 15,
    life: 1.7,
    stagger: 0.18,
    colors: (p) => ["#00d4ff", "#38bdf8", "#ffffff", p],
  },
  WICKET: {
    bursts: 3,
    perBurst: 96,
    speed: 16,
    life: 1.85,
    stagger: 0.16,
    colors: () => ["#fb7185", "#e11d48", "#fde68a", "#ffffff"],
  },
  WIN: {
    bursts: 7,
    perBurst: 120,
    speed: 22,
    life: 2.4,
    stagger: 0.28,
    colors: (p, s) => ["#ffd54f", "#34d399", "#ffffff", p, s, "#38bdf8"],
  },
};

function createGlowTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d")!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.28, "rgba(255,255,255,0.88)");
  grad.addColorStop(0.62, "rgba(255,255,255,0.22)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new T.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Pooled single-draw-call Three.js firework particle system placed behind
 * the stadium boundary rope (radius ~68–86m). Does not cast shadows or alter
 * stadium lighting, pitch geometry, or texture resolution.
 */
export function fireworks(scene: T.Scene) {
  const positions = new Float32Array(MAX_PARTICLES * 3);
  const colors = new Float32Array(MAX_PARTICLES * 3);
  const velocities = new Float32Array(MAX_PARTICLES * 3);
  const ages = new Float32Array(MAX_PARTICLES);
  const lifetimes = new Float32Array(MAX_PARTICLES);
  const baseColors = new Float32Array(MAX_PARTICLES * 3);

  // Park inactive particles far below the stadium
  for (let i = 0; i < MAX_PARTICLES; i++) {
    positions[i * 3 + 1] = -999;
    ages[i] = 1;
    lifetimes[i] = 1;
  }

  const geo = new T.BufferGeometry();
  const posAttr = new T.BufferAttribute(positions, 3);
  const colAttr = new T.BufferAttribute(colors, 3);
  posAttr.setUsage(T.DynamicDrawUsage);
  colAttr.setUsage(T.DynamicDrawUsage);
  geo.setAttribute("position", posAttr);
  geo.setAttribute("color", colAttr);

  const sprite = createGlowTexture();
  const mat = new T.PointsMaterial({
    size: 3.1,
    map: sprite,
    vertexColors: true,
    transparent: true,
    opacity: 0.96,
    blending: T.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });

  const points = new T.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 10;
  scene.add(points);

  let cursor = 0;
  let activeCount = 0;
  const pending: PendingBurst[] = [];
  const tempColor = new T.Color();

  function spawnBurst(b: PendingBurst) {
    for (let i = 0; i < b.count; i++) {
      const idx = cursor;
      cursor = (cursor + 1) % MAX_PARTICLES;

      const u = Math.random();
      const v = Math.random();
      const theta = u * 2 * Math.PI;
      const phi = Math.acos(2 * v - 1);
      const mag = b.speed * (0.45 + Math.random() * 0.72);

      const i3 = idx * 3;
      positions[i3] = b.x;
      positions[i3 + 1] = b.y;
      positions[i3 + 2] = b.z;

      velocities[i3] = Math.sin(phi) * Math.cos(theta) * mag;
      velocities[i3 + 1] = Math.cos(phi) * mag + 4.5;
      velocities[i3 + 2] = Math.sin(phi) * Math.sin(theta) * mag;

      const hex = b.colors[Math.floor(Math.random() * b.colors.length)];
      tempColor.set(hex);
      baseColors[i3] = tempColor.r;
      baseColors[i3 + 1] = tempColor.g;
      baseColors[i3 + 2] = tempColor.b;

      colors[i3] = tempColor.r;
      colors[i3 + 1] = tempColor.g;
      colors[i3 + 2] = tempColor.b;

      ages[idx] = 0;
      lifetimes[idx] = b.life * (0.78 + Math.random() * 0.4);
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  }

  function trigger(
    kind: FireworkKind,
    primaryHex = "#ffd54f",
    secondaryHex = "#38bdf8",
  ) {
    const preset = PRESETS[kind];
    const palette = preset.colors(primaryHex, secondaryHex);
    for (let i = 0; i < preset.bursts; i++) {
      // Spread shells behind the boundary rope around the stadium sky
      const spread = (i / Math.max(1, preset.bursts - 1)) * 2 - 1;
      const angle = spread * 1.15 + (Math.random() - 0.5) * 0.45;
      const sideSign = i % 2 === 0 ? 1 : -1;
      const radius = 68 + Math.random() * 16;
      const x = Math.sin(angle) * radius;
      const z = sideSign * Math.abs(Math.cos(angle)) * radius;
      const y = 17 + Math.random() * 17;
      pending.push({
        delay: i * preset.stagger + Math.random() * 0.06,
        x,
        y,
        z,
        count: preset.perBurst,
        speed: preset.speed,
        colors: palette,
        life: preset.life,
      });
    }
  }

  function update(dt: number) {
    const step = Math.min(0.05, Math.max(0.001, dt));
    for (let i = pending.length - 1; i >= 0; i--) {
      pending[i].delay -= step;
      if (pending[i].delay <= 0) {
        const b = pending.splice(i, 1)[0];
        spawnBurst(b);
      }
    }

    let alive = 0;
    const damp = Math.pow(DRAG, step * 60);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const life = lifetimes[i];
      if (ages[i] >= life) continue;

      ages[i] += step;
      const i3 = i * 3;
      if (ages[i] >= life) {
        positions[i3 + 1] = -999;
        colors[i3] = colors[i3 + 1] = colors[i3 + 2] = 0;
        continue;
      }

      alive++;
      velocities[i3] *= damp;
      velocities[i3 + 1] = velocities[i3 + 1] * damp - GRAVITY * step;
      velocities[i3 + 2] *= damp;

      positions[i3] += velocities[i3] * step;
      positions[i3 + 1] += velocities[i3 + 1] * step;
      positions[i3 + 2] += velocities[i3 + 2] * step;

      const t = ages[i] / life;
      // Smooth twinkle + fade
      const fade = (1 - t) * (1 - t) * (0.88 + 0.12 * Math.sin(ages[i] * 34 + i));
      colors[i3] = baseColors[i3] * fade;
      colors[i3 + 1] = baseColors[i3 + 1] * fade;
      colors[i3 + 2] = baseColors[i3 + 2] * fade;
    }

    if (alive > 0 || activeCount > 0) {
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
    }
    activeCount = alive;
    points.visible = alive > 0 || pending.length > 0;
  }

  function clear() {
    pending.length = 0;
    activeCount = 0;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      ages[i] = lifetimes[i];
      positions[i * 3 + 1] = -999;
      colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = 0;
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    points.visible = false;
  }

  function isActive() {
    return activeCount > 0 || pending.length > 0;
  }

  function dispose() {
    clear();
    scene.remove(points);
    geo.dispose();
    mat.dispose();
    sprite.dispose();
  }

  return { trigger, update, clear, isActive, dispose };
}
