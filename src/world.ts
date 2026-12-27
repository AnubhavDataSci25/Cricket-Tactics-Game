import * as T from "three";
export const V = T.Vector3;
export type Vec = T.Vector3;
export const vec = (x = 0, y = 0, z = 0) => new V(x, y, z);
export const basic = (color: string) => new T.MeshBasicMaterial({ color });
export const mat = (
  color: string,
  props: T.MeshStandardMaterialParameters = {},
) => new T.MeshStandardMaterial({ color, roughness: 0.75, ...props });
export function mesh<G extends T.BufferGeometry, M extends T.Material>(
  parent: T.Object3D,
  g: G,
  m: M,
  x = 0,
  y = 0,
  z = 0,
) {
  const item = new T.Mesh(g, m);
  item.position.set(x, y, z);
  parent.add(item);
  return item;
}
export const box = new T.BoxGeometry(1, 1, 1);
export const ballGeo = new T.SphereGeometry(1, 16, 12);
export const up = vec(0, 1, 0);
export function random(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export function paint(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
export function batch(
  parent: T.Object3D,
  g: T.BufferGeometry,
  m: T.Material,
  n: number,
) {
  const obj = new T.InstancedMesh(g, m, n);
  obj.count = 0;
  parent.add(obj);
  const temp = new T.Object3D();
  function add(
    p: Vec,
    scale: Vec,
    color: string | T.Color,
    yaw = 0,
    tilt = 0,
    roll = 0,
  ) {
    temp.position.copy(p);
    temp.scale.copy(scale);
    temp.rotation.set(tilt, yaw, roll, "YXZ");
    temp.updateMatrix();
    obj.setMatrixAt(obj.count, temp.matrix);
    obj.setColorAt(obj.count++, new T.Color(color));
  }
  return { obj, add };
}
export const pi = Math.PI;
export const radial = (a: number, r: number, y: number) =>
  vec(Math.sin(a) * r, y, -Math.cos(a) * r);
