import React, { useRef } from "react";
import { RotateCcw, Crosshair } from "lucide-react";
import {
  PITCH_MAX_LENGTH,
  PITCH_MAX_LINE,
  PITCH_MIN_LENGTH,
  clampPitchTarget,
  lengthZone,
} from "./crease";

interface PitchLocatorProps {
  line: number;
  length: number;
  onChange?: (line: number, length: number) => void;
  onReset?: () => void;
  readOnly?: boolean;
  empty?: boolean;
}

export function PitchLocator({
  line,
  length,
  onChange,
  onReset,
  readOnly,
  empty,
}: PitchLocatorProps) {
  const padRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  function pickFromPointer(e: React.PointerEvent<HTMLDivElement>) {
    const el = padRef.current;
    if (!el || readOnly) return;
    const rect = el.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width); // 0..1 (left=leg, right=off)
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height); // 0..1 (top=yorker/stumps, bottom=short)
    const rawLine = (nx * 2 - 1) * PITCH_MAX_LINE;
    const rawLength =
      PITCH_MIN_LENGTH + ny * (PITCH_MAX_LENGTH - PITCH_MIN_LENGTH);
    const clamped = clampPitchTarget(rawLine, rawLength);
    onChange?.(
      Number(clamped.line.toFixed(2)),
      Number(clamped.length.toFixed(2)),
    );
  }

  const pctX = ((line + PITCH_MAX_LINE) / (PITCH_MAX_LINE * 2)) * 100;
  const pctY =
    ((length - PITCH_MIN_LENGTH) / (PITCH_MAX_LENGTH - PITCH_MIN_LENGTH)) * 100;
  const zone = lengthZone(length);

  return (
    <div className="pitch-locator">
      <div className="pitch-locator-head">
        <span className="pitch-locator-title">
          <Crosshair size={13} /> {onChange ? "Pitch target" : "Last bounce"}
        </span>
        {!empty && (
          <span
            className="pitch-locator-zone"
            style={{ color: zone.color, borderColor: zone.color + "66" }}
          >
            {zone.label} · {length.toFixed(1)}m
          </span>
        )}
        {onReset && (
          <button
            type="button"
            className="pitch-locator-reset"
            title="Reset to delivery default"
            onClick={onReset}
          >
            <RotateCcw size={12} />
          </button>
        )}
      </div>
      <div
        ref={padRef}
        className="pitch-locator-pad"
        role={readOnly ? "img" : "slider"}
        tabIndex={readOnly ? -1 : 0}
        aria-valuenow={length}
        aria-valuemin={PITCH_MIN_LENGTH}
        aria-valuemax={PITCH_MAX_LENGTH}
        onKeyDown={(e) => {
          if (readOnly || !e.key.startsWith("Arrow")) return;
          e.preventDefault();
          const t = clampPitchTarget(
            line +
              Number(e.key === "ArrowRight") -
              Number(e.key === "ArrowLeft"),
            length +
              0.25 *
                (Number(e.key === "ArrowDown") - Number(e.key === "ArrowUp")),
          );
          onChange?.(t.line, t.length);
        }}
        aria-label="Ball bounce target locator"
        aria-valuetext={`${zone.label}, ${length.toFixed(1)}m, line ${line.toFixed(1)}`}
        onPointerDown={(e) => {
          if (readOnly) return;
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          pickFromPointer(e);
        }}
        onPointerMove={(e) => {
          if (dragging.current) pickFromPointer(e);
        }}
        onPointerUp={() => {
          dragging.current = false;
        }}
        onPointerCancel={() => {
          dragging.current = false;
        }}
      >
        <div className="pl-zone pl-zone--yorker">Yorker</div>
        <div className="pl-zone pl-zone--full">Full</div>
        <div className="pl-zone pl-zone--good">Good</div>
        <div className="pl-zone pl-zone--short">Short</div>
        <div className="pl-lane" />
        <div className="pl-stumps" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <div className="pl-crease" aria-hidden="true" />
        {!empty && (
          <div
            className="pl-marker"
            style={{
              left: `clamp(10px, ${pctX}%, 100% - 10px)`,
              top: `clamp(10px, ${pctY}%, 100% - 10px)`,
              borderColor: zone.color,
              boxShadow: `0 0 10px ${zone.color}`,
            }}
          >
            <span style={{ background: zone.color }} />
          </div>
        )}
        <span className="pl-lbl pl-lbl--l">LEG</span>
        <span className="pl-lbl pl-lbl--r">OFF</span>
      </div>
    </div>
  );
}
