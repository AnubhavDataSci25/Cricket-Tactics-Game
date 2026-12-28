import * as T from "three";
import { mesh, mat, pi, random, vec } from "./world";
import type { athlete } from "./player";
import type { TeamConfig } from "./teams";

export const victoryMs = 8200;
export type Victory = {
  team: TeamConfig;
  user: boolean;
  names: string[];
  start: number;
  margin: string;
};

// The second innings may end through a successful chase, time or wickets.
export function matchWinner(
  firstRuns: number,
  runs: number,
  wickets: number,
  userChasing: boolean,
) {
  if (runs === firstRuns) return;
  const chased = runs > firstRuns;
  const amount = chased ? 10 - wickets : firstRuns - runs;
  const unit = chased ? "wicket" : "run";
  return {
    user: chased === userChasing,
    margin: amount + " " + unit + (amount === 1 ? "" : "s"),
  };
}

const ease = (t: number) => {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
};

function makeCup(parent: T.Group) {
  const cup = new T.Group();
  parent.add(cup);
  const gold = mat("#ffbf37", {
    metalness: 0.76,
    roughness: 0.18,
    emissive: "#522a02",
  });
  const bright = mat("#ffed98", {
    metalness: 0.65,
    roughness: 0.15,
    emissive: "#895112",
  });
  const slate = mat("#171e32", { roughness: 0.23, metalness: 0.35 });
  const profile = [
    [0.001, -0.23],
    [0.112, -0.23],
    [0.112, -0.206],
    [0.065, -0.19],
    [0.036, -0.154],
    [0.031, -0.118],
    [0.055, -0.095],
    [0.079, -0.09],
    [0.127, -0.05],
    [0.153, 0.017],
    [0.159, 0.116],
    [0.17, 0.15],
    [0.159, 0.15],
    [0.146, 0.02],
    [0.112, -0.039],
    [0.001, -0.068],
  ];
  mesh(
    cup,
    new T.LatheGeometry(
      profile.map(([x, y]) => new T.Vector2(x, y)),
      48,
    ),
    gold,
  );
  for (const [radius, y] of [
    [0.166, 0.147],
    [0.158, 0.105],
    [0.079, -0.09],
    [0.112, -0.21],
    [0.118, -0.29],
  ])
    mesh(
      cup,
      new T.TorusGeometry(radius, 0.008, 8, 40),
      bright,
      0,
      y,
      0,
    ).rotation.x = pi / 2;
  mesh(cup, new T.CylinderGeometry(0.109, 0.12, 0.064, 32), slate, 0, -0.26, 0);
  mesh(cup, new T.BoxGeometry(0.098, 0.036, 0.013), bright, 0, -0.26, -0.111);
  for (const side of [-1, 1]) {
    const path = new T.CatmullRomCurve3([
      vec(0.15 * side, 0.103, 0),
      vec(0.25 * side, 0.128, 0),
      vec(0.243 * side, 0, 0),
      vec(0.126 * side, -0.054, 0),
    ]);
    mesh(cup, new T.TubeGeometry(path, 24, 0.016, 9, false), bright);
  }
  return cup;
}

