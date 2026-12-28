import { useState } from "react";
import { Activity, ChevronRight, RotateCcw } from "lucide-react";
import { memorySize, type Dynamics, type Memory } from "./adaptive";
import "./dynamics.css";

function Meter({
  label,
  value,
  pressure = false,
}: {
  label: string;
  value: number;
  pressure?: boolean;
}) {
  const color = pressure
    ? value >= 70
      ? "#ff8494"
      : value >= 45
        ? "#ffca68"
        : "#7bd8ff"
    : value < 35
      ? "#ffad78"
      : value >= 65
        ? "#bcfa57"
        : "#78daed";
  return (
    <span className="form-meter">
      <span>{label}</span>
      <b style={{ color }}>{value}</b>
      <span className="form-track">
        <i style={{ background: color, width: value + "%" }} />
      </span>
    </span>
  );
}

export function DynamicsButton({
  mind,
  bat,
  busy,
  open,
}: {
  mind: Dynamics;
  bat: boolean;
  busy: boolean;
  open: () => void;
}) {
  const note = mind.batting?.note || mind.bowling?.note;
  return (
    <button
      className="form-button"
      title="Match dynamics"
      onClick={open}
      disabled={busy}
    >
      <Meter label="Confidence" value={mind.form} />
      <Meter label="Rhythm" value={mind.spell} />
      <Meter
        label="Pressure"
        value={bat ? mind.stress.bat : mind.stress.bowl}
        pressure
      />
      <span className="form-read">
        <Activity />
        <span>{note || "AI observing your play"}</span>
        <ChevronRight />
      </span>
    </button>
  );
}

export function DynamicsReport({
  mind,
  memory,
  batter,
  bowler,
  bat,
  level,
  reset,
}: {
  mind: Dynamics;
  memory: Memory;
  batter: string;
  bowler: string;
  bat: boolean;
  level: string;
  reset: () => void;
}) {
  const [cleared, setCleared] = useState(false);
  const note = mind.batting?.note || mind.bowling?.note;
  const count = bat ? memory.batting.length : memory.bowling.length;
  return (
    <div className="form-report">
      <div className="form-call">
        <h4>
          <Activity />
          {level} AI · Your {bat ? "batting" : "bowling"}
        </h4>
        <b>
          {note || (count < 4 ? "Learning your patterns" : "No clear pattern")}
        </b>
        <span>
          {count} recent{" "}
          {bat
            ? count === 1
              ? "swing"
              : "swings"
            : count === 1
              ? "delivery"
              : "deliveries"}{" "}
          ·{" "}
          {note
            ? "Change your approach to catch the AI out."
            : "Recent play counts most."}
        </span>
      </div>
      <Meter label={batter + " · Confidence"} value={mind.form} />
      <p>
        Scoring and clean contact build confidence. Edges and misses make the
        next swing less forgiving.
      </p>
      <Meter label={bowler + " · Rhythm"} value={mind.spell} />
      <p>
        Accurate releases, dots and wickets improve control. Boundaries and
        illegal deliveries break rhythm.
      </p>
      <div className="pressure-pair">
        <Meter label="Batting pressure" value={mind.stress.bat} pressure />
        <Meter label="Bowling pressure" value={mind.stress.bowl} pressure />
      </div>
      <p>
        The chase, balls left and recent wickets or boundaries affect each side.
        High pressure tightens batting timing and reduces bowling accuracy. The
        scoreboard shows your side’s pressure.
      </p>
      <div className="form-reset">
        <span>
          Pro and Expert share up to {memorySize} swings and {memorySize}{" "}
          deliveries on this device across matches. Clearing both keeps the
          score and player form.
        </span>
        <button
          onClick={() => {
            reset();
            setCleared(true);
          }}
          disabled={!memory.batting.length && !memory.bowling.length}
        >
          <RotateCcw />
          {cleared ? "Patterns cleared" : "Clear learned patterns"}
        </button>
      </div>
    </div>
  );
}
