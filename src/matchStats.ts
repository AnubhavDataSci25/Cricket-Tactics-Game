import type { Inn, Ball } from "./engine";
import { sample, type Delivery } from "./physics";
import type { Read } from "./tactics";
import { wagonShots } from "./shotMetrics";

export function recordDelivery(
  before: Inn,
  after: Inn,
  flight: Delivery,
  ball: Ball,
) {
  return {
    bowler: after.bowler,
    other: before.other,
    stand: before.w,
    before: before.balls,
    legal: after.balls > before.balls,
    total: after.runs - before.runs,
    extra: ball.extra,
    length: flight.length,
    x: sample(flight, flight.bounceAt).x,
    name: flight.name,
    accuracy: flight.accuracy,
    bowlerWicket: after.bowl[after.bowler].w > before.bowl[after.bowler].w,
  };
}

export function deliveries(history: Read[]) {
  return history.flatMap((read, index) =>
    read.delivery ? [{ ...read.delivery, read, index }] : [],
  );
}
export type Recorded = ReturnType<typeof deliveries>[number];

export const zones = [
  "Straight",
  "Cover",
  "Point",
  "Third man",
  "Behind",
  "Fine leg",
  "Square leg",
  "Midwicket",
];
export function scoringZones(history: Read[]) {
  const data = zones.map((name) => ({
    name,
    runs: 0,
    shots: 0,
    boundaries: 0,
  }));
  for (const { read, runs } of wagonShots(history)) {
    const index = ((Math.round((read.angle * 4) / Math.PI) % 8) + 8) % 8;
    const zone = data[index];
    zone.runs += runs;
    zone.shots++;
    if (read.boundary && runs >= 4) zone.boundaries++;
  }
  return data;
}

export function partnerships(history: Read[]) {
  const stands = new Map<
    number,
    {
      wicket: number;
      runs: number;
      balls: number;
      extras: number;
      pair: { id: number; runs: number; balls: number }[];
      ended: boolean;
    }
  >();
  for (const d of deliveries(history)) {
    const stand = stands.get(d.stand) ?? {
      wicket: d.stand + 1,
      runs: 0,
      balls: 0,
      extras: 0,
      ended: false,
      pair: [d.read.striker, d.other].map((id) => ({ id, runs: 0, balls: 0 })),
    };
    const player = stand.pair.find((p) => p.id === d.read.striker)!;
    const runs = d.read.batRuns ?? d.read.runs;
    player.runs += runs;
    if (d.extra !== "Wd") player.balls++;
    stand.runs += d.total;
    stand.balls += Number(d.legal);
    stand.extras += d.total - runs;
    stand.ended = d.read.wicket;
    stands.set(d.stand, stand);
  }
  return [...stands.values()];
}

export function progression(history: Read[]) {
  const overs: {
    runs: number;
    wickets: number;
    score: number;
    lost: number;
    balls: number;
  }[] = [];
  const points = [{ balls: 0, score: 0, wicket: false }];
  let score = 0,
    lost = 0;
  for (const d of deliveries(history)) {
    // A wide after 0.6 belongs to the next over even though the clock still reads 1.0.
    const index = Math.floor(d.before / 6);
    const over = (overs[index] ??= {
      runs: 0,
      wickets: 0,
      score: 0,
      lost: 0,
      balls: 0,
    });
    score += d.total;
    lost += Number(d.read.wicket);
    const balls = d.before + Number(d.legal);
    over.runs += d.total;
    over.wickets += Number(d.read.wicket);
    over.score = score;
    over.lost = lost;
    over.balls = balls;
    points.push({ score, balls, wicket: d.read.wicket });
  }
  return { overs, points };
}
