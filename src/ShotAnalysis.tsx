import { useImperativeHandle, useState, type Ref } from "react";
import { Gauge, MoveUpRight, Radar, ChartNoAxesCombined } from "lucide-react";
import { legend, shotTypes, wagonShots, type ShotType } from "./shotMetrics";
import type { Read } from "./tactics";
import type { Player } from "./engine";

type Reading = { speed?: number; distance?: number; projected?: boolean };
export type StatsHandle = { show: (reading: Reading) => void };

export function DeliveryStrip({
  ref,
  busy,
  last,
  open,
  analyze,
}: {
  ref: Ref<StatsHandle>;
  busy: boolean;
  last: Reading;
  open: () => void;
  analyze: () => void;
}) {
  const [live, update] = useState<Reading>({});
  // Isolate the frequently changing distance from the match and 3D renderer.
  useImperativeHandle(ref, () => ({ show: update }), []);
  const { speed, distance, projected } = busy ? live : last;
  return (
    <div className="delivery-strip">
      <div className="reading">
        <Gauge />
        <span>Ball speed</span>
        <b title="Speed at release" data-testid="ball-speed">
          {speed ?? "—"} <small>km/h</small>
        </b>
      </div>
      <div className="reading">
        <MoveUpRight />
        <span>{projected ? "Est. carry" : "Shot distance"}</span>
        <b data-testid="shot-distance">
          {distance != null ? Math.round(distance) : "—"} <small>m</small>
        </b>
      </div>
      <button onClick={open} disabled={busy} title="Wagon wheel (W)">
        <Radar /> Wagon wheel
      </button>
      <button onClick={analyze} disabled={busy} title="Match analysis (A)">
        <ChartNoAxesCombined /> Analysis
      </button>
    </div>
  );
}

export type InningsShots = {
  number: number;
  team: string;
  players: Player[];
  history: Read[];
};

