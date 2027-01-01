import * as T from "three";
import { vec, type Vec, radial, pi } from "./world";
import { sections, section, pylons } from "./lightmaps";
import { blade } from "./blade";
import type { athlete } from "./player";

export const keyRay = (night: boolean) =>
  (night ? vec(0.42, -0.54, -1) : vec(0.315, -0.218, 1)).normalize();
export const shadowSizes = [1024, 768, 384];
export const depthSpan = 340;

// Project along a downward light ray. Rendering enlarges the ball for
// television, so derive its penumbra from real height, independently of LOD.
export function onTurf(p: Vec, ray: Vec, out: Vec) {
  const t = Math.max(0, p.y) / Math.max(0.01, -ray.y);
  return out.set(p.x + t * ray.x, 0, p.z + t * ray.z);
}
export function ballFootprint(height: number, ray: Vec, displayRadius: number) {
  const h = Math.max(0, height - 0.043);
  const slope = Math.max(0.1, -ray.y);
  const blur = Math.min(1.1, (0.009 * h) / slope);
  // Keep a small visibility floor in the wide view. Only the physical
  // radius contributes to the extra length at shallow solar elevations.
  const width = Math.min(0.14, Math.max(0.049, displayRadius * 0.68)) + blur;
  return {
    width,
    length: width + 0.036 * (1 / slope - 1),
    alpha: 0.34 + 0.3 / (1 + h * 0.6),
    softness: 0.56 + (0.42 * h) / (1 + h),
  };
}

// The bowl and pylons stay fixed. Rasterise the swept silhouettes once
// rather than drawing thousands of seats into moving depth maps.
export function bakeStands(night: boolean) {
  const size = 1024,
    px = size / 156,
    dir = keyRay(night);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const c = canvas.getContext("2d")!;
  c.setTransform(px, 0, 0, px, size / 2, size / 2);
  const mask = new Path2D();
  function wall(a: Vec, b: Vec) {
    const x = onTurf(a, dir, vec()),
      y = onTurf(b, dir, vec());
    // Wind every quad the same way so adjacent sections form a union.
    const reverse = (b.x - a.x) * (x.z - a.z) - (b.z - a.z) * (x.x - a.x) < 0;
    mask.moveTo(a.x, a.z);
    for (const p of reverse ? [x, y, b] : [b, y, x]) mask.lineTo(p.x, p.z);
    mask.closePath();
  }
  for (let i = 0; i < sections; i++) {
    const { a, height, gap } = section(i);
    const h = height + (gap ? 0 : 1);
    wall(radial(a - pi / sections, 77, h), radial(a + pi / sections, 77, h));
  }
  c.fillStyle = "#fff";
  c.fill(mask);
  for (const a of pylons) {
    const p = radial(a, 91, 0),
      top = onTurf(radial(a, 91, 24), dir, vec());
    c.strokeStyle = "#fff";
    c.lineWidth = 0.61;
    c.beginPath();
    c.moveTo(p.x, p.z);
    c.lineTo(top.x, top.z);
    c.stroke();
    c.lineWidth = 2.6;
    c.beginPath();
    c.moveTo(top.x - 5 * Math.cos(a), top.z - 5 * Math.sin(a));
    c.lineTo(top.x + 5 * Math.cos(a), top.z + 5 * Math.sin(a));
    c.stroke();
  }
  const output = document.createElement("canvas");
  output.width = output.height = size;
  const ctx = output.getContext("2d")!;
  ctx.filter = "blur(3px)";
  ctx.drawImage(canvas, 0, 0);
  const t = new T.CanvasTexture(output);
  t.name = night ? "Stadium shadow (floodlights)" : "Stadium shadow (sun)";
  return t;
}

