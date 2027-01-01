import { useRef, useEffect, useState } from "react";
import type { Delivery } from "./physics";
import type { Contact } from "./contact";
import type { CreaseCheck } from "./thirdUmpire";
import { reviewScene } from "./reviewScene";
import {
  duration,
  keyFrame,
  replayOffset,
  edgeSignal,
  type ReplayMode,
} from "./replayClock";

export function ReviewPlayer({
  delivery,
  contact,
  crease,
  tracking,
  verdict,
  night = false,
}: {
  delivery: Delivery;
  contact: Contact;
  crease: CreaseCheck | null;
  tracking: boolean;
  verdict?: boolean;
  night?: boolean;
}) {
  const initial: ReplayMode = crease
    ? "Crease"
    : tracking
      ? "Tracking"
      : "UltraEdge";
  const [mode, setMode] = useState<ReplayMode>(initial);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [paused, pause] = useState(false);
  const [other, angle] = useState(false);
  const [failed, fail] = useState(false);
  const [ms, seek] = useState(0);
  const total = duration[mode],
    key = keyFrame[mode];
  const scene = useRef<ReturnType<typeof reviewScene>>(undefined);
  const current = useRef({ mode, ms, other });
  current.current = { mode, ms, other };
  useEffect(() => {
    const el = canvas.current!;
    function redraw() {
      const { mode, ms, other } = current.current;
      scene.current?.draw(mode, ms, other);
    }
    scene.current = reviewScene(
      el,
      delivery,
      contact,
      crease,
      verdict,
      redraw,
      night,
    );
    if (!scene.current) fail(true);
    const observer = new ResizeObserver(redraw);
    observer.observe(el);
    return () => {
      observer.disconnect();
      scene.current?.dispose();
      scene.current = undefined;
    };
  }, [delivery, contact, crease, verdict, night]);
  useEffect(() => {
    scene.current?.draw(mode, ms, other);
  }, [ms, other, mode]);
  useEffect(() => {
    if (paused) return;
    let previous = performance.now(),
      id = 0;
    function tick(now: number) {
      const next = Math.min(
        total,
        current.current.ms + Math.max(0, Math.min(100, now - previous)),
      );
      previous = now;
      seek(next);
      if (next >= total) pause(true);
      else id = requestAnimationFrame(tick);
    }
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [mode, paused, total]);
  function go(time: number) {
    pause(true);
    seek(Math.max(0, Math.min(total, time)));
  }
  const delta = replayOffset(mode, ms) * 1000;
  const instant =
    mode === "Tracking"
      ? ms < 1280
        ? "Release"
        : ms < 2450
          ? "Pitching"
          : ms < key
            ? "Impact"
            : "Wickets"
      : mode === "Crease"
        ? ms >= key
          ? "Bails off"
          : "Approach"
        : ms < key
          ? "Approach"
          : contact.miss
            ? "No bat"
            : "Contact";
  const modes: ReplayMode[] = crease
    ? ["Crease", "UltraEdge"]
    : tracking
      ? ["Tracking", "UltraEdge"]
      : ["UltraEdge"];
  const frame = mode === "UltraEdge" ? 40 : mode === "Crease" ? 50 : 33;
  return (
    <div className="review-player">
      <div className="review-switch">
        {modes.map((m) => (
          <button
            key={m}
            aria-pressed={mode === m}
            onClick={() => {
              setMode(m);
              seek(0);
              pause(false);
              angle(false);
            }}
          >
            {m === "Tracking"
              ? "3D tracking"
              : m === "Crease"
                ? "Crease cam"
                : m}
          </button>
        ))}
        <button onClick={() => angle(!other)} aria-label="Switch review camera">
          {other
            ? mode === "Crease"
              ? "Overhead"
              : "Angle 2"
            : mode === "Crease"
              ? "Square leg"
              : "Angle 1"}{" "}
          ⇄
        </button>
      </div>
      <div className="review-picture">
        <canvas ref={canvas} aria-label={mode + " replay"} />
        {failed && (
          <span className="review-failed">3D replay requires WebGL 2</span>
        )}
        <div className="review-hud">
          <span>{instant}</span>
          <span>
            {mode === "Tracking"
              ? Math.round(delivery.speed * 3.6) + " km/h"
              : (delta > 0 ? "+" : "") + delta.toFixed(1) + " ms"}
          </span>
        </div>
      </div>
      {mode === "UltraEdge" && (
        <svg
          className="trace"
          role="img"
          aria-label="Simulated UltraEdge contact waveform"
          viewBox="0 0 600 64"
          preserveAspectRatio="none"
        >
          <path
            d="M0 32H600 M150 0V64 M450 0V64"
            stroke="#3c5774"
            strokeDasharray="4 4"
          />
          <polyline
            points={Array.from(
              { length: 601 },
              (_, i) =>
                i +
                "," +
                (32 - edgeSignal(contact, (i - 300) / 10 + delta) * 30),
            ).join(" ")}
            stroke="#65e8f5"
            strokeWidth="1.65"
            fill="none"
          />
          <path d="M300 0V64" stroke="#bcfa57" strokeWidth="2" />
        </svg>
      )}
      <input
        type="range"
        min="0"
        max={total}
        value={Math.round(ms)}
        onChange={(e) => go(+e.target.value)}
        aria-label="Replay time"
      />
      <div className="review-transport">
        <button
          onClick={() => {
            if (ms >= total) seek(0);
            pause(!paused);
          }}
        >
          {paused ? (ms >= total ? "Replay" : "Play") : "Pause"}
        </button>
        <button aria-label="Previous frame" onClick={() => go(ms - frame)}>
          ‹
        </button>
        <button onClick={() => go(key)}>
          {mode === "Tracking"
            ? "At wickets"
            : mode === "Crease"
              ? "Bail frame"
              : "At bat"}
        </button>
        <button aria-label="Next frame" onClick={() => go(ms + frame)}>
          ›
        </button>
        <span>
          {mode === "Tracking"
            ? "Slow motion"
            : mode === "Crease"
              ? "5 ms / step"
              : "0.5 ms / step"}
        </span>
      </div>
    </div>
  );
}
