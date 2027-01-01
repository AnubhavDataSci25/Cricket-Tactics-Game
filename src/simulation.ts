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
import { contact, selectStroke, type BatControl } from "./contact";
import { edgeCheck, padReview, type Appeal } from "./review";
import { stumping, outAtCrease, type CreaseCheck } from "./thirdUmpire";
import { shotBoundary, intercept, type Point } from "./field";
import { deliveryZ } from "./crease";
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
  charge = false,
  control?: BatControl,
) {
  const { s, bat, level } = m;

  const d =
    delivery ??
    deliver(bowl, variation, line, m.surface ?? 0, s.balls, 0.88, bat.left, 0);
  const accuracy = d.accuracy;
  const plan = userBat
    ? null
    : batPlan(m, points, bowl, line, variation, rand, d);
  if (plan) {
    mode = plan.mode;
    x = Math.max(
      -8,
      Math.min(8, plan.guessedLine * 0.6 + (rand() - 0.5) * (10 - level * 2)),
    );
    const footwork = plan.predictable ? 0 : rand();
    y = footwork < 0.45 + level * 0.18 ? (d.length > 5.7 ? 6 : -6) : 0;
    // A batter who commits early can be caught on the wrong foot.
    if (plan.expectedLength) {
      y = plan.expectedLength === "Short" ? 6 : -6;
    } else if (footwork > 1 - plan.surprise * (level === 2 ? 0.23 : 0.33)) {
      y = d.length > 5.7 ? -6 : 6;
    }
    const yorker = d.length <= 1.8 && accuracy > 0.85;
    delay =
      (rand() - 0.5) *
      plan.anticipation *
      (m.mind?.timing ?? 1) *
      (0.36 -
        0.05 * level +
        0.09 * accuracy -
        (plan.predictable ? 0.09 : 0) -
        (plan.punish ? 0.025 * level : 0) +
        plan.surprise * (level === 2 ? 0.085 : 0.105) +
        (level && yorker && !plan.predictable ? 0.08 : 0));
  }
  const shot = selectStroke(d, mode, x, selected);
  const charged = d.spin && (userBat ? charge : y === -6 && mode === 1);
  if (charged) y = -12;
  const impact = contact(
    d,
    bat,
    mode,
    shot,
    x,
    y,
    delay,
    plan?.angle,
    userBat ? level * (m.mind?.timing ?? 1) : 0,
    userBat ? control : undefined,
  );
  let { angle, exitSpeed: speed, elevation: air } = impact;
  let ball: Ball = { runs: 0 },
    stop = -1,
    inPlay = false,
    dive = false;
  const wicket = atDepth(d, -1.12);
  const outside = Math.abs(impact.ball.x) > 0.84;
  const onStumps = Math.abs(wicket.x) < 0.15 && wicket.height < 0.748;
  let appeal: Appeal | undefined;
  let crease: CreaseCheck | undefined;
  const pad =
    Math.abs(impact.ball.x - (x / 29 - 0.115)) < 0.095 &&
    impact.ball.height < 0.68 &&
    (impact.miss || impact.label === "Inside edge");
  if (rand() < (1 - accuracy) ** 3 * 0.12) ball.extra = "Nb";
  else if (pad) {
    speed = 0;
    if (!s.free) {
      appeal = padReview(d, impact, !userBat || delay !== 1, rand());
      if (appeal.original) ball.out = "LBW";
    }
  } else if (impact.miss) {
    if (outside) ball.extra = "Wd";
    if (!outside && onStumps && !s.free) {
      ball.out = "Bowled";
    }
    if (charged && players?.[9]) {
      crease = stumping(d, impact, bat, players[9], s, ball, m.target);
      if (crease && outAtCrease(crease)) ball.out = "Stumped";
    }
    if (
      !ball.out &&
      !outside &&
      !crease &&
      !s.free &&
      Math.abs(impact.late) < 0.2 &&
      impact.rim < 0.065 &&
      Math.abs(impact.ball.x) < 0.52 &&
      impact.ball.height > 0.25 &&
      impact.ball.height < 1.5
    ) {
      appeal = edgeCheck(impact, rand());
      if (appeal.original) ball.out = "Caught";
    } else if (!ball.out && !outside && !crease && rand() < 0.12) {
      ball.extra = "B";
      angle = (impact.ball.x < 0 ? -1 : 1) * 2.84;
      speed = 20;
      air = 0.08;
    }
  }
  const path = strike(
    speed,
    air,
    impact.ball.height,
    [impact.ball.x, -deliveryZ(impact.ball.z)],
    angle,
    impact.collision?.spin,
    d.flight?.air,
  );
  const { carry, distance } = path;
  // A low nick can still carry to the keeper before it bounces.
  const aerial = !impact.miss && (air > 0.16 || impact.edge);
  const rope = shotBoundary(path, angle);
  let travel = rope,
    catchHeight = 0,
    catchTime: number | undefined;
  if (!speed) {
    travel = 0;
  } else {
    inPlay = true;
    const hit = intercept(
      points,
      angle,
      speed,
      carry,
      Math.min(rope, distance),
      aerial,
      players,
      path,
      rope,
    );
    stop = hit.index;
    dive = hit.dive;
    if (hit.caught && !s.free && !ball.extra) {
      ball.out = "Caught";
      travel = Math.min(rope - 0.6, hit.at);
      catchHeight = hit.catchHeight;
      catchTime = hit.catchTime;
    } else if (stop < 0 && distance > rope) {
      ball.runs = carry > rope ? 6 : 4;
    } else {
      travel = Math.min(distance, hit.at);
    }
  }
  if (s.free && ball.out) delete ball.out;
  const struck = inPlay;
  return {
    ball,
    appeal,
    crease,
    charged,
    pad,
    inPlay,
    dive,
    path,
    speed,
    catchHeight,
    catchTime,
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
