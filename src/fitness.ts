import type { Player } from "./engine";
import { dist, type Live } from "./live";

// Keep workload separate from the roster so penalties never compound.
export type Load = Record<string, number>;
export function rested(load: Load, amount: number): Load {
  return Object.fromEntries(
    Object.entries(load).map(([name, value]) => [
      name,
      Math.max(0, value - amount),
    ]),
  );
}
export function available(p: Player, load: Load): Player {
  const cost = load[p.name] ?? 0;
  const adjust = (rating: number, factor: number) =>
    rating ? Math.max(1, Math.round(rating * (1 - (cost * factor) / 100))) : 0;
  return {
    ...p,
    energy: 100 - Math.round(cost),
    speed: adjust(p.speed, 0.44),
    footwork: adjust(p.footwork, 0.36),
    agility: adjust(p.agility, 0.48),
    running: adjust(p.running, 0.4),
    arm: adjust(p.arm, 0.28),
    reaction: adjust(p.reaction, 0.36),
    throwing: adjust(p.throwing, 0.36),
    catching: adjust(p.catching, 0.22),
    bowl: adjust(p.bowl, 0.32),
    power: adjust(p.power, 0.27),
    bat: adjust(p.bat, 0.16),
  };
}
export function workload(
  load: Load,
  bowler: Player,
  striker: Player,
  partner: Player,
  live: Live | null,
  over: boolean,
) {
  const next = rested(load, 0.85);
  function add(p: Player, amount: number) {
    next[p.name] = Math.min(
      90,
      (next[p.name] ?? 0) + amount * (1.8 - p.stamina / 100),
    );
  }
  add(bowler, bowler.spin ? 3.8 : 5.3);
  add(striker, 1.6);
  if (live) {
    const { ch, runs, time } = live;
    const legs = runs.completed + runs.progress(time);
    add(striker, legs * 4);
    add(partner, legs * 4);
    const covered = Math.min(
      dist(ch.points[ch.lead], ch.point),
      time * (2.1 + 0.055 * ch.player.speed),
    );
    add(
      ch.player,
      covered * 0.25 +
        (ch.dive && time >= ch.pickup ? 6 : 0) +
        (time >= ch.release ? 2 : 0),
    );
    add(
      ch.players[ch.backup],
      Math.min(time * 5, dist(ch.points[ch.backup], ch.point) * 0.65) * 0.17,
    );
    if (ch.relay)
      add(
        ch.players[ch.relay.i],
        0.22 * Math.min(time * 5, dist(ch.points[ch.relay.i], ch.relay.point)) +
          (time >= ch.relay.release ? 2 : 0),
      );
  }
  return over ? rested(next, 3) : next;
}
