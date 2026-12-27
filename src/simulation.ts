import {
  eligible,
  powerplay,
  type Format,
  type Inn,
  type Player,
  type Ball,
} from "./engine";
export function choose(s: Inn, team: Player[], f: Format, ai: boolean) {
  const ids = eligible(s, team, f);
  // Keep enough other overs available to separate repeat spells.
  const safe = ids.filter((i) =>
    team.every(
      (p, j) =>
        !p.bowl ||
        (f === 10 ? 2 : 1) - s.bowl[j].balls / 6 - Number(i === j) <=
          Math.ceil((f - s.balls / 6 - 1) / 2),
    ),
  );
  const options = safe.length ? safe : ids;
  if (ai) options.sort((a, b) => team[b].bowl - team[a].bowl);
  return options;
}
export { variations } from "./physics";
import { atDepth, deliver, strike, type Delivery } from "./physics";
import { contact, selectStroke } from "./contact";
import { boundary, intercept, type Point } from "./field";
import { batPlan, type Match } from "./tactics";
export function simulate(
  m: Match,
  bowl: Player,
  userBat: boolean,
  timing: number,
  mode: number,
  x: number,
  y: number,
  points: Point[],
  variation: number,
  line: number,
  rand = Math.random,
  players?: Player[],
  delivery?: Delivery,
  selected = "Auto",
  delay = (1 - timing) * 0.24,
) {
  const { s, bat, level } = m;
  const plan = userBat ? null : batPlan(m, points, bowl, line, variation, rand);

  const d =
    delivery ??
    deliver(bowl, variation, line, m.surface ?? 0, s.balls, 0.88, bat.left, 0);
  const accuracy = d.accuracy;
  if (plan) {
    mode = plan.mode;
    x = Math.max(
      -8,
      Math.min(8, line * 0.6 + (rand() - 0.5) * (10 - level * 2)),
    );
    y =
      plan.predictable || rand() < 0.45 + level * 0.18
        ? d.length > 5.7
          ? 6
          : -6
        : 0;
    delay =
      (rand() - 0.5) *
      (0.36 - 0.05 * level + 0.09 * accuracy - (plan.predictable ? 0.09 : 0));
  }
  const shot = selectStroke(d, mode, x, selected);
  const impact = contact(d, bat, mode, shot, x, y, delay, plan?.angle);
  let { angle, exitSpeed: speed, elevation: air } = impact;
  let ball: Ball = { runs: 0 },
    stop = -1,
    inPlay = false,
    dive = false;
  const wicket = atDepth(d, -1.12);
  const outside = Math.abs(impact.ball.x) > 0.84;
  const onStumps = Math.abs(wicket.x) < 0.15 && wicket.height < 0.748;
  if (rand() < (1 - accuracy) ** 3 * 0.12) ball.extra = "Nb";
  else if (impact.miss) {
    if (outside) ball.extra = "Wd";
    else if (onStumps && !s.free) {
      const pad =
        Math.abs(impact.ball.x - (x / 29 - 0.115)) < 0.095 &&
        impact.ball.height < 0.62;
      const pitchedLeg = atDepth(d, d.length).x < -0.115;
      if (pad && !pitchedLeg) ball.out = "LBW";
      else if (!pad) ball.out = "Bowled";
    } else if (rand() < 0.12) {
      ball.extra = "B";
      angle = (impact.ball.x < 0 ? -1 : 1) * 2.84;
      speed = 20;
      air = 0.08;
    }
  }
  const path = strike(speed, air);
  const { carry, distance } = path;
  const aerial =
    (mode === 1 && !impact.miss) ||
    (impact.edge && impact.label !== "Bottom edge");
  let travel = boundary(angle);
  if (!speed) {
    travel = 0;
  } else if (carry > boundary(angle)) {
    ball.runs = 6;
    inPlay = true;
  } else {
    inPlay = true;
    const hit = intercept(
      points,
      angle,
      speed,
      carry,
      Math.min(boundary(angle), distance),
      aerial,
      players,
      path,
    );
    stop = hit.index;
    dive = hit.dive;
    if (hit.caught && !s.free) ball.out = "Caught";
    else if (stop < 0 && distance > boundary(angle)) ball.runs = 4;
    else {
      travel = Math.min(distance, hit.at);
    }
  }
  if (s.free && ball.out) delete ball.out;
  const struck = inPlay;
  return {
    ball,
    inPlay,
    dive,
    path,
    speed,
    loft: struck && aerial,
    dx: struck ? Math.sin(angle) * speed * 9 : 0,
    dy: struck ? Math.cos(angle) * speed * 6 : -48,
    read: {
      contact: impact,
      striker: s.striker,
      variation,
      line,
      angle,
      runs: ball.extra ? 0 : ball.runs,
      travel,
      wicket: !!ball.out,
      mode,
      stop,
    },
    reason: plan?.reason,
  };
}
