import { useState } from "react";
import { lengthZone } from "./crease";
import { overs, type Player } from "./engine";
import {
  deliveries,
  partnerships,
  progression,
  scoringZones,
  type Recorded,
} from "./matchStats";
import { WagonWheel, type InningsShots } from "./ShotAnalysis";
import { shotTypes } from "./shotMetrics";
import type { Read } from "./tactics";

type InningsData = InningsShots & { bowlers: Player[]; short: string };
const tabs = [
  "Pitch map",
  "Scoring zones",
  "Wagon wheel",
  "Manhattan",
  "Worm",
  "Partnerships",
];
const colors = ["#56def8", "#ffc36a"];
const wicket = "#ff728e";
const outcome = (d: Recorded) =>
  d.read.wicket
    ? "Wicket"
    : d.total === 0
      ? "Dot"
      : d.read.boundary
        ? "Boundary"
        : "Runs";
const keyColors = {
  Dot: shotTypes.Dot,
  Runs: shotTypes["1"],
  Boundary: shotTypes["4"],
  Wicket: wicket,
};
const lengths = [0, 1.8, 4.2, 6.4, 10];
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);

function PitchMap({
  inn,
  bowler,
  batter,
}: {
  inn: InningsData;
  bowler: number;
  batter: number;
}) {
  const [id, pick] = useState(-1);
  const balls = deliveries(inn.history).filter(
    (d) =>
      (bowler < 0 || d.bowler === bowler) &&
      (batter < 0 || d.read.striker === batter),
  );
  const active = balls.find((d) => d.index === id) ?? balls.at(-1);
  const scale = Math.max(0.75, ...balls.map((d) => Math.abs(d.x) + 0.06));
  const x = (n: number) => 165 + (n * 97) / scale,
    y = (length: number) => 32 + length * 29;
  return (
    <>
      <div className="map-key">
        {Object.entries(keyColors).map(([k, c]) => (
          <span key={k}>
            <i style={{ background: c }} />
            {k}
          </span>
        ))}
      </div>
      <div className="wheel-body">
        <svg
          viewBox="0 0 330 344"
          className="wheel-map pitch-chart"
          aria-label="Bounce points by line and length"
          role="img"
        >
          <defs>
            <linearGradient id="pitch-light">
              <stop stopColor="#000" stopOpacity=".28" />
              <stop offset=".5" stopColor="#fff" stopOpacity=".03" />
              <stop offset="1" stopColor="#000" stopOpacity=".28" />
            </linearGradient>
          </defs>
          <rect
            x="60"
            y="8"
            width="210"
            height="316"
            fill="#142f32"
            stroke="#57717b"
            rx="4"
          />
          {lengths.slice(1).map((end, i) => {
            const a = y(lengths[i]),
              b = y(end),
              zone = lengthZone(end);
            return (
              <g key={end}>
                <rect
                  x="61"
                  y={a}
                  width="208"
                  height={b - a}
                  fill={zone.color}
                  opacity=".18"
                />
                <path
                  d={`M60 ${b}h210`}
                  stroke="#ffffff55"
                  strokeDasharray="4 3"
                />
                <text
                  x="52"
                  y={(a + b) / 2 + 4}
                  fill={zone.color}
                  textAnchor="end"
                >
                  {zone.label}
                </text>
                <text x="278" y={b + 4}>
                  {end} m
                </text>
              </g>
            );
          })}
          <rect
            x="61"
            y="9"
            width="208"
            height="313"
            fill="url(#pitch-light)"
          />
          {[-0.114, 0.114].map((v) => (
            <line
              key={v}
              x1={x(v)}
              x2={x(v)}
              y1="30"
              y2="322"
              stroke="#ffffff70"
              strokeDasharray="4 4"
            />
          ))}
          <path d="M61 32H269" stroke="white" strokeWidth="1.5" />
          {[-0.1, 0, 0.1].map((v) => (
            <line
              key={v}
              x1={x(v)}
              x2={x(v)}
              y1="14"
              y2="26"
              stroke="white"
              strokeWidth="3"
            />
          ))}
          <text x="68" y="24">
            LEG
          </text>
          <text x="236" y="24">
            OFF
          </text>
          <text x="165" y="340" textAnchor="middle" letterSpacing="2">
            BOWLER
          </text>
          {balls.map((d) => (
            <circle
              className="pitch-dot"
              key={d.index}
              cx={x(d.x)}
              cy={y(d.length)}
              r="5.5"
              fill={keyColors[outcome(d)]}
              stroke="#08152c"
              strokeWidth="1.3"
              onClick={() => pick(d.index)}
            >
              <title>
                #{d.index + 1} · {d.name} · {d.length.toFixed(1)} m ·{" "}
                {outcome(d)}
              </title>
            </circle>
          ))}
          {active && (
            <circle
              cx={x(active.x)}
              cy={y(active.length)}
              r="8"
              fill="none"
              pointerEvents="none"
              stroke="white"
              strokeWidth="1.6"
            />
          )}
        </svg>
        <div className="wheel-summary">
          <div className="wheel-total">
            <span>
              Deliveries<b>{balls.length}</b>
            </span>
            <span>
              Dots<b>{balls.filter((d) => outcome(d) === "Dot").length}</b>
            </span>
            <span>
              Wickets<b>{balls.filter((d) => d.read.wicket).length}</b>
            </span>
          </div>
          <h4>Length distribution</h4>
          {lengths.slice(1).map((n) => {
            const zone = lengthZone(n),
              count = balls.filter(
                (d) => lengthZone(d.length).label === zone.label,
              ).length;
            return (
              <div className="wheel-side" key={n}>
                <span>{zone.label}</span>
                <div>
                  <i
                    style={{
                      background: zone.color,
                      width: (100 * count) / (balls.length || 1) + "%",
                    }}
                  />
                </div>
                <b>{count}</b>
              </div>
            );
          })}
          {active ? (
            <div className="wheel-detail">
              <select
                aria-label="Inspect delivery"
                value={active.index}
                onChange={(e) => pick(+e.target.value)}
              >
                {balls.map((d) => (
                  <option key={d.index} value={d.index}>
                    #{d.index + 1} · {inn.bowlers[d.bowler].name} to{" "}
                    {inn.players[d.read.striker].name}
                  </option>
                ))}
              </select>
              <b style={{ color: keyColors[outcome(active)] }}>
                {active.name} · {active.read.releaseKph} km/h
              </b>
              <span>
                {lengthZone(active.length).label} · {active.length.toFixed(1)} m
                · {Math.round(Math.abs(active.x) * 100)} cm{" "}
                {active.x > 0 ? "off" : "leg"}
              </span>
              <span>
                {active.total} {active.total === 1 ? "run" : "runs"}{" "}
                {active.extra} {active.read.wicket ? " · Wicket" : ""}
              </span>
            </div>
          ) : (
            <p className="wheel-empty">
              No bounce points recorded for this selection.
            </p>
          )}
        </div>
      </div>
      <p className="wheel-note">
        Select a bounce to inspect the delivery. Dashed lines mark the stumps’
        width. Off side is on the right for either hand.
      </p>
    </>
  );
}

