import * as T from "three";
import { mat, paint, pi } from "./world";
import { TEAMS, type TeamConfig } from "./teams";
import { reliefMap } from "./textures";
const knit = reliefMap(
  256,
  256,
  (u, v) =>
    0.14 * Math.cos(u * 64 * pi + Math.sin(v * 84 * pi)) +
    0.055 * Math.sin(v * 96 * pi),
);
knit.repeat.set(6, 3);
let activeTeams: [TeamConfig, TeamConfig] = [TEAMS[1], TEAMS[0]];
let revision = 0;
export function kitRevision() {
  return revision;
}
export function playerSeed(blue: boolean, index: number) {
  return activeTeams[Number(blue)].rosterSeed * 20 + index;
}
export function setKitThemes(userTeam: TeamConfig, aiTeam: TeamConfig) {
  if (activeTeams[1].id === userTeam.id && activeTeams[0].id === aiTeam.id)
    return;
  activeTeams = [aiTeam, userTeam];
  revision++;
}
export function identity(blue: boolean, label: string) {
  return Math.max(
    0,
    activeTeams[Number(blue)].players.findIndex((p) => p.name === label),
  );
}

// A shaped section through the body, sampled from hem to collar.
// Keep the printed artwork attached as the shoulders turn.
export function garment(
  profile: number[][],
  depth: number,
  segments = 20,
  folds = 0,
) {
  const g = new T.LatheGeometry(
    profile.map(([r, h]) => new T.Vector2(r, h)),
    segments,
    -pi / 2,
  );
  const p = g.attributes.position,
    uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const a = 2 * pi * uv.getX(i),
      y = p.getY(i);
    const noise =
      folds *
      (0.012 * Math.sin(9 * a + 14 * y) +
        0.018 * Math.cos(31 * y + Math.sin(a * 3)) * Math.exp(-4 * y));
    p.setXYZ(i, p.getX(i) * (1 + noise), y, p.getZ(i) * depth * (1 + noise));
    uv.setY(i, y / profile[profile.length - 1][1]);
  }
  g.computeVertexNormals();
  return g;
}
export const jerseyShape = garment(
  [
    [0, 0],
    [0.155, 0.006],
    [0.177, 0.03],
    [0.17, 0.053],
    [0.18, 0.068],
    [0.174, 0.091],
    [0.17, 0.118],
    [0.167, 0.17],
    [0.173, 0.21],
    [0.182, 0.258],
    [0.198, 0.307],
    [0.205, 0.368],
    [0.217, 0.409],
    [0.225, 0.445],
    [0.216, 0.47],
    [0.179, 0.502],
    [0.101, 0.536],
    [0.074, 0.542],
    [0, 0.542],
  ],
  0.684,
  56,
  1,
);

export function uniform(close: boolean) {
  const scale = close ? 1 : 0.5;
  const map = paint(1024 * scale, 512 * scale, () => {});
  map.wrapS = T.RepeatWrapping;
  const material = mat("#ffffff", { map, normalMap: knit, roughness: 0.88 });
  function print(blue: boolean, label: string, idx: number, mirror: boolean) {
    const canvas = map.image as HTMLCanvasElement,
      c = canvas.getContext("2d")!;
    c.setTransform(scale, 0, 0, scale, 0, 0);
    const theme = activeTeams[Number(blue)];
    const deep = theme.colors.deep,
      mid = theme.colors.mid,
      light = theme.colors.light,
      edge = theme.colors.edge,
      ink = theme.colors.ink;
    const grad = c.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, deep);
    grad.addColorStop(0.31, light);
    grad.addColorStop(0.75, mid);
    grad.addColorStop(1, deep);
    c.fillStyle = grad;
    c.fillRect(0, 0, 1024, 512);
    const path = (color: string, points: number[]) => {
      c.beginPath();
      c.fillStyle = color;
      for (let j = 0; j < points.length; j += 2)
        c.lineTo(points[j], points[j + 1]);
      c.closePath();
      c.fill();
    };
    for (let i = 0; i <= 512; i += 16) {
      c.fillStyle = "#03162c25";
      c.fillRect(0, i, 1024, 2);
    }
    for (const x of [0, 512, 1024]) {
      c.save();
      c.translate(x, 0);
      for (const s of [1, -1]) {
        c.save();
        c.scale(s, 1);
        path(deep, [-1, 0, 185, 0, 111, 93, 49, 188, 80, 512, -1, 512]);
        path(edge, [0, 108, 81, 98, 170, 21, 89, 116, 0, 137]);
        path(edge, [57, 210, 96, 430, 68, 380]);
        for (let j = 0; j < 8; j++)
          path(light, [
            4,
            224 + j * 18,
            52,
            196 + j * 18,
            50,
            204 + j * 18,
            4,
            234 + j * 18,
          ]);
        c.restore();
      }
      c.restore();
    }
    c.textAlign = "center";
    c.fillStyle = ink;
    c.font = "900 35px Arial";
    c.fillText(label.split(" ").at(-1)!.toUpperCase(), 256, 151, 235);
    c.font = "bold 189px Arial";
    c.fillText(
      String(
        [
          7, 18, 34, 25, 63, 8, 9, 44, 17, 28, 10, 15, 36, 46, 27, 38, 93, 24,
          11, 19,
        ][idx],
      ),
      256,
      328,
    );
    c.font = "900 16px Arial";
    c.fillText(theme.name.toUpperCase(), 256, 383, 210);
    c.font = "italic 900 52px Arial";
    c.fillText(theme.wordmark, 768, 252, 275);
    c.font = "bold 19px Arial";
    c.fillText("C R I C K E T   •   X I", 768, 285);
    c.font = "italic 900 26px Arial";
    c.fillText(theme.shortName, 675, 151);
    path(deep, [831, 120, 855, 111, 879, 120, 875, 152, 855, 164, 835, 152]);
    path(edge, [857, 117, 842, 140, 855, 138, 853, 157, 869, 131, 854, 134]);
    path(deep, [696, 0, 768, 96, 842, 0]);
    path(edge, [704, 0, 768, 84, 834, 0]);
    path(mid, [715, 0, 768, 69, 823, 0]);
    for (let y = 0; y < 512; y += 5)
      for (let x = (y % 2) * 2; x < 1024; x += 5) {
        c.fillStyle = "rgba(255,255,255,.09)";
        c.fillRect(x, y, 2, 2);
      }
    map.repeat.x = mirror ? -1 : 1;
    map.offset.x = mirror ? 0.5 : 0;
    map.needsUpdate = true;
  }
  return { material, print };
}
