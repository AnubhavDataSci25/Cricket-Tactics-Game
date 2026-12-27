import type { Read } from "./tactics";
import { polar } from "./field";
import { useState, useRef } from "react";
import { readJsonStorage, writeJsonStorage } from "./storage";
import { Check, Save, RotateCcw } from "lucide-react";
import {
  behind,
  hand,
  invalid,
  names,
  outside,
  preset,
  type Formation,
  type Point,
} from "./field";
import type { Player } from "./engine";

type Props = {
  current: Formation;
  players: Player[];
  shots: Read[];
  pp: boolean;
  bat: Player;
  editable: boolean;
  reason: string;
  apply: (f: Formation) => void;
};
export function FieldBoard({
  current,
  players,
  shots,
  pp,
  bat,
  editable,
  reason,
  apply,
}: Props) {
  const [draft, setDraft] = useState(current),
    [selected, select] = useState(0);
  const [saved, store] = useState<Formation[]>(() =>
    readJsonStorage<Formation[]>("ct-fields", []),
  );
  const [name, setName] = useState(""),
    [note, setNote] = useState("");
  const drag = useRef<number | null>(null);
  const sign = hand(bat.left);
  const pts = draft.points,
    warning = invalid(pts, pp);
  function move(i: number, x: number, y: number) {
    if (!editable) return;
    if (i === 9) {
      x = Math.max(-6, Math.min(6, x));
      y = Math.min(-15, Math.max(-29, y));
    }
    const scale = Math.min(1, 70.25 / Math.hypot(x, y));
    const point: Point = [Math.round(x * scale), Math.round(y * scale)];
    setDraft({
      name: "Custom",
      points: pts.map((p, j) => (j === i ? point : p)),
    });
    setNote("");
  }
  function locate(svg: SVGSVGElement, x: number, y: number, i: number) {
    const p = new DOMPoint(x, y).matrixTransform(svg.getScreenCTM()!.inverse());
    move(i, p.x * sign, -p.y);
  }
  function save() {
    const title = name.trim();
    const next = [
      { ...draft, name: title },
      ...saved.filter((f) => f.name !== title),
    ];
    writeJsonStorage("ct-fields", next);
    store(next);
    setDraft(next[0]);
    setNote("Saved " + title);
    setName("");
  }
  return (
    <div className="board">
      <div>
        <div className="fieldhead">
          <b>{bat.name}</b>
          <small>{bat.left ? "Left" : "Right"}-handed</small>
        </div>
        <svg
          className="oval"
          viewBox="-81 -81 162 162"
          aria-label="Cricket field"
          onPointerDown={(e) => {
            const id = (e.target as Element)
              .closest("[data-player]")
              ?.getAttribute("data-player");
            if (id !== undefined && id !== null) {
              if (editable) drag.current = Number(id);
              select(Number(id));
              e.currentTarget.setPointerCapture(e.pointerId);
            } else locate(e.currentTarget, e.clientX, e.clientY, selected);
          }}
          onPointerMove={(e) => {
            if (drag.current !== null)
              locate(e.currentTarget, e.clientX, e.clientY, drag.current);
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
        >
          <defs>
            <pattern
              id="grass"
              width="24"
              height="24"
              patternUnits="userSpaceOnUse"
            >
              <rect width="24" height="24" fill="#156543" />
              <rect width="12" height="24" fill="#19734c" />
            </pattern>
          </defs>
          <circle r="78" fill="#0e4937" />
          <circle
            r="75"
            fill="url(#grass)"
            stroke="#daf6cb"
            strokeWidth=".65"
          />
          <rect
            x="-27.5"
            y="-37.5"
            width="55"
            height="75"
            rx="27.5"
            strokeDasharray="2 1.6"
            stroke="#ecffdc"
            strokeWidth=".55"
            fill="#acff8920"
          />
          <path
            d="M-69 10H69"
            stroke="#fff5"
            strokeWidth=".4"
            strokeDasharray="1 2"
          />
          <rect x="-3" y="-12" width="6" height="24" fill="#dcba80" />
          <path d="M-3 -9h6M-3 9h6" stroke="white" strokeWidth=".6" />
          {shots.map((r, i) => {
            const [x, y] = polar(r.angle, r.travel!);
            const color = r.runs >= 4 ? "#d0ff60" : "#ffffff";
            return (
              <g key={i} pointerEvents="none">
                <line
                  x1="0"
                  y1="10"
                  x2={x * sign}
                  y2={-y}
                  stroke={color}
                  strokeWidth=".85"
                  opacity=".84"
                />
                <circle cx={x * sign} cy={-y} r="1.2" fill={color} />
              </g>
            );
          })}
          <circle
            cy="10"
            r="2.5"
            fill={editable ? "#ffbd40" : "#4a95ff"}
            stroke="white"
            strokeWidth=".5"
          />
          <circle
            cy="-14"
            r="2.4"
            fill={editable ? "#4a95ff" : "#ffbd40"}
            stroke="white"
            strokeWidth=".5"
          />
          <g textAnchor="middle" fontSize="4" fontWeight="700" fill="#ffffffa8">
            <text x={-sign * 45} y="3">
              LEG
            </text>
            <text x={sign * 45} y="3">
              OFF
            </text>
            <text y="-51">STRAIGHT</text>
          </g>
          {pts.map(([x, y], i) => (
            <g
              key={i}
              data-player={i}
              transform={"translate(" + x * sign + " " + -y + ")"}
              role="button"
              aria-label={i === 9 ? "Keeper" : "Fielder " + (i + 1)}
              tabIndex={0}
              onKeyDown={(e) => {
                const d: Record<string, number[]> = {
                  ArrowLeft: [-sign, 0],
                  ArrowRight: [sign, 0],
                  ArrowUp: [0, 1],
                  ArrowDown: [0, -1],
                };
                if (d[e.key]) {
                  e.preventDefault();
                  select(i);
                  move(i, x + d[e.key][0] * 2, y + d[e.key][1] * 2);
                }
                if (e.key === "Enter") select(i);
              }}
            >
              <circle r="5.3" fill="transparent" />
              {selected === i && (
                <circle r="5.1" stroke="#c4ff65" strokeWidth="1" fill="none" />
              )}
              <circle
                r="3.8"
                fill={editable ? "#1864d5" : "#ffb639"}
                stroke="#fff"
                strokeWidth=".65"
              />
              <text
                textAnchor="middle"
                y="1.45"
                fontSize="4"
                fontWeight="800"
                fill={editable ? "white" : "#132033"}
              >
                {i === 9 ? "K" : i + 1}
              </text>
            </g>
          ))}
        </svg>
        <div className="fieldhead">
          <small>{pp ? "Powerplay" : "Open field"}</small>
          <b>
            Outside {pts.filter(outside).length}/{pp ? 2 : 5}
          </b>
          <b>Leg behind square {pts.slice(0, 9).filter(behind).length}/2</b>
        </div>
      </div>
      <div className="choices">
        <div className="abilities">
          <b>
            {selected === 9 ? "K" : selected + 1} · {players[selected].name} ·{" "}
            {players[selected].energy}% energy
          </b>
          <small>
            Speed {players[selected].speed} · Reaction{" "}
            {players[selected].reaction} · Catch {players[selected].catching}
          </small>
          <small>
            Agility {players[selected].agility} · Arm {players[selected].arm} ·
            Accuracy {players[selected].throwing}
          </small>
        </div>
        {shots.length > 0 && (
          <div className="shots">
            Recent scoring shots <b>● Boundaries</b> ● Other runs
          </div>
        )}
        <h3>{editable ? "Formation" : draft.name}</h3>
        {editable ? (
          <>
            <div className="presets">
              {names.map((n, i) => (
                <button
                  key={n}
                  className={draft.name === n ? "active" : ""}
                  onClick={() => {
                    setDraft(preset(i, pp));
                    setNote("");
                  }}
                >
                  {n}
                </button>
              ))}
              <button
                onClick={() => {
                  setDraft(current);
                  setNote("");
                }}
              >
                <RotateCcw />
                Reset
              </button>
            </div>
            <p>
              Drag a player or select one and tap the grass. K is the keeper.
              Positions mirror for left-handers.
            </p>
            <div className="savefield">
              <input
                aria-label="Formation name"
                maxLength={22}
                placeholder="Formation name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setNote("");
                }}
              />
              <button
                title="Save formation"
                disabled={
                  !name.trim() || !!warning || names.includes(name.trim())
                }
                onClick={save}
              >
                <Save />
                {saved.some((f) => f.name === name.trim()) ? "Update" : "Save"}
              </button>
            </div>
            {saved.length > 0 && (
              <select
                aria-label="Saved formations"
                value=""
                onChange={(e) => {
                  setDraft(saved[Number(e.target.value)]);
                  setNote("");
                }}
              >
                <option disabled value="">
                  Load saved field
                </option>
                {saved.map((s, i) => (
                  <option key={s.name} value={i}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
            <div aria-live="polite" className={warning ? "warning" : "valid"}>
              {warning || note || "Legal field · " + draft.name}
            </div>
            <button
              className="primary"
              disabled={!!warning}
              onClick={() => apply(draft)}
            >
              <Check />
              Apply field
            </button>
          </>
        ) : (
          <>
            <p>{reason}</p>
            <h3>Finding gaps</h3>
            <p>
              Move toward the off side to aim off, or toward leg to aim leg. The
              bowler’s line and your timing affect the final angle.
            </p>
            <p>
              Ground shots can beat a deep field for singles. A loft can clear
              the ring but risks a catch near the landing point.
            </p>
            <button className="primary" onClick={() => apply(current)}>
              Back to batting
            </button>
          </>
        )}
      </div>
    </div>
  );
}
