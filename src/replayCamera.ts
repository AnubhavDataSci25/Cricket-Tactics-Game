import type * as T from "three";
import type { HighlightFrame } from "./highlights";
import type { athlete } from "./player";
import { vec } from "./world";
import { planField } from "./fieldMotion";
import { clamp } from "./live";

type Player = ReturnType<typeof athlete>;

/** Camera and player poses are evaluated from the shot clock, never the score. */
export function directHighlight(
  frame: HighlightFrame,
  camera: T.PerspectiveCamera,
  ball: T.Mesh,
  players: Player[],
  wicket: (age: number, end?: number) => void,
) {
  const { cut, highlight, motion: m, fraction: u } = frame;
  const [striker, partner, ...fielders] = players;
  const bowler = fielders[10];
  const ch = highlight.shot.live?.ch;
  const t = u * 1.85;
  if (cut === "celebrate") {
    ball.visible = false;
    let hero = striker;
    if (highlight.dismissal) {
      hero = ch
        ? fielders[ch.lead]
        : highlight.dismissal === "Caught" || highlight.dismissal === "Stumped"
          ? fielders[9]
          : bowler;
      hero.group.visible = true;
      if (!ch) bowler.group.position.z = -6.4;
      for (const [i, player] of fielders.entries()) {
        player.group.rotation.x = 0;
        player.group.position.y = 0;
        player.celebrate(
          player === hero ? "fist" : i % 2 ? "appeal" : "applaud",
          Math.max(0, t - 0.04 * (i % 4)),
        );
      }
      // Turn toward the infield, so the camera remains inside the boundary.
      const p = hero.group.position;
      hero.group.rotation.y = Math.atan2(p.x, p.z) + 0.16 * Math.sin(3 * t);
      if (highlight.dismissal === "Caught") {
        ball.visible = true;
        ball.scale.setScalar(0.048);
        ball.position
          .copy(hero.hand.getWorldPosition(vec()))
          .addScaledVector(
            vec(
              -Math.sin(hero.group.rotation.y),
              0.62,
              -Math.cos(hero.group.rotation.y),
            ),
            0.069,
          );
      }
    } else {
      striker.celebrate("bat", t);
      partner.celebrate("fist", t);
    }
    const p = hero.group.position;
    const yaw = hero.group.rotation.y + 0.53 - 0.89 * u;
    const r = (highlight.dismissal ? 4.35 : 5.35) - u * 0.72;
    camera.position.set(
      p.x - r * Math.sin(yaw),
      1.04 + 0.38 * u,
      p.z - r * Math.cos(yaw),
    );
    camera.lookAt(p.x, highlight.dismissal ? 1.21 : 1.38, p.z);
    return;
  }
  if (cut === "contact") {
    // Low tracking dolly. Lead the ball into the bat, then stay on the follow-through.
    const side = m.sign;
    const dt = m.follow - (m.contact?.impactAt ?? 0.115);
    const target = vec(-0.23 * side, 0.92, 9.58);
    const follow = clamp(-dt * 3.5);
    target.z += (ball.position.z - target.z) * follow * 0.75;
    const offset = (1 - u) * 1.6;
    camera.position.set(
      (4.2 + offset) * side,
      1.17 + 0.45 * (1 - u),
      target.z - 2.35 + 2.45 * u,
    );
    camera.lookAt(target);
  } else if (ch && m.live) {
    const time = m.live.time;
    if (ch.boundary) {
      // Follow from just inside the rope, looking across the path into the stands.
      const dir = vec(ch.point[0] * m.sign, 0, -ch.point[1] - 10).normalize();
      const lateral = vec(dir.z, 0, -dir.x);
      const aim = ball.position.clone().addScaledVector(dir, 0.86);
      aim.y += 0.58;
      camera.position
        .copy(aim)
        .addScaledVector(dir, -5.7)
        .addScaledVector(lateral, 5.6 - u * 1.9);
      camera.position.y += 1.2 - u * 0.61;
      camera.lookAt(aim);
    } else if (ch.caught || highlight.outcome === "FIELDING") {
      const actor =
        ch.relay && time > ch.relay.receive - 0.37 ? ch.relay.i : ch.lead;
      const f = fielders[actor];
      const plan = planField(ch, m.sign)[actor];
      // Hold the camera on a single side of the play. The hands meet
      // the simulated ball even when scrubbing through the catch.
      const focus = f.group.position.clone();
      const high = ch.catchHeight > 1.65;
      focus.y = high ? 1.46 : plan.dive ? 0.78 : 1.02;
      const yaw = plan.facing + 1.03 - 0.37 * u;
      const range =
        (high ? 6.05 : ch.dive ? 5.35 : 4.85) *
        Math.max(1, 1.03 / camera.aspect);
      camera.position.set(
        focus.x - range * Math.sin(yaw),
        1.48 + 0.38 * (1 - u),
        focus.z - range * Math.cos(yaw),
      );
      focus.x -= 0.5 * Math.sin(plan.facing);
      focus.z -= 0.5 * Math.cos(plan.facing);
      camera.lookAt(focus);
    } else {
      const end = ch.arm.end[1] < 0 ? 1 : -1;
      const age = Math.max(0, time - ch.deadline);
      wicket(age, end);
      if (!ch.points) ball.position.z = end * 10.22;
      const centre = vec(0, 0.7, end * 10.22);
      centre.lerp(ball.position, 0.65 * clamp((ch.deadline - time) / 0.22));
      camera.position.set(
        centre.x + 5.2 * m.sign,
        1.28,
        centre.z - end * (1.42 - u),
      );
      camera.lookAt(centre);
    }
  }
  ball.scale.setScalar(
    Math.max(0.05, camera.position.distanceTo(ball.position) * 0.009),
  );
}
