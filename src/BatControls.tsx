import React, { useRef } from "react";
import { shots, stockPower } from "./contact";
import { radius, type Point } from "./field";
import { RotateCcw } from "lucide-react";

interface Props {
  points: Point[];
  direction?: number;
  shot: string;
  power: number;
  disabled: boolean;
  aim: (angle?: number) => void;
  setPower: (power: number) => void;
}

export function BatControls({
  points,
  direction,
  shot,
  power,
  disabled,
  aim,
  setPower,
}: Props) {
  const drag = useRef<number | null>(null);
  const angle = direction ?? shots[shot]?.[0];
  const degrees = Math.round(((angle ?? 0) * 180) / Math.PI);
  const label =
    angle == null
      ? "Auto"
      : Math.abs(degrees) +
        "°" +
        (degrees === 0 || Math.abs(degrees) === 180
          ? ""
          : degrees < 0
            ? " leg"
            : " off");
  function steer(e: React.PointerEvent<HTMLDivElement>) {
    if (disabled || e.pointerId !== drag.current) return;
    const r = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - r.left - r.width / 2;
    const dy = e.clientY - r.top - r.height / 2;
    aim(Math.hypot(dx, dy) < r.width * 0.09 ? undefined : Math.atan2(dx, -dy));
  }
  return (
    <div className="bat-controls" data-locked={disabled}>
      <div className="aim-title">
        <b>Shot aim</b>
        <span>{label}</span>
      </div>
      <div
        className="aim-stick"
        role="slider"
        aria-label="Shot joystick"
        aria-valuemin={-180}
        aria-valuemax={180}
        aria-valuenow={degrees}
        aria-valuetext={label}
        aria-disabled={disabled}
        tabIndex={disabled ? -1 : 0}
        title="Drag to aim · Tap centre for Auto · Arrow keys rotate"
        onPointerDown={(e) => {
          if (disabled || !e.isPrimary || e.button !== 0) return;
          drag.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          steer(e);
        }}
        onPointerMove={steer}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
        onPointerUp={(e) => {
          steer(e);
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
        onKeyDown={(e) => {
          if (disabled) return;
          if (e.key === "Home") aim(0);
          else if (e.key === "End") aim(Math.PI);
          else if (e.key === "Delete" || e.key === "Backspace") aim();
          else if (
            ["ArrowUp", "ArrowRight", "ArrowLeft", "ArrowDown"].includes(e.key)
          ) {
            const step = e.shiftKey ? 15 : 1;
            const a =
              ((degrees +
                (e.key === "ArrowRight" || e.key === "ArrowUp"
                  ? step
                  : -step)) *
                Math.PI) /
              180;
            aim(Math.atan2(Math.sin(a), Math.cos(a)));
          } else return;
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        <svg viewBox="-60 -60 120 120" aria-hidden="true">
          <circle r="56" fill="#0b192b" stroke="#476078" />
          <circle r="44" fill="#173737" stroke="#41716c" />
          <circle
            r="19"
            fill="#20504a"
            stroke="#9bc5bc"
            strokeDasharray="2 3"
            strokeOpacity=".6"
          />
          {Array.from({ length: 36 }, (_, i) => (
            <path
              key={i}
              d={i % 9 === 0 ? "M0 -56v9" : "M0 -54v4"}
              transform={"rotate(" + i * 10 + ")"}
              stroke={i % 9 === 0 ? "#cbdae9" : "#476078"}
              strokeWidth="1.5"
            />
          ))}
          <path d="M-44 0H44 M0 -44V44" stroke="#b7ebda" opacity=".18" />
          <path d="M-4 0v-12h8V0" fill="#ceb992" opacity=".7" />
          {points.map(([x, y], i) => (
            <circle
              key={i}
              cx={(x * 43) / radius}
              cy={(-(y + 10) * 43) / radius}
              r="2.4"
              fill="#ffb765"
              stroke="#1e2632"
            />
          ))}
          {angle != null && (
            <g transform={"rotate(" + (angle * 180) / Math.PI + ")"}>
              <path d="M0 0L-8 -45L8 -45Z" fill="#bcfa57" opacity=".21" />
              <path d="M0 0V-49" stroke="#bcfa57" strokeWidth="2" />
              <path d="M0 -57L-5 -48H5Z" fill="#bcfa57" />
            </g>
          )}
          <circle r="4" stroke="#ffffff99" fill="#0f1d30" />
          <g
            transform={
              angle == null
                ? ""
                : "translate(" +
                  Math.sin(angle) * 34 +
                  " " +
                  -Math.cos(angle) * 34 +
                  ")"
            }
          >
            <circle r="10" fill="#101928" stroke="#bcfa57" strokeWidth="1.5" />
            <circle r="6" fill="#bcfa57" />
          </g>
        </svg>
      </div>
      <div className="bat-power">
        <label>
          <span>Power</span>
          <b>{power}%</b>
          <input
            type="range"
            aria-label="Shot power"
            aria-valuetext={power + "%"}
            min="0"
            max="100"
            step="1"
            value={power}
            style={{ "--power": power + "%" } as React.CSSProperties}
            disabled={disabled}
            onChange={(e) => setPower(e.target.valueAsNumber)}
            onKeyDown={(e) => {
              if (e.key.startsWith("Arrow")) e.stopPropagation();
            }}
          />
        </label>
        <div className="power-actions">
          <span>
            {power < 40
              ? "Soft hands"
              : power <= stockPower
                ? "Controlled"
                : "Aggressive"}
          </span>
          <button
            type="button"
            title="Reset aim and power"
            aria-label="Reset aim and power"
            disabled={disabled}
            onClick={() => {
              aim();
              setPower(stockPower);
            }}
          >
            <RotateCcw size={12} />
            Reset
          </button>
        </div>
      </div>
    </div>
  );
}
