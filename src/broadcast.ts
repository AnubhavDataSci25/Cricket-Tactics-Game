import { finished, type Ball, type Inn } from "./engine";
import type { Match } from "./tactics";
import type { Contact } from "./contact";
import type { Delivery } from "./physics";
import effectsUrl from "./assets/impacts.mp3";
import situationsUrl from "./assets/situations.mp3";
import callsUrl from "./assets/commentary.mp3";
import standsUrl from "./assets/crowd.mp3";

// Each call occupies a separate 1.7 second slot in the recording.
const slots = {
  six: [0, 10],
  four: [1, 11],
  wicket: [2],
  wide: [3],
  noBall: [4],
  bowled: [5],
  caught: [6],
  runOut: [7],
  dot: [8],
  over: [9],
  single: [12],
};
type Call = keyof typeof slots;

// One follow-up at most. Decide from the confirmed score, including extras.
const situations = [
  "won",
  "first",
  "double",
  "one",
  "last",
  "level",
  "fifty",
  "consecutive",
  "pressure",
  "freeHit",
  "maiden",
  "defended",
  "finalOver",
  "personal",
  "hundred",
  "tie",
] as const;
type Situation = (typeof situations)[number];
export function contextFor(
  { s, f, target, history }: Match,
  after: Inn,
  ball: Ball,
  boundary: boolean,
): Situation | undefined {
  const done = finished(after, f, target);
  if (target && done)
    return after.runs >= target
      ? "won"
      : after.runs === target - 1
        ? "tie"
        : "defended";
  const previous = history.at(-1);
  if (after.w > s.w) {
    if (previous?.wicket) return "double";
    if (!s.w) return "first";
  }
  if (!done && ball.extra === "Nb") return "freeHit";
  if (s.bat[s.striker].runs < 50 && after.bat[s.striker].runs >= 50)
    return "personal";
  if (s.runs < 100 && after.runs >= 100) return "hundred";
  if (s.runs < 50 && after.runs >= 50) return "fifty";
  const left = 6 * f - after.balls;
  if (!done && target && after.runs === target - 1 && s.runs !== after.runs)
    return left === 1 ? "one" : "level";
  if (!done && left === 1 && s.balls !== after.balls) return "last";
  if (
    after.reset &&
    after.over.every((entry) => entry === "0" || entry === "W")
  )
    return "maiden";
  if (boundary && previous?.boundary) return "consecutive";
  if (!done && after.reset && left === 6) return "finalOver";
  if (
    !done &&
    after.over.slice(-3).join("") === "000" &&
    after.over.at(-4) !== "0"
  )
    return "pressure";
}

type Impact = "drive" | "crack" | "edge" | "pitch" | "grass" | "stumps";
const impacts: Impact[] = [
  "drive",
  "crack",
  "edge",
  "pitch",
  "grass",
  "stumps",
];
export function batImpact(contact: Contact): Impact | undefined {
  if (contact.miss) return;
  if (
    contact.edge ||
    ["Splice", "Shoulder", "Back", "Toe"].includes(contact.label)
  )
    return "edge";
  return contact.exitSpeed > 29 && contact.label === "Sweet spot"
    ? "crack"
    : "drive";
}

export function callFor(
  ball: Ball,
  before: Inn,
  after: Inn,
  boundary: boolean,
): Call | undefined {
  if (after.w > before.w) {
    switch (ball.out) {
      case "Run out":
        return "runOut";
      case "Caught":
        return "caught";
      case "Bowled":
        return "bowled";
      default:
        return "wicket";
    }
  }
  if (ball.extra === "Wd") return "wide";
  if (ball.extra === "Nb") return "noBall";
  if (boundary && ball.runs === 6) return "six";
  if (boundary && ball.runs === 4) return "four";
  if (after.reset) return "over";
  if (!ball.extra && after.balls % 3 === 1) {
    if (ball.runs === 0) return "dot";
    if (ball.runs === 1) return "single";
  }
}

// One context per match. Decoding and playback never hold up a delivery.
export class Broadcast {
  private context?: AudioContext;
  private enabled = false;
  private calls?: AudioBuffer;
  private crowd?: AudioBuffer;
  private effects?: AudioBuffer;
  private analysis?: AudioBuffer;
  private followUp?: AudioBufferSourceNode;
  private activeEffects = new Set<AudioBufferSourceNode>();
  private bed?: AudioBufferSourceNode;
  private voice?: AudioBufferSourceNode;
  private cheer?: AudioBufferSourceNode;
  private takes = { six: 0, four: 0 };

  private stop() {
    this.cut();
    this.voice?.stop();
    this.cheer?.stop();
    this.bed?.stop();
    this.bed = this.voice = this.cheer = undefined;
  }

  cut() {
    this.followUp?.stop();
    this.followUp = undefined;
    for (const hit of this.activeEffects) hit.stop();
    this.activeEffects.clear();
  }

  impact(kind: Impact, level: number, rate = 1, replay = false) {
    const ctx = this.context;
    if (
      !this.enabled ||
      !this.effects ||
      !ctx ||
      document.hidden ||
      ctx.state !== "running"
    )
      return;
    const hit = ctx.createBufferSource(),
      gain = ctx.createGain();
    hit.buffer = this.effects;
    hit.playbackRate.value = rate * (replay ? 0.76 : 1);
    gain.gain.value = level * (replay ? 0.65 : 1);
    hit.connect(gain).connect(ctx.destination);
    hit.onended = () => {
      hit.disconnect();
      gain.disconnect();
      this.activeEffects.delete(hit);
    };
    this.activeEffects.add(hit);
    hit.start(0, impacts.indexOf(kind) * 0.6, 0.56);
  }

