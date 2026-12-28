import { boundary, polar, sector } from "./field";
import { travelAt, type Path } from "./physics";
import type { Read } from "./tactics";

export const releaseKph = (speed: number) => Math.round(speed * 3.6);

// Count only the outward journey of a struck ball, never the return throw.
export function liveDistance(path: Path, time: number, limit: number) {
  return Math.min(limit, travelAt(path, Math.max(0, time)).distance);
}

export function shotDistance(read?: Read) {
  if (!read?.contact || read.contact.miss || !read.travel) return;
  return read.carry ?? read.travel;
}

export const shotTypes = {
  Dot: "#b4c4d9",
  "1": "#56e4fd",
  "2–3": "#ffce65",
  "4": "#bbfa57",
  "6": "#ff7ea9",
};
export type ShotType = keyof typeof shotTypes;
export const legend: ShotType[] = ["Dot", "1", "2–3", "4", "6"];

export function wagonShots(history: Read[]) {
  return history.flatMap((read, id) => {
    const distance = shotDistance(read);
    if (!distance) return [];
    const runs = read.batRuns ?? read.runs;
    const type: ShotType =
      runs >= 6 ? "6" : runs >= 4 ? "4" : runs > 1 ? "2–3" : runs ? "1" : "Dot";
    // Use striker-relative sides for both hands. The origin is the striker's
    // crease, ten metres from centre. A six ends at the rope on the diagram.
    const angle = Math.atan2(Math.sin(read.angle), Math.cos(read.angle));
    const [x, y] = polar(angle, Math.min(boundary(angle), distance));
    const side =
      Math.abs(angle) < 0.28 ? "Straight" : angle > 0 ? "Off" : "Leg";
    return [
      { id, read, distance, runs, type, x, y: -y, side, zone: sector(angle) },
    ];
  });
}