function Zones({ history }: { history: Read[] }) {
  const data = scoringZones(history);
  const runs = sum(data.map((d) => d.runs)),
    max = Math.max(...data.map((d) => d.runs));
  const [index, select] = useState(-1);
  const current = index < 0 ? data.findIndex((d) => d.runs === max) : index;
  const zone = data[current];
  return (
    <div className="wheel-body">
      <svg
        className="wheel-map zone-map"
        viewBox="-110 -110 220 220"
        role="img"
        aria-label="Runs in eight scoring zones"
      >
        <circle r="98" fill="#102e38" stroke="#385369" />
        {data.map((d, i) => (
          <g
            key={d.name}
            transform={`rotate(${45 * i})`}
            onClick={() => select(i)}
          >
            <path
              d="M-35.58 -85.92 A93 93 0 0 1 35.58 -85.92 L9.57 -23.1 A25 25 0 0 0 -9.57 -23.1Z"
              fill={d.runs === max && max ? "#bbfa57" : "#36dbce"}
              fillOpacity={d.runs ? 0.18 + (0.75 * d.runs) / max : 0.06}
              stroke={current === i ? "white" : "#0d2235"}
              strokeWidth={current === i ? 1.6 : 1}
            />
            <text
              transform={`translate(0 -63) rotate(${-45 * i})`}
              textAnchor="middle"
              y="5"
              fill={max && d.runs / max > 0.64 ? "#082338" : "white"}
            >
              {d.runs}
            </text>
          </g>
        ))}
        <rect x="-5" y="-15" width="10" height="30" fill="#d3ac76" rx="1" />
        <path d="M-6 -12h12M-6 12h12" stroke="white" />
        <g fontSize="6.5" letterSpacing="1" textAnchor="middle" fill="#b5cce1">
          <text y="-102">STRAIGHT</text>
          <text y="107">KEEPER</text>
          <text transform="translate(-102 0) rotate(-90)">LEG SIDE</text>
          <text transform="translate(106 0) rotate(90)">OFF SIDE</text>
        </g>
      </svg>
      <div className="zone-table">
        <h4>Runs off the bat · {runs}</h4>
        {data.map((d, i) => (
          <button
            key={d.name}
            aria-pressed={current === i}
            onClick={() => select(i)}
          >
            {d.name}
            <span>
              <i style={{ width: (100 * d.runs) / (max || 1) + "%" }} />
            </span>
            <b>{d.runs}</b>
            <small>{Math.round((100 * d.runs) / (runs || 1))}%</small>
          </button>
        ))}
        <div className="wheel-detail">
          {sum(data.map((d) => d.shots)) ? (
            <>
              <b>
                {zone.name} · {zone.runs} runs
              </b>
              <span>
                {zone.shots} shots · {zone.boundaries} boundaries
              </span>
            </>
          ) : (
            "Scoring zones appear after the first shot."
          )}
        </div>
      </div>
    </div>
  );
}