export function createCelebration(scene: T.Scene) {
  const root = new T.Group();
  root.visible = false;
  scene.add(root);
  const cup = makeCup(root);
  const rng = random(771);
  const pieces = Array.from({ length: 440 }, () => ({
    x: rng() * 10 - 5,
    z: rng() * 5 - 1.8,
    phase: rng() * 4,
    speed: 1.3 + rng() * 1.5,
    spin: rng() * 8 + 4,
  }));
  const confetti = new T.InstancedMesh(
    new T.PlaneGeometry(0.032, 0.069),
    new T.MeshBasicMaterial({ side: T.DoubleSide, toneMapped: false }),
    pieces.length,
  );
  confetti.frustumCulled = false;
  confetti.instanceMatrix.setUsage(T.DynamicDrawUsage);
  root.add(confetti);
  const flake = new T.Object3D();
  let last: Victory | undefined;

  function pose(
    v: Victory,
    now: number,
    camera: T.PerspectiveCamera,
    team: ReturnType<typeof athlete>[],
  ) {
    const t = Math.max(0, (now - v.start) * 0.001);
    const origin = 6;
    if (v !== last) {
      last = v;
      const colors = [
        "#ffdb4a",
        "#fff5b3",
        v.team.colors.mid,
        v.team.colors.light,
        "#ffae32",
      ];
      pieces.forEach((_, i) =>
        confetti.setColorAt(i, new T.Color(colors[i % colors.length])),
      );
      confetti.instanceColor!.needsUpdate = true;
    }
    const lift = ease((t - 1.25) / 0.8);
    team.forEach((player, i) => {
      const { group } = player;
      group.visible = true;
      player.dress(v.user, v.names[i]);
      const rear = i > 4;
      const offset =
        i === 0
          ? 0
          : (i % 2 === 0 ? 1 : -1) *
            (rear ? Math.ceil((i - 4) / 2) - 0.5 : Math.ceil(i / 2));
      const x = offset * 1.14;
      const arrival = 1.15 + (i % 4) * 0.16 + (rear ? 0.38 : 0);
      const approach = i === 0 ? 0 : 1 - ease(t / arrival);
      const z = i === 0 ? 0 : (rear ? 1.23 : 0.34) + Math.abs(x) * 0.06;
      const beat = t - arrival;
      const jump =
        i > 0 && i % 3 !== 1
          ? 0.18 *
            Math.max(0, Math.sin(beat * 6.5 + i)) ** 2 *
            ease(beat / 0.26)
          : 0;
      group.position.set(
        origin + x * (1 + approach * 0.35),
        jump,
        z + approach * 2.35,
      );
      group.rotation.set(0, i === 0 ? 0 : x * 0.115 + approach * (x * 0.27), 0);
      if (i === 0) {
        player.celebrate("cup", t);
        // The two handles stay attached to the captain's articulated hands.
        cup.position.copy(group.position);
        cup.position.y += player.hand.position.y;
        cup.position.z += player.hand.position.z;
      } else if (approach > 0.025) {
        const stride = t * 1.2 + i * 0.13;
        player.pose(
          Math.sin(stride * 17),
          0,
          0,
          undefined,
          0,
          undefined,
          stride,
        );
      } else {
        player.celebrate(
          i % 3 === 1 ? "applaud" : i % 3 === 2 ? "fist" : "appeal",
          Math.max(0, beat + 0.18) * (1 + i * 0.019),
        );
      }
    });
    // Start close on the lift, then pull back to reveal both rows of the XI.
    const pull = ease((t - 1.7) / 2.45);
    const distance = (3.55 + pull * 3.05) * Math.max(1, 1.76 / camera.aspect);
    camera.position.set(
      origin + 0.74 * Math.cos(t * 0.53),
      1.38 + pull * 0.54,
      -distance,
    );
    camera.lookAt(origin, 1.4 + 0.32 * lift - 0.5 * pull, 0);
    confetti.visible = t > 1.78;
    if (confetti.visible) {
      pieces.forEach((p, i) => {
        const age = t - 1.78 - p.phase;
        const y = 3.85 - age * p.speed;
        flake.position.set(
          origin + p.x + 0.42 * Math.sin(age * 3 + p.spin),
          y,
          p.z + 0.18 * Math.cos(age * 4),
        );
        flake.rotation.set(p.spin * age, p.phase + age * 6, age * 3);
        flake.scale.setScalar(age >= 0 && y > 0.02 ? 1 : 0);
        flake.updateMatrix();
        confetti.setMatrixAt(i, flake.matrix);
      });
      confetti.instanceMatrix.needsUpdate = true;
    }
  }
  return { root, pose };
}