export function WagonWheel({ innings }: { innings: InningsShots[] }) {
  const [index, chooseInnings] = useState(innings.length - 1);
  const [batter, chooseBatter] = useState(-1);
  const [filter, setFilter] = useState<ShotType | null>(null);
  const [selected, pick] = useState(-1);
  const { history, players } = innings[index];
  const batters = Array.from(new Set(history.map((r) => r.striker)));
  const shots = wagonShots(history).filter(
    (s) => batter < 0 || s.read.striker === batter,
  );
  const shown = shots.filter((s) => !filter || s.type === filter);
  const active = shown.find((s) => s.id === selected) ?? shown.at(-1);
  const runs = shown.reduce((sum, s) => sum + s.runs, 0);
  const longest = Math.max(0, ...shown.map((s) => s.distance));
  const sides = ["Leg", "Straight", "Off"].map((side) => ({
    side,
    runs: shown
      .filter((s) => s.side === side)
      .reduce((sum, s) => sum + s.runs, 0),
  }));
  return (
    <div className="wheel">
      <div className="wheel-filters">
        <select
          aria-label="Wagon wheel innings"
          value={index}
          onChange={(e) => {
            chooseInnings(+e.target.value);
            chooseBatter(-1);
            setFilter(null);
            pick(-1);
          }}
        >
          {innings.map((inn, i) => (
            <option value={i} key={i}>
              {inn.number === 1 ? "1st" : "2nd"} · {inn.team}
            </option>
          ))}
        </select>
        <select
          aria-label="Wagon wheel batter"
          value={batter}
          onChange={(e) => {
            chooseBatter(+e.target.value);
            pick(-1);
            setFilter(null);
          }}
        >
          <option value={-1}>All batters</option>
          {batters.map((id) => (
            <option value={id} key={id}>
              {players[id].name}
            </option>
          ))}
        </select>
      </div>
      <div className="wheel-key" role="group" aria-label="Filter by runs">
        <button
          aria-pressed={filter === null}
          onClick={() => {
            setFilter(null);
            pick(-1);
          }}
        >
          All
        </button>
        {legend.map((type) => (
          <button
            key={type}
            aria-pressed={filter === type}
            disabled={!shots.some((s) => s.type === type)}
            onClick={() => {
              setFilter(type === filter ? null : type);
              pick(-1);
            }}
          >
            <i style={{ background: shotTypes[type] }} />
            {type}
          </button>
        ))}
      </div>
      <div className="wheel-body">
        <svg
          className="wheel-map"
          viewBox="-91 -91 182 182"
          role="group"
          aria-label="Shot directions from the striker"
        >
          <defs>
            <pattern
              id="wheel-grass"
              width="20"
              height="20"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(22)"
            >
              <rect width="20" height="20" fill="#104332" />
              <rect width="10" height="20" fill="#154c3a" />
            </pattern>
            <radialGradient id="wheel-shade">
              <stop stopColor="#062535" stopOpacity="0" />
              <stop offset="1" stopColor="#051e2e" stopOpacity=".42" />
            </radialGradient>
          </defs>
          <circle r="78" fill="#233e4d" stroke="#486679" strokeWidth=".4" />
          <circle
            r="75"
            fill="url(#wheel-grass)"
            stroke="#c7e8c5"
            strokeWidth=".7"
          />
          <circle r="75" fill="url(#wheel-shade)" />
          <rect
            x="-27.5"
            y="-37.5"
            width="55"
            height="75"
            rx="27.5"
            fill="#b2ffac0f"
            stroke="#ecffdcaa"
            strokeWidth=".55"
            strokeDasharray="2 1.6"
          />
          <path
            d="M-74 10H74M0-75V75M-47-58L48 57M47-58L-48 57"
            fill="none"
            stroke="#d0fffa44"
            strokeDasharray="1.5 2"
            strokeWidth=".45"
          />
          <rect x="-3" y="-12" width="6" height="24" fill="#c99f64" rx=".6" />
          <path d="M-3 -9h6 M-3 9h6" stroke="white" strokeWidth=".6" />
          <g
            textAnchor="middle"
            fill="#c2d4e7"
            fontWeight="750"
            fontSize="4.6"
            letterSpacing=".75"
          >
            <text y="-82">STRAIGHT</text>
            <text y="86">KEEPER</text>
            <text transform="translate(-82 0) rotate(-90)">LEG SIDE</text>
            <text transform="translate(85 0) rotate(90)">OFF SIDE</text>
          </g>
          {shown.map((s) => {
            const color = shotTypes[s.type];
            const focused = s === active;
            const label =
              players[s.read.striker].name +
              " · " +
              s.read.contact!.shot +
              " · " +
              s.runs +
              " runs · " +
              Math.round(s.distance) +
              " m";
            return (
              <g
                key={s.id}
                className="wheel-line"
                role="button"
                tabIndex={0}
                aria-label={label}
                aria-pressed={focused}
                onClick={() => pick(s.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    pick(s.id);
                  }
                }}
              >
                <title>{label}</title>
                <path
                  d={`M0 10L${s.x} ${s.y}`}
                  stroke="transparent"
                  strokeWidth="5"
                />
                <line
                  y1="10"
                  x2={s.x}
                  y2={s.y}
                  stroke={color}
                  strokeWidth={focused ? 1.5 : 0.95}
                  opacity={focused ? 1 : 0.78}
                />
                <circle
                  cx={s.x}
                  cy={s.y}
                  r={focused ? 2.25 : 1.55}
                  fill={color}
                  stroke={focused ? "white" : "#092e2e"}
                  strokeWidth=".6"
                />
              </g>
            );
          })}
          <circle cy="10" r="1.9" fill="white" pointerEvents="none" />
        </svg>
        <div className="wheel-summary">
          <div className="wheel-total">
            <span>
              Bat runs<b>{runs}</b>
            </span>
            <span>
              Shots<b>{shown.length}</b>
            </span>
            <span>
              Longest<b>{longest ? Math.round(longest) + " m" : "—"}</b>
            </span>
          </div>
          <h4>Runs by direction</h4>
          {sides.map(({ side, runs: n }) => (
            <div className="wheel-side" key={side}>
              <span>{side}</span>
              <div>
                <i style={{ width: (runs ? (n / runs) * 100 : 0) + "%" }} />
              </div>
              <b>{n}</b>
            </div>
          ))}
          {active ? (
            <div className="wheel-detail">
              <select
                aria-label="Inspect shot"
                value={active.id}
                onChange={(e) => pick(+e.target.value)}
              >
                {shown.map((s) => (
                  <option key={s.id} value={s.id}>
                    #{s.id + 1} · {players[s.read.striker].name} · {s.runs} run
                    {s.runs === 1 ? "" : "s"}
                  </option>
                ))}
              </select>
              <b style={{ color: shotTypes[active.type] }}>
                {active.read.contact!.shot} · {Math.round(active.distance)} m
                {active.read.carry ? " est." : ""}
              </b>
              <span>
                {active.read.contact!.label} · {active.zone}
              </span>
              {active.read.releaseKph && (
                <span>{active.read.releaseKph} km/h delivery</span>
              )}
            </div>
          ) : (
            <p className="wheel-empty">
              Shots appear here after the first ball hit into the field.
            </p>
          )}
        </div>
      </div>
      <p className="wheel-note">
        Select a line to inspect a shot. Off side is always on the right. Sixes
        are drawn to the rope with estimated carry shown in metres.
      </p>
    </div>
  );
}