// One instanced batch for foot AO, the projected ball and the economical
// articulated silhouettes. Planar capsule ends fade without texture fetches.
export function groundShadows(
  scene: T.Scene,
  players: ReturnType<typeof athlete>[],
  umpires: T.Group[],
  ball: T.Mesh,
  bails: T.Mesh[],
) {
  const geometry = new T.PlaneGeometry(2, 2);
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
    vertexShader: `
    varying vec2 p;
    varying vec3 profile;
    void main(){
      profile=instanceColor;
      p=position.xy*vec2(1.+profile.b,1.);
      vec4 w=instanceMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*viewMatrix*w;
    }`,
    fragmentShader: `
    varying vec2 p;
    varying vec3 profile;
    void main(){
      float d=length(vec2(max(abs(p.x)-profile.b,0.),p.y));
      float edge=max(profile.g,fwidth(d));
      float alpha=profile.r*(1.-smoothstep(max(0.,1.-edge),1.,d));
      gl_FragColor=vec4(.038,.052,.086,alpha);
    }`,
  });
  const count = players.length * 18 + umpires.length * 3 + 16;
  const batch = new T.InstancedMesh(geometry, material, count);
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
  batch.instanceColor = new T.InstancedBufferAttribute(
    new Float32Array(count * 3),
    3,
  ).setUsage(T.DynamicDrawUsage);
  batch.frustumCulled = false;
  batch.renderOrder = -2;
  scene.add(batch);
  const m = new T.Matrix4(),
    a = vec(),
    b = vec(),
    p = vec(),
    q = vec(),
    chest = vec(),
    hip = vec();
  const transform = new T.Matrix4();
  let ray = keyRay(false);
  function draw(
    x: number,
    z: number,
    dx: number,
    dz: number,
    r: number,
    alpha: number,
    softness: number,
    ellipse = false,
  ) {
    const length = Math.sqrt(dx * dx + dz * dz);
    const u = length ? dx / length : 1,
      v = length ? dz / length : 0;
    const half = length * 0.5;
    const y = Math.abs(x) < 1.525 && Math.abs(z) < 12.2 ? 0.008 : 0.001;
    m.set(
      u * (half + r),
      v * r,
      0,
      x,
      0,
      0,
      1,
      y,
      v * (half + r),
      -u * r,
      0,
      z,
      0,
      0,
      0,
      1,
    );
    batch.setMatrixAt(batch.count, m);
    batch.instanceColor!.setXYZ(
      batch.count++,
      alpha,
      softness,
      ellipse ? 0 : half / r,
    );
  }
  function segment(start: Vec, end: Vec, r: number, opacity: number) {
    onTurf(start, ray, p);
    onTurf(end, ray, q);
    const spread = Math.min(0.18, (0.022 * (start.y + end.y)) / -ray.y);
    draw(
      (p.x + q.x) * 0.5,
      (p.z + q.z) * 0.5,
      q.x - p.x,
      q.z - p.z,
      r + spread,
      opacity,
      0.46 + Math.min(0.52, spread * 4),
    );
  }
  function world(local: Vec, out: Vec) {
    return out.copy(local).applyMatrix4(transform);
  }
  return (direction: Vec, projected: boolean, night: boolean) => {
    ray = direction;
    batch.count = 0;
    const opacity = night ? 0.15 : 0.23;
    for (const { group, limbs, head, bat } of players) {
      if (!group.visible) continue;
      transform.compose(group.position, group.quaternion, group.scale);
      world(head.position, chest);
      world(limbs[0].bones.hip, hip).lerp(world(limbs[1].bones.hip, b), 0.5);
      if (projected) {
        segment(hip, chest, 0.181, opacity);
        segment(chest, chest, 0.119, opacity * 0.64);
        if (bat.visible) {
          a.set(0, -blade.centre + blade.length * 0.5, 0)
            .applyQuaternion(bat.quaternion)
            .add(bat.position)
            .applyMatrix4(transform);
          b.set(0, -blade.centre - blade.length * 0.5, 0)
            .applyQuaternion(bat.quaternion)
            .add(bat.position)
            .applyMatrix4(transform);
          segment(a, b, 0.063, opacity);
        }
      }
      if (hip.y < 0.55)
        draw(
          (hip.x + chest.x) / 2,
          (hip.z + chest.z) / 2,
          chest.x - hip.x,
          chest.z - hip.z,
          0.37,
          0.26 * (1 - hip.y / 0.55),
          1,
        );
      for (const l of limbs) {
        world(l.foot.position, a);
        const floor = Math.max(0, a.y - 0.059);
        if (floor < 0.37)
          draw(
            a.x,
            a.z,
            0,
            0,
            0.226 + floor * 0.32,
            0.37 * (1 - floor / 0.37),
            1,
          );
        if (projected) {
          world(l.knee.position, b);
          segment(a, b, 0.093, opacity);
          segment(b, world(l.bones.hip, a), 0.114, opacity);
          world(l.elbow.position, b);
          segment(world(l.shoulder.position, a), b, 0.083, opacity * 0.78);
          segment(b, world(l.palm.position, a), 0.066, opacity * 0.78);
        }
      }
    }
    for (const g of umpires)
      if (g.visible) {
        const { x, z } = g.position;
        draw(x, z, 0, 0, 0.4, 0.3, 1);
        if (projected)
          segment(a.set(x, 0, z), b.set(x, 1.78, z), 0.19, opacity);
      }
    for (const z of [-10.22, 10.22]) {
      draw(0, z, 0.21, 0, 0.13, 0.32, 1);
      if (projected)
        for (const x of [-0.096, 0, 0.096])
          segment(a.set(x, 0, z), b.set(x, 0.73, z), 0.028, 0.32);
    }
    if (projected)
      for (const bail of bails) {
        a.set(0, 0.055, 0).applyQuaternion(bail.quaternion);
        b.copy(bail.position).sub(a);
        segment(a.add(bail.position), b, 0.019, opacity);
      }
    if (ball.visible) {
      onTurf(ball.position, ray, p);
      const { width, length, alpha, softness } = ballFootprint(
        ball.position.y,
        ray,
        ball.scale.x,
      );
      const k =
        (2 * (length - width)) / Math.max(0.01, Math.hypot(ray.x, ray.z));
      if (p.x * p.x + p.z * p.z < 78 * 78)
        draw(p.x, p.z, k * ray.x, k * ray.z, width, alpha, softness, true);
    }
    batch.instanceMatrix.needsUpdate = true;
    batch.instanceColor!.needsUpdate = true;
  };
}