function Stands({ inn }: { inn: InningsData }) {
  const stands = partnerships(inn.history);
  if (!stands.length)
    return (
      <p className="wheel-empty">
        Partnerships appear after the first recorded delivery.
      </p>
    );
  return (
    <div className="stand-list">
      {stands.map((s) => (
        <div key={s.wicket}>
          <h4>
            Wicket {s.wicket} · {s.ended ? "Ended" : "Unbroken"}
            <span>{s.extras} extras</span>
          </h4>
          <div className="stand-pair">
            {s.pair.map((p) => (
              <span key={p.id}>
                {inn.players[p.id].name}
                <b>
                  {p.runs} ({p.balls})
                </b>
              </span>
            ))}
            <b>
              {s.runs} <small>({s.balls})</small>
            </b>
          </div>
          <div className="stand-bar">
            {[s.pair[0].runs, s.extras, s.pair[1].runs].map((n, i) => (
              <i
                key={i}
                style={{
                  background: [colors[0], "#afbdd0", colors[1]][i],
                  width: (n / (s.runs || 1)) * 100 + "%",
                }}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function ScoreGraph({
  innings,
  format,
  worm,
}: {
  innings: InningsData[];
  format: number;
  worm: boolean;
}) {
  const [hover, pick] = useState(-1);
  const series = innings
    .filter((i) => i.history.every((r) => r.delivery))
    .map((inn) => ({ ...inn, ...progression(inn.history) }));
  const completed = Math.max(0, ...series.map((i) => i.overs.length));
  if (!completed)
    return (
      <p className="wheel-empty">
        The graph needs an innings with delivery records from the first ball.
      </p>
    );
  const selected = hover < 0 ? completed - 1 : hover;
  const high = Math.max(
    4,
    ...series.flatMap((s) => s.overs.map((o) => (worm ? o.score : o.runs))),
  );
  const step = Math.ceil(high / 4);
  const dx = 640 / format;
  const x = (balls: number) => 48 + (balls / 6) * dx,
    y = (n: number) => 270 - (n * 230) / (step * 4);
  const width = Math.min(46, dx * 0.36);
  return (
    <>
      <div className="map-key">
        {series.map((s) => (
          <span key={s.team}>
            <i style={{ background: colors[s.number - 1] }} />
            {s.team}
          </span>
        ))}
        <span>
          <i style={{ background: wicket }} />
          Wicket
        </span>
      </div>
      <svg
        className="score-graph"
        viewBox="0 0 716 318"
        role="img"
        aria-label={worm ? "Cumulative runs by legal ball" : "Runs per over"}
      >
        <rect
          x={x(6 * selected)}
          y="23"
          width={dx}
          height="247"
          fill="#8bacd51a"
        />
        {[0, 1, 2, 3, 4].map((j) => (
          <g key={j}>
            <path
              d={`M48 ${y(step * j)}h640`}
              stroke="#3b4f69"
              strokeDasharray={j ? "4 4" : "none"}
            />
            <text x="34" y={y(step * j) + 5} textAnchor="end">
              {step * j}
            </text>
          </g>
        ))}
        {worm && (
          <text x="48" y="294" textAnchor="middle">
            0
          </text>
        )}
        {series.map((s, si) => {
          const color = colors[s.number - 1];
          return worm ? (
            <g key={s.team}>
              <polyline
                points={s.points
                  .map((p) => x(p.balls) + "," + y(p.score))
                  .join(" ")}
                fill="none"
                stroke={color}
                strokeWidth="3.8"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {s.points.map((p, i) =>
                p.wicket || i === s.points.length - 1 || p.balls % 6 === 0 ? (
                  <circle
                    key={i}
                    cx={x(p.balls)}
                    cy={y(p.score)}
                    r={p.wicket ? 6 : 4}
                    fill={p.wicket ? wicket : color}
                    stroke="#08182c"
                    strokeWidth="1.5"
                  />
                ) : null,
              )}
            </g>
          ) : (
            <g key={s.team}>
              {s.overs.map((o, i) => {
                const cx =
                  x(i * 6) +
                  dx / 2 +
                  (si - (series.length - 1) / 2) * (width + 3);
                return (
                  <g key={i}>
                    <rect
                      x={cx - width / 2}
                      y={y(o.runs)}
                      height={Math.max(1, 270 - y(o.runs))}
                      width={width}
                      fill={color}
                      rx="3"
                    />
                    <text
                      x={cx}
                      y={y(o.runs) - 8}
                      fill={color}
                      textAnchor="middle"
                    >
                      {o.runs}
                    </text>
                    {o.wickets > 0 && (
                      <g>
                        <circle
                          cx={cx}
                          cy={y(o.runs) - 29}
                          r="10"
                          fill={wicket}
                        />
                        <text
                          textAnchor="middle"
                          x={cx}
                          y={y(o.runs) - 24}
                          fill="#1b1323"
                        >
                          {o.wickets}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </g>
          );
        })}
        {Array.from({ length: format }, (_, i) => (
          <g key={i}>
            <text
              x={x(6 * i) + dx * (worm ? 1 : 0.5)}
              y="294"
              textAnchor="middle"
            >
              {i + 1}
            </text>
            {i < completed && (
              <rect
                x={x(6 * i)}
                y="0"
                width={dx}
                height="300"
                fill="transparent"
                cursor="pointer"
                onPointerEnter={() => pick(i)}
                onClick={() => pick(i)}
              />
            )}
          </g>
        ))}
        <text x="368" y="315" textAnchor="middle" letterSpacing="2">
          OVERS
        </text>
      </svg>
      <div className="graph-detail">
        <select
          aria-label="Inspect over"
          value={selected}
          onChange={(e) => pick(+e.target.value)}
        >
          {Array.from({ length: completed }, (_, i) => (
            <option key={i} value={i}>
              Over {i + 1}
            </option>
          ))}
        </select>
        {series.map((s) => {
          const o = s.overs[selected];
          return (
            <span key={s.team}>
              <b style={{ color: colors[s.number - 1] }}>{s.short}</b>{" "}
              {o
                ? `${o.score}/${o.lost} (${overs(o.balls)}) · +${o.runs} runs · ${o.wickets} wkts`
                : "—"}
            </span>
          );
        })}
      </div>
      <p className="wheel-note">
        {worm
          ? "Cumulative runs by legal ball. Wides and no-balls add runs without advancing the over."
          : "Runs per over including extras. Pink circles count wickets."}{" "}
        Select an over for the breakdown.
      </p>
    </>
  );
}

export function MatchAnalysis({
  innings,
  format,
  initial,
}: {
  innings: InningsData[];
  format: number;
  initial: string;
}) {
  const [tab, setTab] = useState(initial);
  const [index, choose] = useState(innings.length - 1);
  const [batter, setBat] = useState(-1),
    [bowler, setBowl] = useState(-1);
  const inn = innings[index];
  const graph = tab === "Worm" || tab === "Manhattan";
  const legacy = (graph ? innings : [inn]).some((i) =>
    i.history.some((r) => !r.delivery),
  );
  return (
    <div className="wheel match-analysis">
      <div className="analysis-tabs">
        {tabs.map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      {tab === "Wagon wheel" ? (
        <WagonWheel innings={innings} />
      ) : (
        <>
          {!graph && (
            <div className="wheel-filters">
              <select
                aria-label="Analysis innings"
                value={index}
                onChange={(e) => {
                  choose(+e.target.value);
                  setBat(-1);
                  setBowl(-1);
                }}
              >
                {innings.map((s, i) => (
                  <option key={i} value={i}>
                    {s.number === 1 ? "1st" : "2nd"} · {s.team}
                  </option>
                ))}
              </select>
              {tab === "Pitch map" && (
                <select
                  aria-label="Analysis bowler"
                  value={bowler}
                  onChange={(e) => setBowl(+e.target.value)}
                >
                  <option value="-1">All bowlers</option>
                  {[
                    ...new Set(deliveries(inn.history).map((d) => d.bowler)),
                  ].map((id) => (
                    <option key={id} value={id}>
                      {inn.bowlers[id].name}
                    </option>
                  ))}
                </select>
              )}
              {tab !== "Partnerships" && (
                <select
                  aria-label="Analysis batter"
                  value={batter}
                  onChange={(e) => setBat(+e.target.value)}
                >
                  <option value="-1">All batters</option>
                  {[...new Set(inn.history.map((r) => r.striker))].map((id) => (
                    <option key={id} value={id}>
                      {inn.players[id].name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
          {legacy && tab !== "Scoring zones" && (
            <p className="wheel-note">
              {graph
                ? "Innings missing delivery records are excluded."
                : "Only deliveries saved since the update are included."}
            </p>
          )}
          {graph ? (
            <ScoreGraph
              innings={innings}
              format={format}
              worm={tab === "Worm"}
            />
          ) : tab === "Pitch map" ? (
            <PitchMap
              key={index + "-" + bowler + "-" + batter}
              inn={inn}
              bowler={bowler}
              batter={batter}
            />
          ) : tab === "Scoring zones" ? (
            <Zones
              key={index + "-" + batter}
              history={inn.history.filter(
                (r) => batter < 0 || r.striker === batter,
              )}
            />
          ) : (
            <Stands inn={inn} />
          )}
        </>
      )}
    </div>
  );
}
