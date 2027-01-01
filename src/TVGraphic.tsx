import { useState, type CSSProperties } from "react";
import { ChevronRight } from "lucide-react";
import { overs, type Inn, type Player } from "./engine";
import type { TeamConfig } from "./teams";
import type { Read } from "./tactics";
import { partnerships } from "./matchStats";
import { actionLabel, type PaceAction } from "./bowlingMotion";

export function TVGraphic({
  score,
  history,
  bats,
  bowler,
  bowlerId,
  action,
  batting,
  bowling,
  done,
}: {
  score: Inn;
  history: Read[];
  bats: Player[];
  bowler: Player;
  bowlerId: number;
  action?: PaceAction;
  batting: TeamConfig;
  bowling: TeamConfig;
  done: boolean;
}) {
  const latest = history.at(-1);
  const stand = partnerships(history).at(-1);
  const start = !latest
    ? 0
    : latest.wicket || done
      ? 3
      : score.reset
        ? 2
        : [0, 3, 2][history.length % 3];
  const [page, change] = useState(start);
  const panel = page === 3 && !stand ? 0 : page;
  const team = panel === 2 ? bowling : batting;
  const batter = panel === 0 ? score.striker : score.other;
  const bat = score.bat[batter],
    bowl = score.bowl[bowlerId];
  const boundaries = (runs: number) =>
    history.filter(
      (r) =>
        r.striker === batter && r.boundary && (r.batRuns ?? r.runs) === runs,
    ).length;
  const short = (id: number) => bats[id].name.split(" ").at(-1);
  const partial = history.some((r) => !r.delivery);
  let title, name, figures, items: string[][];
  if (panel === 3 && stand) {
    title =
      (partial ? "Recorded " : "") +
      (stand.ended ? "Last partnership" : "Partnership");
    name = stand.pair.map((p) => short(p.id)).join("  &  ");
    figures = stand.runs + " (" + stand.balls + ")";
    items = [
      ...stand.pair.map((p) => [short(p.id)!, p.runs + " (" + p.balls + ")"]),
      ["Extras", String(stand.extras)],
    ];
  } else if (panel === 2) {
    title = actionLabel(bowler, action);
    name = bowler.name;
    figures = bowl.w + "–" + bowl.runs;
    items = [
      ["Overs", overs(bowl.balls)],
      ["Econ", bowl.balls ? ((bowl.runs * 6) / bowl.balls).toFixed(2) : "—"],
      ["Wkts", String(bowl.w)],
    ];
  } else {
    title =
      (bats[batter].left ? "Left" : "Right") +
      "-hand bat" +
      (done ? "" : panel ? " · Non-striker" : " · On strike");
    name = bats[batter].name;
    figures = bat.runs + " (" + bat.balls + ")";
    items = [
      ["4s", String(boundaries(4))],
      ["6s", String(boundaries(6))],
      ["SR", bat.balls ? ((bat.runs * 100) / bat.balls).toFixed(1) : "—"],
    ];
  }
  return (
    <button
      type="button"
      className="tv-graphic"
      title="Cycle player and partnership stats"
      onClick={() => change((panel + 1) % (stand ? 4 : 3))}
      style={
        {
          "--tv-mid": team.colors.mid,
          "--tv-light": team.colors.light,
          "--tv-deep": team.colors.deep,
        } as CSSProperties
      }
    >
      <span className="tv-mark">{team.shortName}</span>
      <span key={panel} className="tv-name">
        <small>{title}</small>
        {name}
      </span>
      <b>{figures}</b>
      {items.map(([label, value], i) => (
        <span key={i} className="tv-figure">
          <small>{label}</small>
          {value}
        </span>
      ))}
      <ChevronRight />
    </button>
  );
}
