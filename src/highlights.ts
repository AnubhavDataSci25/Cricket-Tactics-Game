import type { motion } from "./ground";
import type { Broadcast } from "./broadcast";
import type { Ball } from "./engine";
import { Runs, clamp } from "./live";
import { flightMsFor } from "./tempo";
import { wicketTime } from "./physics";

type Motion = typeof motion;
export type Cut = "celebrate" | "contact" | "finish";
export type Highlight = {
  shot: Motion;
  outcome: "SIX" | "FOUR" | "WICKET" | "FIELDING";
  dismissal?: string;
  name: string;
};

export function captureHighlight(
  m: Motion,
  ball: Ball,
  wicket: boolean,
  includeFielding = false,
): Highlight | undefined {
  if (!m.delivery || !m.contact) return;
  const boundary = m.live?.ch.boundary;
  const outcome = wicket
    ? "WICKET"
    : boundary && ball.runs === 6
      ? "SIX"
      : boundary && ball.runs === 4
        ? "FOUR"
        : includeFielding && m.live && !boundary
          ? "FIELDING"
          : null;
  if (!outcome) return;
  // The simulation replaces its delivery and path objects on each ball.
  // Only the running clock mutates in place, so give the replay its own copy.
  const live = m.live && {
    ...m.live,
    runs: Object.assign(new Runs(m.live.runs.duration), m.live.runs),
  };
  const shot = {
    ...m,
    live,
    closeUp: false,
    showTarget: false,
    onPickTarget: null,
  };
  const name =
    wicket || outcome === "FIELDING"
      ? (live?.ch.player.name ??
        m.defenders[ball.out === "Caught" || ball.out === "Stumped" ? 9 : 10])
      : m.strikerName;
  return { shot, outcome, dismissal: wicket ? ball.out : undefined, name };
}

export const celebrationMs = 1850;
const contactMs = 2550,
  finishMs = 1850;
export function sampleHighlight(h: Highlight, ms: number) {
  const { shot } = h;
  if (h.outcome === "FIELDING" && shot.live) {
    const { ch } = shot.live;
    const begin = Math.max(0, ch.pickup - 0.82);
    const fraction = clamp(
      ms / (((ch.relay?.release ?? ch.release) + 0.38 - begin) * 1950),
    );
    if (fraction >= 1) return;
    const time = begin + ms / 1950;
    const motion = {
      ...shot,
      t: 1,
      follow: time + (shot.contact?.impactAt ?? 0.115),
      live: { ...shot.live, time, settle: 0 },
    };
    return { motion, cut: "finish" as const, fraction, highlight: h };
  }
  const d = shot.delivery!;
  const duration = flightMsFor(d.seconds) + 115;
  const impactAt = shot.contact?.impactAt ?? 0.115;
  const finish = shot.live && ms >= contactMs;
  if (ms >= contactMs + (shot.live ? finishMs : 0)) return;
  const cut: Cut = ms < 0 ? "celebrate" : finish ? "finish" : "contact";
  const seconds = ms / 1000;
  const fraction =
    cut === "celebrate"
      ? 1 + ms / celebrationMs
      : finish
        ? (ms - contactMs) / finishMs
        : ms / contactMs;
  // Smooth speed ramp from a moving dolly to roughly 14% speed at impact.
  const offset = fraction - 0.62;
  const dt =
    offset *
    0.8 *
    (0.45 + (0.55 * Math.abs(offset)) / (offset < 0 ? 0.62 : 0.38));
  const motion = {
    ...shot,
    t: 1 + seconds,
    live: null as Motion["live"],
    progress: 1 + ((dt + impactAt - 0.115) * 1000) / duration,
    follow: impactAt + dt,
    // The physics already encodes timing error in the point of contact.
    swingAt: shot.contact?.miss ? shot.swingAt : 0,
  };
  if (cut === "celebrate") {
    motion.t = -1;
    motion.progress = 0;
    motion.follow = -1;
    motion.contact = null;
    motion.bowled = false;
    if (h.dismissal && shot.live) motion.live = shot.live;
  } else if (finish && shot.live) {
    const ch = shot.live.ch;
    const end = ch.deadline;
    const span = Math.min(end, ch.boundary ? 0.96 : 0.62);
    motion.live = {
      ...shot.live,
      settle: 0,
      time: Math.max(
        0,
        end - span + fraction * (span + (ch.boundary ? 0 : 0.16)),
      ),
    };
    motion.follow = motion.live.time + impactAt;
  }
  return { motion, cut, fraction: clamp(fraction), highlight: h };
}
export type HighlightFrame = NonNullable<ReturnType<typeof sampleHighlight>>;

export class Highlights {
  last?: Highlight;
  private start?: number;
  private cut?: Cut;
  private cues = new Set<string>();
  constructor(
    private audio: Broadcast,
    private change: (cut?: Cut) => void,
  ) {}
  play(highlight = this.last, celebrate = false) {
    if (!highlight) return;
    this.last = highlight;
    this.start = performance.now() + (celebrate ? celebrationMs : 0);
    this.cut = celebrate ? "celebrate" : "contact";
    this.change(this.cut);
    this.cues.clear();
  }
  stop(clear = false) {
    if (clear) this.last = undefined;
    if (this.start === undefined) return;
    this.start = undefined;
    this.cut = undefined;
    this.change();
  }
  defer(duration: number) {
    if (this.start !== undefined) this.start += duration;
  }
  frame(now: number) {
    if (this.start === undefined || !this.last) return;
    const frame = sampleHighlight(this.last, now - this.start);
    if (!frame) {
      this.stop();
      return;
    }
    if (frame.cut !== this.cut) {
      this.cut = frame.cut;
      this.change(this.cut);
    }
    const m = frame.motion;
    const play = (key: string, fn: () => void) => {
      if (this.cues.has(key)) return;
      this.cues.add(key);
      fn();
    };
    if (frame.cut === "contact") {
      const d = m.delivery!,
        contact = m.contact!;
      const since = m.progress * contact.ball.time - d.bounceAt;
      if (since >= 0 && since < 0.07)
        play("pitch", () => this.audio.bounce(d, true));
      if (m.follow >= (contact.impactAt ?? 0.115) && m.follow < 0.2)
        play("bat", () => this.audio.strike(contact, true));
      if (m.bowled && m.follow >= wicketTime(d, contact.ball.time))
        play("wood", () => this.audio.impact("stumps", 0.83, 1, true));
    }
    if (frame.cut === "finish" && m.live) {
      const { time, ch } = m.live;
      if (this.last.dismissal === "Run out" && time >= ch.deadline)
        play("wood", () => this.audio.impact("stumps", 0.8, 0.91, true));
      if (ch.path && time >= ch.path.airborne && time - ch.path.airborne < 0.05)
        play("grass", () => this.audio.impact("grass", 0.31, 1, true));
    }
    return frame;
  }
}