  bounce(d: Delivery, replay = false) {
    this.impact(
      "pitch",
      0.28 + d.speed * 0.006,
      0.9 + d.speed * 0.005 + (d.surface === 3 ? 0.12 : 0) - d.rough * 0.15,
      replay,
    );
  }

  strike(contact: Contact, replay = false) {
    const kind = batImpact(contact);
    if (kind)
      this.impact(
        kind,
        Math.min(
          0.87,
          0.24 +
            (contact.collision
              ? Math.hypot(...contact.collision.impulse) * 0.055
              : contact.exitSpeed * 0.016),
        ),
        0.86 + Math.min(0.27, contact.exitSpeed * 0.007),
        replay,
      );
  }

  private play(
    data: AudioBuffer,
    volume: number,
    offset: number,
    length: number,
    loop = false,
    delay = 0,
  ) {
    const ctx = this.context!;
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = data;
    source.connect(gain).connect(ctx.destination);
    const t = ctx.currentTime + delay;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + (loop ? 0.65 : 0.04));
    if (loop) {
      source.loop = true;
      source.loopEnd = length;
      source.start(t);
    } else {
      gain.gain.setValueAtTime(
        volume,
        t + length * (data === this.crowd ? 0.57 : 0.97),
      );
      gain.gain.linearRampToValueAtTime(0, t + length);
      source.start(t, offset, length);
    }
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
    };
    return source;
  }

  private startBed = () => {
    if (
      this.enabled &&
      !document.hidden &&
      this.context?.state === "running" &&
      this.crowd &&
      !this.bed
    )
      this.bed = this.play(this.crowd, 0.095, 0, 5.25, true);
  };

  // Build the graph and decode the four embedded tracks during match setup.
  // First input should only need to resume a suspended browser context.
  private prepare() {
    if (!window.AudioContext) return;
    if (!this.context) {
      try {
        this.context = new AudioContext();
      } catch {
        return;
      }
      const ctx = this.context;
      const decode = async (url: string) => {
        const response = await fetch(url);
        return ctx.decodeAudioData(await response.arrayBuffer());
      };
      for (const [name, url] of [
        ["calls", callsUrl],
        ["crowd", standsUrl],
        ["effects", effectsUrl],
        ["analysis", situationsUrl],
      ] as const) {
        decode(url)
          .then((buffer) => {
            if (this.context !== ctx) return;
            this[name] = buffer;
            this.startBed();
          })
          .catch(() => console.warn("Could not decode match audio", name));
      }
    }
  }
  unlock = () => {
    if (!this.enabled || document.hidden) return;
    this.prepare();
    if (this.context?.state === "suspended")
      void this.context
        .resume()
        .then(this.startBed)
        .catch(() => {});
    else this.startBed();
  };

  private visibility = () => {
    if (document.hidden) this.stop();
    else if (this.context) this.unlock();
  };

  listen(enabled: boolean) {
    this.enabled = enabled;
    if (!enabled) {
      this.stop();
      return;
    }
    window.addEventListener("pointerdown", this.unlock);
    this.prepare();
    window.addEventListener("keydown", this.unlock);
    document.addEventListener("visibilitychange", this.visibility);
    if (navigator.userActivation?.hasBeenActive) this.unlock();
  }

  announce(call: Call | undefined, finish: boolean, situation?: Situation) {
    if (!this.enabled || document.hidden || this.context?.state !== "running")
      return;
    this.followUp?.stop();
    const speak =
      situation && (call === "dot" || call === "single" || call === "over")
        ? undefined
        : call;
    if (speak && this.calls) {
      const index =
        speak === "six" || speak === "four" ? this.takes[speak]++ % 2 : 0;
      this.voice?.stop();
      this.voice = this.play(this.calls, 0.74, slots[speak][index] * 1.7, 1.7);
    }
    if (situation && this.analysis)
      this.followUp = this.play(
        this.analysis,
        0.74,
        situations.indexOf(situation) * 2.2,
        2.2,
        false,
        speak && this.calls ? 1.73 : 0,
      );
    const big =
      finish ||
      (call && ["six", "wicket", "bowled", "caught", "runOut"].includes(call));
    if (this.crowd && (big || call === "four" || call === "over")) {
      this.cheer?.stop();
      this.cheer = big
        ? this.play(this.crowd, 0.28, 5.5, 4.7)
        : call === "four"
          ? this.play(this.crowd, 0.22, 6.2, 3.2)
          : this.play(this.crowd, 0.12, 9, 2.1);
    }
  }

  victoryCheer() {
    if (
      !this.enabled ||
      !this.crowd ||
      document.hidden ||
      this.context?.state !== "running"
    )
      return;
    this.stopCheer();
    this.cheer = this.play(this.crowd, 0.32, 5.5, 4.7);
  }

  stopCheer() {
    this.cheer?.stop();
    this.cheer = undefined;
  }

  dispose() {
    this.listen(false);
    window.removeEventListener("pointerdown", this.unlock);
    window.removeEventListener("keydown", this.unlock);
    document.removeEventListener("visibilitychange", this.visibility);
    void this.context?.close();
    this.context =
      this.crowd =
      this.calls =
      this.effects =
      this.analysis =
        undefined;
  }
}
