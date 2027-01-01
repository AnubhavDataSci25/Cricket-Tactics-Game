import {paceActions,actionFor,actionLabel,recoveryPoint,type PaceAction} from "./bowlingMotion";
import { available, workload, rested, type Load } from "./fitness";
import {
  aimedShot,
  choices,
  selectStroke,
  shotTargets,
  stockPower,
} from "./contact";
import { BatControls } from "./BatControls";
import { captureHighlight, Highlights, type Cut } from "./highlights";
import { planField } from "./fieldMotion";
import {
  deliver,
  sample,
  atDepth,
  wicketTime,
  freshPitch,
  scuff,
  wearLevel,
  surfaces,
  type Delivery,
} from "./physics";
import { PitchReport } from "./PitchReport";
import { lineup } from "./field";
import { chase, Runs, runningTime, autoCall, stage } from "./live";
import { FieldBoard } from "./FieldBoard";
import { names, preset, hand, type Formation } from "./field";
import { pickBowler, delivery, setField, levels, type Read } from "./tactics";
import React, { useState, useEffect, useRef } from "react";
import { Broadcast, callFor, contextFor } from "./broadcast";
import { createRoot } from "react-dom/client";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { safeStorage } from "./storage";
import {
  initPoki,
  notifyGameLoadingFinished,
  gameplayStart,
  gameplayStop,
  commercialBreak,
  rewardedBreak,
} from "./poki.js";
import {
  Volume2,
  Camera,
  VolumeX,
  CircleHelp,
  Sun,
  Moon,
  Plus,
  ChevronRight,
  Shield,
  MoveUpRight,
  MoveRight,
  Maximize,
  Minimize,
  X,
  Zap,
  Flame,
  TableProperties,
  ArrowUp,
  ArrowDown,
  Play,
  RotateCcw,
  SkipForward,
  Trophy,
  Target,
} from "lucide-react";
import {
  score,
  innings,
  finished,
  overs,
  squad,
  powerplay,
  type Format,
  type Inn,
} from "./engine";
import { simulate, variations, choose } from "./simulation";
import {
  motion,
  startGround,
  triggerFireworks,
  clearFireworks,
  signalUmpire,
} from "./ground";
import { PitchLocator } from "./PitchLocator";
import { clampBatterOffset, defaultLengthForVariation } from "./crease";
import {
  mountEventBanners,
  showEventBanner,
  clearEventBanners,
  destroyEventBanners,
} from "./ui-banners.js";
import { LandingPage, TeamCrest, type MatchSetupConfig } from "./LandingPage";
import { getTeam, validateXI, type TeamId } from "./teams";
import {
  runUpMs,
  flightMsFor,
  bowlTarget,
  meterPosition,
  timingQuality,
} from "./tempo";
import "@fontsource-variable/inter";
import "@fontsource/barlow-condensed/700.css";
import "@fontsource/barlow-condensed/800-italic.css";
import { newReviews, edgeCheck, resolveReview, type Review } from "./review";
import { runCheck, type CreaseCheck } from "./thirdUmpire";
import { ReviewDialog, Evidence, type Pending } from "./ReviewDialog";
import { DeliveryStrip, type StatsHandle } from "./ShotAnalysis";
import { recordDelivery } from "./matchStats";
import { MatchAnalysis } from "./MatchAnalysis";
import {
  adjustRelease,
  learn,
  newMemory,
  readMatch,
  type Memory,
} from "./adaptive";
import { DynamicsButton, DynamicsReport } from "./Dynamics";
import { matchWinner, victoryMs, type Victory } from "./victory";
import "./victory.css";
import { TVGraphic } from "./TVGraphic";
import { liveDistance, releaseKph, shotDistance } from "./shotMetrics";
import "./style.css";
import "./match.css";
import "./analysis.css";
import "./graphics.css";

const starters = Array.from({ length: 11 }, (_, i) => i);
function fresh(
  f: Format,
  first: boolean,
  ids: number[],
  userTeamId: TeamId = "gemini",
  aiTeamId: TeamId = "claude",
  night = false,
  started = false,
) {
  return {
    f,
    first,
    ids,
    userTeamId,
    aiTeamId,
    night,
    started,
    s: innings(),
    past: null as Inn | null,
    log: "",
    sound: true,
    surface: 0,
    wear: freshPitch(),
    lastBall: null as Delivery | null,
    lastReview: null as Review | null,
    lastCheck: null as CreaseCheck | null,
    reviews: newReviews(),
    load: {} as Load,
    level: 1,
    field: null as Formation | null,
    history: [] as Read[],
    pastHistory: null as Read[] | null,
    insight: "",
  };
}
const useMatch = create<ReturnType<typeof fresh> & { memory: Memory }>()(
  persist(() => ({ ...fresh(2, true, starters), memory: newMemory() }), {
    name: "ct-v2",
    storage: createJSONStorage(() => safeStorage),
  }),
);
const save = useMatch.setState;
function Badge({ isUser }: { isUser: boolean }) {
  const { userTeamId, aiTeamId } = useMatch();
  const team = getTeam(isUser ? userTeamId : aiTeamId);
  return <TeamCrest team={team} size="sm" />;
}
function useTeamName() {
  const { userTeamId, aiTeamId } = useMatch();
  return (isUser: boolean) => getTeam(isUser ? userTeamId : aiTeamId).name;
}
function Energy({ value }: { value: number }) {
  return (
    <span
      className="energy"
      title={"Energy " + value + "%"}
      aria-label={"Energy " + value + "%"}
      style={{
        color: value > 74 ? "#b8f665" : value > 45 ? "#ffcf62" : "#ff847c",
      }}
    >
      <Zap fill="currentColor" />
      {value}%
    </span>
  );
}
function App() {
  const {
    surface,
    lastBall,
    pastHistory,
    memory,
    reviews,
    lastReview,
    lastCheck,
    wear,
    userTeamId,
    aiTeamId,
    started,
    night: savedNight,
  } = useMatch();
  const userTeam = getTeam(userTeamId),
    aiTeam = getTeam(aiTeamId);
  const roster = userTeam.players,
    cpu = aiTeam.players.slice(0, 11);
  const teamName = useTeamName();
  const [selected, setSelected] = useState("Auto"),
    [direction, setDirection] = useState<number>(),
    [power, setPower] = useState(stockPower),
    [compact, setCompact] = useState(
      () => window.matchMedia("(max-width: 880px)").matches,
    ),
    [, refresh] = useState(0);
  useEffect(() => {
    const narrow = window.matchMedia("(max-width: 880px)");
    const resize = () => setCompact(narrow.matches);
    narrow.addEventListener("change", resize);
    return () => narrow.removeEventListener("change", resize);
  }, []);
  const [pitch, setPitch] = useState(surface);
  const load = useMatch((state) => state.load);
  const { f, s, past, first, ids, sound, log, level, history, field, insight } =
    useMatch();
  const [modal, open] = useState(""),
    [format, setFormat] = useState(f),
    [xi, setXi] = useState(ids),
    [batFirst, setFirst] = useState(first);
  const [pending, setPending] = useState<Pending | null>(null);
  const [style,setStyle]=useState<PaceAction>();
  const [freezeRelease,setFreezeRelease]=useState(false);
  const [inspectSeam, setInspectSeam] = useState(false);
  const [round, setRound] = useState(false);
  const [phase, setPhase] = useState("ready"),
    [mode, setMode] = useState(0),
    [difficulty, setDifficulty] = useState(level),
    [variation, setVar] = useState(0),
    [line, setLine] = useState(0),
    [targetLength, setTargetLength] = useState<number | null>(null);
  const [full, expand] = useState(false),
    [view, setView] = useState(1),
    [night, setNight] = useState(savedNight),
    [paused, setPaused] = useState(false),
    [adPlaying, setAdPlaying] = useState(false),
    [rewardMsg, setRewardMsg] = useState("");
  const [closeUp, setCloseUp] = useState(false);
  const [status, setStatus] = useState("");
  const statsRef = useRef<StatsHandle>(null);
  const earlyRun = useRef(false),
    clock = useRef({ start: 0, target: 1, pausedAt: null as number | null }),
    matchEndBannerShown = useRef(false);
  function callRun(go: boolean) {
    if (!bat || motion.paused || adPlaying) return;
    const live = motion.live;
    if (live) {
      if (live.ch.boundary || live.time >= live.ch.deadline) return;
      if (go) live.runs.call(live.time);
      else live.runs.stop();
    } else if (phase === "played" || phase === "contact" || phase === "timing")
      earlyRun.current = go;
  }
  const ground = useRef<HTMLDivElement>(null),
    sceneRef = useRef<HTMLDivElement>(null),
    meter = useRef<HTMLDivElement>(null);
  const me = ids.map((i) => roster[i]),
    bat = past ? !first : first,
    bats = (bat ? me : cpu).map((p) => available(p, load)),
    bowls = (bat ? cpu : me).map((p) => available(p, load));
  const target = past ? past.runs + 1 : 0,
    done = finished(s, f, target),
    busy = phase !== "ready";
  const meterActive = busy && !pending && phase !== "fielding";
  const winner =
    done && past ? matchWinner(past.runs, s.runs, s.w, bat) : undefined;
  const [victory, showVictory] = useState<Victory>();
  function playVictory() {
    if (!winner) return;
    clearEventBanners();
    clearFireworks();
    setCloseUp(false);
    showVictory({
      ...winner,
      team: winner.user ? userTeam : aiTeam,
      names: (winner.user ? me : cpu).map((p) => p.name),
      start: performance.now(),
    });
  }
  const options = choose(s, bowls, f, bat);
  const pick = (s.balls % 6 === 0 && !s.over.length) || s.reset;

  const end = Math.floor(s.balls / 6) % 2,
    rough = wearLevel(wear, end);
  const baseMatch = {
    rough,
    surface,
    s,
    f,
    target,
    bat: bats[s.striker],
    history,
    level,
  };
  const id =
    !done && pick
      ? bat
        ? pickBowler(options, bowls, baseMatch)
        : options.includes(s.bowler)
          ? s.bowler
          : options[0]
      : s.bowler;
  const bowler = bowls[id],
    stats = s.bowl[id];
  const mind = readMatch(baseMatch, id, memory, bat);
  const match = { ...baseMatch, mind };
  const shotLevel = bat ? level * (mind?.timing ?? 1) : 0;
  const recentHit = history
    .slice(-6)
    .reverse()
    .find(
      (r) =>
        r.striker === s.striker &&
        r.travel &&
        !r.contact?.miss &&
        !r.contact?.edge,
    );
  const varyStraight = !!recentHit && Math.abs(recentHit.angle) < 0.3;
  const players = lineup(bowls, id);
  const pp = s.balls < 6 * powerplay(f);
  const plan = setField(match, bowler);
  const active = bat
    ? plan.field
    : field && !names.includes(field.name)
      ? field
      : preset(field ? names.indexOf(field.name) : 1, pp);
  const sign = hand(match.bat.left);
  // On preset fields the keeper stands up to spin. Custom keeper positions
  // remain exactly where the user placed them.
  const fieldPoints = bowler.spin && names.includes(active.name)
    ? active.points.map((p, i) => i === 9 ? [0, -11.48] as [number,number] : p)
    : active.points;
  const [broadcast] = useState(() => new Broadcast());
  const [cut, setCut] = useState<Cut>();
  const [highlights] = useState(() => new Highlights(broadcast, setCut));
  const replaying = cut && cut !== "celebrate";
  function skipHighlight() {
    highlights.stop();
    clearEventBanners();
    clearFireworks();
  }
  useEffect(() => {
    void initPoki().then(() => {
      // If the user starts on the Landing Page, notify Poki loading is complete right away.
      if (!started) notifyGameLoadingFinished();
    });
  }, []);
  useEffect(() => {
    if (started) broadcast.listen(sound && !paused && !adPlaying);
  }, [broadcast, started, sound, paused, adPlaying]);
  useEffect(() => () => broadcast.dispose(), [broadcast, started]);
  useEffect(() => {
    if (!started || !ground.current) return;
    const game = startGround(ground.current, highlights, () => {
      void initPoki().then(notifyGameLoadingFinished);
    });
    mountEventBanners(sceneRef.current);
    return () => {
      clock.current = { start: 0, target: 1, pausedAt: null };
      destroyEventBanners();
      game.destroy(true);
    };
  }, [started, highlights]);
  useEffect(() => {
    if (!started || !done || !past) {
      matchEndBannerShown.current = false;
      return;
    }
    if (busy || cut || modal || matchEndBannerShown.current) return;
    matchEndBannerShown.current = true;
    if (winner) playVictory();
    else {
      showEventBanner("TIE", userTeam.name + " & " + aiTeam.name + " tied");
      triggerFireworks("FOUR", userTeam.colors.light, aiTeam.colors.light);
    }
  }, [started, done, past, busy, cut, modal]);
  useEffect(() => {
    if (!victory) return;
    motion.victory = victory;
    const burst = window.setTimeout(() => {
      triggerFireworks(
        "WIN",
        victory.team.colors.light,
        victory.team.colors.edge,
      );
      broadcast.victoryCheer();
    }, 1400);
    const stop = window.setTimeout(() => showVictory(undefined), victoryMs);
    return () => {
      window.clearTimeout(burst);
      window.clearTimeout(stop);
      motion.victory = null;
      clearFireworks();
      broadcast.stopCheer();
    };
  }, [victory, broadcast]);
  // The run-up needs only the intended delivery. Prepare it while the
  // bowler aims. Timing and random errors are resolved once at release.
  const intendedBall = React.useMemo(
    () => started && !bat && !done && !busy
      ? deliver(
          bowler, variation, line, surface, s.balls, 1, match.bat.left, 0,
          wear, end, targetLength ?? defaultLengthForVariation(bowler.spin, variation),
          round, style,
        )
      : null,
    [started, bat, done, busy, bowler.name, bowler.spin, bowler.bowl,
      bowler.swing, bowler.turn, bowler.role, bowler.bowlingArm, variation,
      line, surface, s.balls, match.bat.left, wear, end, targetLength, round, style],
  );
  useEffect(() => {
    motion.bat = bat;
    motion.round = !bat && round;
    motion.action=actionFor(bowler,bat?0:variation,bat?undefined:style);
    motion.freezeRelease=closeUp && !bat && freezeRelease;
    motion.inspectSeam = motion.freezeRelease && inspectSeam;
    motion.preview = closeUp ? intendedBall : null;
    motion.strikerName = bats[s.striker].name;
    motion.partnerName = bats[s.other].name;
    motion.view = view;
    motion.night = night;
    motion.userTeam = userTeam;
    motion.aiTeam = aiTeam;
    motion.team = teamName(bat);
    motion.runs = s.runs;
    motion.w = s.w;
    motion.overs = overs(s.balls);
    motion.closeUp = closeUp;
    motion.defenders = [...players, bowler].map((p) => p.name);
    motion.surface = surface;
    motion.patches = wear.slice(end * 9, end * 9 + 9);
    motion.points = fieldPoints;
    motion.sign = sign;
    motion.targetLine = line;
    motion.targetLength =
      targetLength ?? defaultLengthForVariation(bowler.spin, variation);
    motion.showTarget = !bat && !busy && !done;
    motion.onPickTarget = (pickedLine, pickedLength) => {
      setLine(pickedLine);
      setTargetLength(pickedLength);
    };
  }, [
    intendedBall,
    bat,
    busy,
    round,
    style,
    freezeRelease,
    inspectSeam,
    done,
    line,
    targetLength,
    variation,
    active,
    sign,
    view,
    night,
    userTeam,
    aiTeam,
    s.runs,
    s.w,
    s.balls,
    bats,
    s.striker,
    s.other,
    surface,
    wear,
    end,
    closeUp,
    players,
    bowler,
  ]);
  function select(shot: string) {
    setDirection(undefined);
    setSelected(shot);
  }
  function aim(angle?: number) {
    setDirection(angle);
    setSelected(
      angle === undefined ? "Auto" : aimedShot(angle, mode, selected),
    );
  }
  function chooseMode(n: number) {
    setMode(n);
    if (direction != null && n < 2) {
      setSelected(aimedShot(direction, n, n === mode ? selected : "Auto"));
      return;
    }
    const target = shotTargets.find((t) => t[mode + 1] === selected);
    if (target && n < 2) select(target[n + 1]);
    else if (!choices[n].includes(selected)) select("Auto");
  }
  function move(x: number, y: number, charge = false) {
    if (
      !bat ||
      done ||
      (busy &&
        (phase !== "timing" ||
          motion.progress >=
            (motion.delivery
              ? motion.delivery.bounceAt / motion.delivery.seconds
              : 0.58)))
    )
      return;
    const clamped = clampBatterOffset(x, y, sign);
    motion.charge = charge && bowler.spin;
    motion.x = clamped.x;
    motion.y = clamped.y;
    if (busy && motion.delivery)
      motion.shot = selectStroke(
        motion.delivery,
        mode,
        motion.x * sign,
        selected,
        varyStraight,
      );
    refresh((n) => n + 1);
  }
  function reset() {
    select("Auto");
    setPower(stockPower);
    motion.charge = false;
    motion.x = motion.y = 0;
    setVar(0);
    setMode(0);
    setRound(false);
    setStyle(undefined);

    setLine(0);
    setTargetLength(null);
  }
  function advance() {
    if (adPlaying || paused || pending) return;
    if (motion.t === -1) {
      if (cut) skipHighlight();
      highlights.stop(true);
      broadcast.cut();
    }
    if (done) {
      if (past) {
        setup();
        return;
      }
      runCommercialBreak(() => {
        clearEventBanners();
        clearFireworks();
        signalUmpire("NONE");
        save({
          past: s,
          pastHistory: history,
          lastBall: null,
          lastReview: null,
          lastCheck: null,
          reviews: newReviews(),
          load: rested(load, 12),
          s: innings(),
          log: "",
          history: [],
          insight: "",
          field: null,
        });
        reset();
      });
      return;
    }
    if (motion.t === -1) gameplayStart();
    if (motion.t !== -1) {
      const ms = performance.now() - clock.current.start,
        goal = clock.current.target;
      if (motion.hit < 0 && ms < goal + (bat ? 115 : 189)) {
        motion.hit = ms / goal;
        if (meter.current)
          meter.current.style.transform = `translateX(${meterPosition(motion.hit, shotLevel)}%)`;
        if (bat) motion.swingAt = (ms - goal) / 1000;
        setPhase("played");
      }
      return;
    }
    earlyRun.current = false;
    statsRef.current?.show({});
    signalUmpire("NONE");
    setCloseUp(false);
    setStatus("");
    broadcast.unlock();
    const choice = bat ? delivery(match, bowler) : { line, variation };
    const start = performance.now(),
      runup = runUpMs(bat);
    const noise = Math.random() * 2 - 1;
    const createBall = (release: number) =>
      deliver(
        bowler,
        choice.variation,
        choice.line,
        surface,
        s.balls,
        adjustRelease(release * 0.65 + bowler.bowl * 0.0035, mind),
        match.bat.left,
        noise,
        wear,
        end,
        bat
          ? undefined
          : (targetLength ?? defaultLengthForVariation(bowler.spin, variation)),
        !bat && round,
        bat?undefined:style,
      );
    let flight = intendedBall ?? createBall(
      bat ? Math.min(1, 0.49 + 0.1 * level + Math.random() * 0.37) : 0.7,
    );
    let released = bat;
    const deliveryClock = {
      start,
      pausedAt: null as number | null,
      target: bat ? runup + flightMsFor(flight.seconds) : bowlTarget,
    };
    clock.current = deliveryClock;
    motion.delivery = flight;
    motion.shot = selectStroke(
      flight,
      bat ? mode : 0,
      motion.x * sign,
      bat ? selected : "Auto",
      bat && varyStraight,
    );
    motion.contact = null;
    motion.effort = bat && mode < 2 ? power : stockPower;
    motion.battingMode = bat ? mode : 0;
    motion.pad = false;
    motion.stumping = 0;
    motion.appeal = false;
    motion.swingAt = -1;
    motion.follow = -2;
    motion.inPlay = false;
    motion.progress = 0;

    motion.t = 0;
    motion.loft = false;
    motion.hit = -1;
    motion.spin = bowler.spin;
    motion.line = choice.line * sign;
    setPhase("timing");
    let bounced = false,
      landed = false,
      broken = false;
    let prepared: ReturnType<typeof simulate> | undefined,
      outcome: ReturnType<typeof simulate> | undefined,
      chasePlan: ReturnType<typeof chase> | undefined,
      timing = 0,
      liveStart = 0,
      margin = 0,
      bannerTriggered = false;
    let speedShown = false,
      shownDistance = -1;
    function trackDistance(seconds: number) {
      if (!outcome?.inPlay || outcome.read.contact.miss) return;
      const distance = Math.round(
        liveDistance(outcome.path, seconds, outcome.read.travel),
      );
      if (distance <= shownDistance) return;
      shownDistance = distance;
      statsRef.current?.show({ speed: releaseKph(flight.speed), distance });
    }
    function frame(timestamp: number) {
      // Abandon old callbacks on exit. Keep chase, meter and delivery on the
      // same timeline even when the user pauses several times in one ball.
      if (deliveryClock !== clock.current) return;
      if (motion.paused) {
        requestAnimationFrame(frame);
        return;
      }
      const now = timestamp - (deliveryClock.start - start);
      const elapsedMs = Math.max(0, now - start);
      if (!released && elapsedMs >= runup) {
        const precision = timingQuality(motion.hit);
        flight = createBall(precision);
        motion.delivery = flight;
        released = true;
        setPhase("played");
      }
      const flightMs = flightMsFor(flight.seconds);
      const t = (motion.t = elapsedMs / clock.current.target);
      motion.progress = (elapsedMs - runup) / (flightMs + 115);
      if (!speedShown && motion.progress >= 0) {
        speedShown = true;
        statsRef.current?.show({ speed: releaseKph(flight.speed) });
      }
      motion.follow = (elapsedMs - runup - flightMs) / 1000;
      if (!bounced && motion.progress > 0) {
        const depth =
          (motion.charge ? 1.04 : (-motion.y * 0.52) / 6) +
          (motion.shot === "Late cut" ? -0.3 : 0);
        if (motion.progress * atDepth(flight, depth).time >= flight.bounceAt) {
          bounced = true;
          broadcast.bounce(flight);
        }
      }

      if (!bat) motion.swingAt = 0;

      if (meter.current && motion.hit < 0)
        meter.current.style.transform = `translateX(${meterPosition(t, shotLevel)}%)`;
      // Once the swing is committed the pose can meet the predicted contact
      // point. Keep the ball, effects and score untouched until impact.
      if (
        !prepared &&
        released &&
        (!bat || motion.hit >= 0 || motion.follow >= 0.115)
      ) {
        timing = timingQuality(motion.hit, shotLevel);
        prepared = simulate(
          match,
          bowler,
          bat,
          timing,
          mode,
          motion.x * sign,
          motion.y,
          fieldPoints,
          choice.variation,
          choice.line,
          Math.random,
          players,
          flight,
          bat ? motion.shot : "Auto",
          motion.hit < 0 ? 1 : ((motion.hit - 1) * (runup + flightMs)) / 1000,
          motion.charge,
          { direction, power },
        );
        motion.charge = prepared.charged;
        motion.contact = prepared.read.contact;
        motion.shot = motion.contact.shot;
        motion.battingMode = prepared.read.mode;
      }
      const sinceImpact = motion.follow - (prepared?.read.contact.impactAt ?? 0.115);
      if (sinceImpact >= 0 && !outcome && prepared) {
        outcome = prepared;
        broadcast.strike(outcome.read.contact);
        motion.inPlay = outcome.inPlay;
        motion.pad = outcome.pad;
        motion.stumping = outcome.crease?.kind === "Stumping" ? outcome.crease.recovery : 0;
        motion.appeal = !!outcome.ball.out || !!outcome.appeal;
        motion.path = outcome.path;
        motion.bowled = outcome.ball.out === "Bowled";
        Object.assign(motion, {
          dx: outcome.dx * sign,
          dy: outcome.dy,
          loft: outcome.loft,
        });
        if (!bannerTriggered && outcome.ball.out === "Bowled") {
          showEventBanner("WICKET", `BOWLED · ${bats[s.striker].name}`);
          triggerFireworks("WICKET", "#fb7185", "#fde68a");
          signalUmpire("WICKET");
          bannerTriggered = true;
        }
        setPhase("contact");
      }
      if (
        outcome &&
        motion.bowled &&
        !broken &&
        motion.follow >= wicketTime(flight, outcome.read.contact.ball.time)
      ) {
        broadcast.impact("stumps", 0.83);
        broken = true;
      }
      // A defence or bottom edge can reach the turf before the camera cuts.
      if (
        outcome?.inPlay &&
        !motion.live &&
        !landed &&
        outcome.path.carry < outcome.read.travel &&
        sinceImpact >= outcome.path.airborne
      ) {
        landed = true;
        broadcast.impact("grass", 0.2, 1.04);
      }
      if (!motion.live) trackDistance(Math.min(0.255, sinceImpact));
      // Plan the pursuit during the follow-through, before the camera and
      // the running controls switch to the outfield.
      if (outcome?.inPlay && !chasePlan && sinceImpact >= 0.09) {
        chasePlan = chase(
          outcome,
          [...fieldPoints, recoveryPoint(flight.action, flight.releaseX, sign)],
          [...players, bowler],
        );
        planField(chasePlan, sign);
      }
      if (outcome?.inPlay && chasePlan && !motion.live && sinceImpact >= 0.255) {
        const ch = chasePlan;
        const runs = new Runs(
          runningTime(match.bat, bats[s.other]),
          target ? target - s.runs : Infinity,
        );
        liveStart = now - sinceImpact * 800;
        margin =
          (Math.random() - 0.5) * [1.8, 1.1, 0.55][level] +
          (target && target - s.runs >= (6 * f - s.balls) * 2 ? -0.45 : 0.12);
        motion.live = {
          ch,
          runs,
          time: Math.min(ch.deadline, sinceImpact),
          angle: outcome.read.angle,
          loft: outcome.loft,
        };
        setPhase("fielding");
        requestAnimationFrame(frame);
        return;
      }
      const live = motion.live;
      if (live && outcome) {
        const { ch, runs } = live;
        const elapsed = Math.max(0, (now - liveStart) * 0.00125);
        const time = (live.time = Math.min(elapsed, ch.deadline));
        live.settle = Math.min(0.28, Math.max(0, elapsed - ch.deadline));
        trackDistance(time);
        if (
          !landed &&
          ch.path &&
          ch.path.airborne < ch.flight &&
          ch.path.airborne <= time
        ) {
          landed = true;
          broadcast.impact(
            "grass",
            Math.min(0.46, 0.16 + ch.path.vertical * 0.02),
            1 + ch.path.horizontal * 0.004,
          );
        }
        if (earlyRun.current) {
          if (!ch.boundary) runs.call(0);
          earlyRun.current = false;
        }
        runs.advance(time);
        if (
          !broken &&
          !ch.boundary &&
          !ch.caught &&
          time >= ch.deadline &&
          (ch.arm.direct || (!runs.won && runs.start < ch.deadline))
        ) {
          broken = true;
          broadcast.impact("stumps", 0.66, 0.93);
        }
        if (!bat && !runs.won) autoCall(runs, ch, time, margin);
        const running = runs.start !== Infinity;
        setStatus(
          stage(ch, time) +
            " · " +
            (ch.relay && time >= ch.release
              ? ch.players[ch.relay.i].name
              : ch.player.name) +
            " · " +
            runs.completed +
            " home" +
            (running ? (runs.queued ? " · Next queued" : " · Running") : ""),
        );
        if ((!runs.won || ch.caught) && elapsed < ch.deadline + 0.28) {
          requestAnimationFrame(frame);
          return;
        }
        runs.finish(outcome.ball, s, ch);
        outcome.crease = runCheck(runs, ch, s, outcome.ball);
        if (!outcome.ball.runs && outcome.ball.extra === "B")
          delete outcome.ball.extra;
        outcome.read.runs = outcome.ball.extra ? 0 : outcome.ball.runs;
        outcome.read.wicket = !!outcome.ball.out;
        if (!ch.boundary) outcome.read.stop = ch.lead;
      } else if (motion.follow < (motion.contact?.miss && !motion.pad && !motion.bowled
        ? Math.max(.76, (-fieldPoints[9][1]-9)/Math.max(12,flight.outgoing)+.4)
        : .55) || !outcome) {
        requestAnimationFrame(frame);
        return;
      }
      // Check only a completed catch. A dropped chance stays live.
      const c = outcome.read.contact;
      const appeal =
        live?.ch.caught && c.edge
          ? edgeCheck(c, Math.random())
          : outcome.appeal;
      const final = outcome;
      if (final.crease) {
        const check = final.crease;
        if (!broken) broadcast.impact("stumps", 0.55, 1.05);
        setPhase("decision");
        signalUmpire("REFER");
        setPending({
          crease: check,
          name: bats[check.batter].name,
          reviewed: true,
          delivery: flight,
          contact: c,
          finish: () => {
            setPending(null);
            settle(final);
          },
        });
        return;
      }
      if (!appeal) return settle(final);
      const side = appeal.original === bat ? "user" : "cpu";
      const request: Review = { appeal, side, reviewed: false };
      if (!reviews[side]) return settle(final, request);
      if (side === "cpu") {
        if (!appeal.close || Math.random() > 0.55)
          return settle(final, request);
        request.reviewed = true;
      }
      setPhase("decision");
      signalUmpire(
        request.reviewed ? "REFER" : appeal.original ? "WICKET" : "NOT_OUT",
      );
      setPending({
        ...request,
        delivery: flight,
        contact: c,
        finish: (reviewed) => {
          setPending(null);
          settle(final, { ...request, reviewed });
        },
      });
    }
    let settled = false;
    function settle(
      outcome: ReturnType<typeof simulate>,
      decision: Review | null = null,
    ) {
      if (settled) return;
      settled = true;
      const live = motion.live;
      const { ball } = outcome;
      const ruling = decision && resolveReview(reviews, decision);
      if (ruling) {
        if (ruling.dismissal) ball.out = ruling.dismissal;
        else delete ball.out;
        outcome.read.wicket = ruling.out;
      }
      if ((decision || outcome.crease) && !ball.out) signalUmpire("NOT_OUT");
      if (!bannerTriggered) {
        if (ball.out) {
          const victimName =
            ball.out === "Run out"
              ? bats[ball.dismissed ?? s.striker].name
              : bats[s.striker].name;
          showEventBanner(
            "WICKET",
            `${ball.out.toUpperCase()} · ${victimName}`,
          );
          triggerFireworks("WICKET", "#fb7185", "#fde68a");
          signalUmpire("WICKET");
          bannerTriggered = true;
        } else if (ball.extra === "Wd") {
          showEventBanner("WIDE", "+1 EXTRA");
          signalUmpire("WIDE");
          bannerTriggered = true;
        } else if (ball.runs === 6) {
          showEventBanner("SIX", `${bats[s.striker].name} · 6 RUNS`);
          signalUmpire("SIX");
          triggerFireworks(
            "SIX",
            (bat ? userTeam : aiTeam).colors.light,
            (bat ? userTeam : aiTeam).colors.edge,
          );
          bannerTriggered = true;
        } else if (ball.runs === 4) {
          showEventBanner("FOUR", `${bats[s.striker].name} · 4 RUNS`);
          signalUmpire("FOUR");
          triggerFireworks("FOUR", (bat ? userTeam : aiTeam).colors.light);
          bannerTriggered = true;
        }
      }
      const next = score({ ...s, bowler: id }, ball);
      const highlight = captureHighlight(motion, ball, next.w > s.w,true);
      broadcast.announce(
        callFor(ball, s, next, !!live?.ch.boundary),
        !!past && finished(next, f, target),
        contextFor(match, next, ball, !!live?.ch.boundary),
      );
      const result =
        (ball.out === "Run out"
          ? "Run out · " +
            bats[ball.dismissed!].name +
            (ball.runs ? " · +" + ball.runs : "")
          : ball.out) ||
        (ball.extra === "B"
          ? ball.runs + " bye" + (ball.runs === 1 ? "" : "s")
          : ball.extra) ||
        (ball.runs === 6
          ? "Six!"
          : ball.runs === 4
            ? "Four!"
            : ball.runs === 0
              ? "Dot ball"
              : ball.runs + " run" + (ball.runs > 1 ? "s" : ""));
      const timingText =
        motion.hit < 0
          ? "Missed"
          : timing > 0.83
            ? "Perfect"
            : timing > 0.56
              ? "Good"
              : motion.hit < 1
                ? "Early"
                : "Late";
      const read: Read = {
        ...outcome.read,
        delivery: recordDelivery(s, next, flight, ball),
        wicket: next.w > s.w,
        boundary: !!live?.ch.boundary,
        releaseKph: releaseKph(flight.speed),
        carry:
          live?.ch.boundary && ball.runs === 6 ? outcome.path.carry : undefined,
        batRuns: !ball.extra || ball.extra === "Nb" ? ball.runs : 0,
      };
      save({
        s: next,
        memory: learn(memory, read, bat, level, !history.length || s.reset),
        history: [...history, read],
        lastBall: flight,
        lastReview: decision,
        lastCheck: outcome.crease ?? null,
        reviews: ruling?.reviews ?? reviews,
        wear: scuff(wear, flight),
        load: workload(
          load,
          bowler,
          match.bat,
          bats[s.other],
          live,
          next.reset,
        ),
        insight:
          flight.name +
          " · " +
          Math.round(flight.speed * 3.6) +
          " km/h · " +
          (motion.shot + " · " + outcome.read.contact.label) +
          (!bat && outcome.reason ? " · " + outcome.reason : "") +
          (live && !live.ch.boundary
            ? " · " +
              (live.ch.dive ? "Diving stop · " : "") +
              live.ch.player.name +
              (live.ch.relay
                ? " → " + live.ch.players[live.ch.relay.i].name + " (relay)"
                : "") +
              " · " +
              (live.ch.caught
                ? "Catch"
                : (live.ch.drop ? "Dropped · " : "") +
                  (live.ch.arm.wide
                    ? "Wide throw"
                    : live.ch.arm.direct
                      ? "Direct hit"
                      : "Clean return"))
            : ""),
        log:
          result +
          (decision?.reviewed
            ? " · DRS " +
              (decision.appeal.call
                ? "umpire’s call"
                : ruling?.lost
                  ? "upheld"
                  : "overturned")
            : "") +
          " · " +
          timingText +
          (bat ? " timing" : " release"),
      });
      if (next.reset) setVar(0);
      if (ball.out || next.reset || finished(next, f, target)) {
        gameplayStop();
      }
      motion.charge = false;
      motion.live = null;
      motion.t = -1;
      motion.dx = motion.dy = 0;
      motion.hit = -1;
      if (highlight?.outcome==="FIELDING") highlights.last=highlight;
      else if (highlight) highlights.play(highlight, true);
      setPhase("ready");
    }
    requestAnimationFrame(frame);
  }
  function runCommercialBreak(after: () => void) {
    void commercialBreak({
      onStart: () => {
        setAdPlaying(true);
        broadcast.listen(false);
      },
      onEnd: () => {
        setAdPlaying(false);
        broadcast.listen(sound && !paused);
        after();
      },
    });
  }
  async function claimFreeHitAd() {
    if (adPlaying || !bat || s.free || done) return;
    setRewardMsg("");
    const granted = await rewardedBreak({
      onStart: () => {
        setAdPlaying(true);
        broadcast.listen(false);
      },
      onEnd: () => {
        setAdPlaying(false);
        broadcast.listen(sound && !paused);
      },
    });
    if (granted) {
      save({ s: { ...useMatch.getState().s, free: true } });
      setRewardMsg("Free Hit activated for the next ball!");
    } else {
      setRewardMsg("Ad closed — no reward granted.");
    }
  }
  function resumeMatch() {
    const pausedAt = clock.current.pausedAt;
    if (pausedAt === null || adPlaying) return;
    const duration = performance.now() - pausedAt;
    clock.current.start += duration;
    clock.current.pausedAt = null;
    highlights.defer(duration);
    motion.paused = false;
    setPaused(false);
    setRewardMsg("");
    if (started && !done && !modal) gameplayStart();
  }
  function pauseMatch() {
    if (!started || modal || pending || motion.paused || adPlaying) return;
    clock.current.pausedAt = performance.now();
    motion.paused = true;
    setPaused(true);
    setRewardMsg("");
    gameplayStop();
  }
  function setup() {
    clock.current = { start: 0, target: 1, pausedAt: null };
    motion.paused = false;
    motion.t = motion.hit = -1;
    motion.live = motion.contact = motion.delivery = null;
    motion.dx = motion.dy = 0;
    earlyRun.current = false;
    setPhase("ready");
    setStatus("");
    showVictory(undefined);
    gameplayStop();
    setPaused(false);
    setRewardMsg("");
    highlights.stop(true);
    clearEventBanners();
    clearFireworks();
    signalUmpire("NONE");
    matchEndBannerShown.current = false;
    open("");
    save({ started: false, night });
  }
  function startFromLanding(cfg: MatchSetupConfig) {
    const startNow = () => {
      setPaused(false);
      setRewardMsg("");
      clearEventBanners();
      clearFireworks();
      signalUmpire("NONE");
      matchEndBannerShown.current = false;
      setNight(cfg.night);
      setFormat(cfg.format);
      setPitch(cfg.surface);
      setDifficulty(cfg.level);
      setXi(cfg.ids);
      setFirst(cfg.first);
      save({
        ...fresh(
          cfg.format,
          cfg.first,
          cfg.ids,
          cfg.userTeamId,
          cfg.aiTeamId,
          cfg.night,
          true,
        ),
        sound,
        level: cfg.level,
        surface: cfg.surface,
      });
      reset();
      open("");
    };
    if (past || s.balls > 0 || s.runs > 0 || s.w > 0) {
      runCommercialBreak(startNow);
    } else {
      startNow();
    }
  }
  function challenge() {
    if (!pending || pending.reviewed) return;
    signalUmpire("REFER");
    setPending({ ...pending, reviewed: true });
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (adPlaying) return;
      if (pending) {
        if (e.code === "KeyU" || e.code === "Space") {
          e.preventDefault();
          if (e.repeat) return;
          if (e.code === "Space") pending.finish(pending.reviewed);
          else challenge();
        }
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        if (e.repeat) return;
        if (modal) open("");
        else if (victory) showVictory(undefined);
        else if (paused) resumeMatch();
        else if (cut) skipHighlight();
        else if (started && !done) pauseMatch();
        else expand(false);
        return;
      }
      if (paused) {
        if (e.code === "Space") {
          e.preventDefault();
          resumeMatch();
        }
        return;
      }
      if (
        !started ||
        modal ||
        e.repeat ||
        (e.target instanceof HTMLSelectElement && e.code !== "Space")
      )
        return;
      if (busy && bat && ["KeyR", "KeyS"].includes(e.code)) {
        e.preventDefault();
        callRun(e.code === "KeyR");
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        advance();
        return;
      }
      if (!busy && (e.code === "KeyW" || e.code === "KeyA")) {
        open(e.code === "KeyW" ? "Wagon wheel" : "Match analysis");
        return;
      }
      if (victory) return;
      if (!busy && e.code === "KeyH" && highlights.last) {
        clearEventBanners();
        clearFireworks();
        highlights.play();
        return;
      }
      if (done || !bat || (busy && phase !== "timing")) return;
      if (
        !busy &&
        mode < 2 &&
        /^[0-7]$/.test(e.key) &&
        !e.altKey &&
        !e.ctrlKey &&
        !e.metaKey
      ) {
        select(shotTargets[Number(e.key)][mode + 1]);
        return;
      }
      const n = ["g", "l", "d"].indexOf(e.key.toLowerCase());
      if (n >= 0 && !busy) chooseMode(n);
      if (e.key.startsWith("Arrow")) {
        e.preventDefault();
        move(
          motion.x +
            (e.key === "ArrowLeft" ? -2 : e.key === "ArrowRight" ? 2 : 0),
          motion.y + (e.key === "ArrowUp" ? -3 : e.key === "ArrowDown" ? 3 : 0),
        );
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const warning = validateXI(userTeam, xi, format);
  const batControls = bat && !done && mode < 2 && (
    <BatControls
      points={fieldPoints}
      direction={direction}
      shot={selected}
      power={power}
      disabled={busy || !!pending}
      aim={aim}
      setPower={setPower}
    />
  );
  const result = winner
    ? teamName(winner.user) + " won by " + winner.margin
    : "Match tied";
  function card(a: Inn, user: boolean) {
    const team = user ? me : cpu;
    return (
      <section>
        <h3>
          {teamName(user)} · {a.runs}/{a.w} ({overs(a.balls)})
        </h3>
        {a.bat.map((p, i) => (
          <div className="row" key={i}>
            {team[i].name}
            <small>{p.out || (p.balls ? "Not out" : "—")}</small>
            <b>
              {p.runs} ({p.balls})
            </b>
          </div>
        ))}
        <h3>Bowling</h3>
        {a.bowl.map((p, i) =>
          p.balls || p.runs ? (
            <div className="row" key={i}>
              {(user ? cpu : me)[i].name}
              <small>{overs(p.balls)} ov</small>
              <b>
                {p.w}/{p.runs}
              </b>
            </div>
          ) : null,
        )}
      </section>
    );
  }
  if (!started) {
    return (
      <LandingPage
        adPlaying={adPlaying}
        initial={{
          userTeamId,
          aiTeamId,
          format: f,
          night,
          surface,
          level,
          first,
          ids,
        }}
        onStart={startFromLanding}
      />
    );
  }
  return (
    <div className={full ? "expanded" : ""}>
      <header inert={paused}>
        <nav>
          <div className="brand">
            <svg width="50" height="39" viewBox="0 0 50 39">
              <g fill="currentColor">
                <path d="M0 12h25L6 15M0 20h24L4 23M6 28h21L10 31" />
                <circle cx="31" cy="19" r="16" />
              </g>
              <path
                d="M21 6q18 6 20 26M18 9q18 6 20 26"
                fill="none"
                stroke="#101727"
                strokeWidth="2"
                strokeDasharray="3 1"
              />
            </svg>
            CRICKET <i>TACTICS</i>
          </div>
          <button className="new" disabled={busy} onClick={setup}>
            <Plus />
            New match
          </button>
          <button
            title={sound ? "Mute" : "Enable sound"}
            onClick={() => save({ sound: !sound })}
          >
            {sound ? <Volume2 /> : <VolumeX />}
          </button>
          <button
            title={paused ? "Resume" : "Pause (ESC)"}
            disabled={adPlaying || done || !!pending}
            onClick={() => (paused ? resumeMatch() : pauseMatch())}
          >
            {paused ? "Resume" : "Pause"}
          </button>
          <button
            title="How to play"
            disabled={busy || adPlaying}
            onClick={() => {
              gameplayStop();
              open("How to play");
            }}
          >
            <CircleHelp />
          </button>
        </nav>
      </header>
      <main inert={paused}>
        <div className="status">
          <span className="live">● {done ? "END" : "LIVE"}</span>
          {f} OVER MATCH <em /> {past ? "2ND" : "1ST"} INNINGS{" "}
          <button
            className="reportLink"
            disabled={busy}
            title="Pitch report"
            onClick={() => open("Pitch report")}
          >
            {surfaces[surface].name} pitch{" "}
            <span className="wearTag">{Math.round(rough * 100)}% worn</span>
            <ChevronRight />
          </button>
          <span className="ml-auto hidden sm:flex items-center gap-2">
            <Target />
            {bat ? "YOU ARE BATTING" : "YOU ARE BOWLING"}
          </span>
          <button
            disabled={busy}
            className="matchLight"
            title={night ? "Switch to day match" : "Switch to night match"}
            onClick={() => setNight(!night)}
          >
            {night ? <Moon /> : <Sun />}
            <span>{night ? "Night match" : "Day match"}</span>
          </button>
        </div>
        <div className="layout">
          <div className="bowling-panel">
            {!compact && !full && batControls}
            {!bat && !done ? (
              <fieldset disabled={busy}>
                <div className="match-panel-title">
                  <Target size={17} /> Bowling plan
                </div>
                <div
                  className="release-side"
                  role="group"
                  aria-label="Bowling side"
                >
                  {["Over the wicket", "Round the wicket"].map((label, i) => (
                    <button
                      key={label}
                      aria-pressed={round === !!i}
                      onClick={() => setRound(!!i)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {!bowler.spin && (
                  <select aria-label="Bowling action" value={style??""}
                    onChange={e=>{setStyle((e.target.value||undefined) as PaceAction|undefined);e.target.blur();}}>
                    <option value="">Auto · {actionFor(bowler,variation).style}</option>
                    {paceActions.map(a=><option value={a} key={a}>{a}</option>)}
                  </select>
                )}
                <PitchLocator
                  readOnly={busy}
                  line={line}
                  length={
                    targetLength ??
                    defaultLengthForVariation(bowler.spin, variation)
                  }
                  onChange={(pickedLine, pickedLength) => {
                    setLine(pickedLine);
                    setTargetLength(pickedLength);
                  }}
                  onReset={() => {
                    setLine(0);
                    setTargetLength(null);
                  }}
                />
                <div className="bowl-selects">
                  <button title="Edit field" onClick={() => open("Set field")}>
                    {active.name}
                  </button>
                  <select
                    aria-label="Delivery"
                    value={variation}
                    onChange={(e) => {
                      setVar(+e.target.value);
                      setTargetLength(null);
                      e.target.blur();
                    }}
                  >
                    {variations(bowler).map((v, i) => (
                      <option key={v} value={i}>
                        {v}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Line"
                    value={[-6, 0, 6].includes(line) ? line : "custom"}
                    onChange={(e) => {
                      setLine(+e.target.value);
                      e.target.blur();
                    }}
                  >
                    {![-6, 0, 6].includes(line) && (
                      <option value="custom" disabled>
                        Custom
                      </option>
                    )}
                    {["Leg", "Middle", "Off"].map((v, i) => (
                      <option key={v} value={(i - 1) * 6}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              </fieldset>
            ) : (
              <div className="last-delivery">
                <div className="match-panel-title">
                  <Target size={17} /> Delivery analysis
                </div>
                <PitchLocator
                  line={
                    lastBall ? sample(lastBall, lastBall.bounceAt).x * 24 : 0
                  }
                  length={lastBall?.length ?? 5.5}
                  readOnly
                  empty={!lastBall}
                />
                {lastBall ? (
                  <div className="last-info">
                    <b>
                      {lastBall.name} · {Math.round(lastBall.speed * 3.6)} km/h
                    </b>
                    <span>
                      {lastBall.round ? "Round" : "Over"} the wicket ·{" "}
                      {history.at(-1)?.contact?.label}
                    </span>
                  </div>
                ) : (
                  <div className="last-info">
                    <b>Awaiting first ball</b>
                    <span>See where the ball pitched after each delivery.</span>
                  </div>
                )}
              </div>
            )}
            <div className="review-tools">
              <div>
                <b>DRS</b>
                <span>
                  You <b>{reviews.user}</b>
                </span>
                <span>
                  CPU <b>{reviews.cpu}</b>
                </span>
              </div>
              <button
                disabled={busy || !lastBall || !history.at(-1)?.contact}
                onClick={() => open("Edge check")}
              >
                <TableProperties size={16} /> Edge check · Last ball
              </button>
            </div>
          </div>
          <div className={bat ? "play batting" : "play"}>
            <div className="scene" ref={sceneRef}>
              <div ref={ground} />
              {victory ? (
                <>
                  <div className="victory-title" role="status">
                    <span className="winner-crest">
                      <TeamCrest team={victory.team} size="sm" />
                    </span>
                    <span className="winner-copy">
                      <small>
                        <Trophy />
                        Match winners
                      </small>
                      <b>{victory.team.name}</b>
                    </span>
                    <span className="winner-margin">
                      Won by<b>{victory.margin}</b>
                    </span>
                  </div>
                  <button
                    className="skip-victory"
                    title="Skip celebration (Esc)"
                    onClick={() => showVictory(undefined)}
                  >
                    <SkipForward /> Skip
                  </button>
                </>
              ) : (
                <>
                  {winner && !cut && !busy && (
                    <button
                      className="mapbutton"
                      title="Replay victory celebration"
                      onClick={playVictory}
                    >
                      <Trophy />
                      Celebration
                    </button>
                  )}
                  {!busy && !cut && !closeUp && (
                    <TVGraphic
                      key={Number(!!past) + "-" + history.length + "-" + id}
                      score={s}
                      history={history}
                      bats={bats}
                      bowler={bowler}
                      bowlerId={id}
                      action={bat?undefined:style}
                      batting={bat ? userTeam : aiTeam}
                      bowling={bat ? aiTeam : userTeam}
                      done={done}
                    />
                  )}
                  {!busy && !cut && (
                    <button
                      className="view3d portrait"
                      title="Player close-up"
                      aria-pressed={closeUp}
                      onClick={() => {
                        setFreezeRelease(false);
                        setInspectSeam(false);
                        setCloseUp(!closeUp);
                      }}
                    >
                      {closeUp ? "Back to pitch" : bat ? "Player close-up" : "Action preview"}
                    </button>
                  )}
                  {!busy && !cut && (
                    <button
                      className="view3d"
                      title="Switch camera"
                      onClick={() => {
                        setCloseUp(false);
                        setView((view + 1) % 3);
                      }}
                    >
                      <Camera />
                      {["Batter", "Broadcast", "Side"][view]}
                    </button>
                  )}
                  {!busy && !cut && !bat && closeUp && (
                    <button className="mapbutton" aria-pressed={freezeRelease}
                      onClick={() => {
                        setInspectSeam(false);
                        setFreezeRelease(!freezeRelease);
                      }}>
                      <Target />
                      {freezeRelease ? "Play action" : "Freeze release"}
                    </button>
                  )}
                  {!busy && !cut && !bat && closeUp && freezeRelease && (
                    <button className="mapbutton seam-camera" aria-pressed={inspectSeam}
                      onClick={() => setInspectSeam(!inspectSeam)}>
                      <Camera />
                      {inspectSeam ? "Show bowler" : "Inspect seam"}
                    </button>
                  )}
                  {!done && !busy && !cut && (bat || !closeUp) && (
                    <button
                      className="mapbutton"
                      onClick={() => open(bat ? "Opponent field" : "Set field")}
                    >
                      <Target />
                      {bat ? "View field" : "Set field"}
                    </button>
                  )}
                  {!cut && (
                    <button
                      title="Toggle focus view"
                      onClick={() => expand(!full)}
                    >
                      {full ? <Minimize /> : <Maximize />}
                    </button>
                  )}
                  {cut && highlights.last && (
                    <span
                      role="group"
                      className={
                        "highlightStrip " +
                        (replaying ? "replaying" : "celebrating")
                      }
                      aria-label="Match highlight"
                    >
                      <span className="replayTag">
                        {replaying ? "Replay" : "Live"} <i />{" "}
                        {highlights.last.outcome}
                      </span>
                      <span className="replayName">
                        {highlights.last.name}{" "}
                        <em>
                          {cut === "contact"
                            ? "Slow motion"
                            : cut === "finish"
                              ? highlights.last.outcome==="FIELDING" ?
                                (highlights.last.shot.live?.ch.dive?"Dive & return":highlights.last.shot.live?.ch.relay?"Relay throw":"Pickup & throw")
                                : highlights.last.dismissal || "At the rope"
                              : highlights.last.dismissal ||
                                highlights.last.shot.shot}
                        </em>
                      </span>
                      <button onClick={skipHighlight} title="Skip highlight">
                        <SkipForward size={15} /> Skip
                      </button>
                    </span>
                  )}
                  {!busy && !cut && highlights.last && (
                    <button
                      className="view3d replayButton"
                      title="Replay last highlight (H)"
                      onClick={() => {
                        clearEventBanners();
                        clearFireworks();
                        highlights.play();
                      }}
                    >
                      <RotateCcw /> Replay
                    </button>
                  )}
                  {!busy && !cut && (log || done) && (
                    <strong>
                      {done ? (past ? result : "Innings break") : log}
                    </strong>
                  )}
                </>
              )}
            </div>
            <DeliveryStrip
              ref={statsRef}
              busy={busy}
              open={() => open("Wagon wheel")}
              analyze={() => open("Match analysis")}
              last={{
                speed: lastBall ? releaseKph(lastBall.speed) : undefined,
                distance: shotDistance(history.at(-1)),
                projected: !!history.at(-1)?.carry,
              }}
            />
            <div
              className={meterActive ? "timing" : "timing standby"}
              aria-hidden={!meterActive}
            >
              <div>
                {phase === "played" || phase === "contact"
                  ? motion.follow >= 0
                    ? motion.shot
                    : "Locked in"
                  : bat
                    ? "Time your shot"
                    : "Time your release"}
              </div>
              <div className={meterActive ? "meter-rail track" : "meter-rail"}>
                <div ref={meter} />
              </div>
              <div className="flex justify-between">
                <small>Early</small>
                <small>Perfect</small>
                <small>Late</small>
              </div>
            </div>
            {bat && !pending && !done && phase !== "fielding" && (
              <div className="setupBat">
                <label>
                  Shot
                  <select
                    aria-label="Shot"
                    disabled={busy}
                    value={selected}
                    onChange={(e) => {
                      select(e.target.value);
                      e.target.blur();
                    }}
                  >
                    {choices[mode].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <div className="steps">
                  {bowler.spin && (
                    <button
                      title="Advance down the pitch against spin. A miss risks stumping."
                      aria-pressed={motion.charge}
                      className={motion.charge ? "active" : ""}
                      onClick={() => move(motion.x, -6, true)}
                    >
                      Charge
                    </button>
                  )}
                  {["Front", "Neutral", "Back"].map((v, i) => (
                    <button
                      key={v}
                      className={
                        !motion.charge && Math.sign(motion.y) === i - 1
                          ? "active"
                          : ""
                      }
                      onClick={() => move(motion.x, (i - 1) * 6)}
                    >
                      {v}
                    </button>
                  ))}
                </div>
                <div className="shift">
                  <button
                    aria-label="Step left"
                    onClick={() => move(motion.x - 2, motion.y)}
                  >
                    ←
                  </button>
                  <button
                    aria-label="Step forward"
                    title="Step forward"
                    onClick={() => move(motion.x, motion.y - 3)}
                  >
                    ↑
                  </button>
                  <button title="Center stance" onClick={() => move(0, 0)}>
                    {motion.x === 0 && motion.y === 0
                      ? "C"
                      : `${motion.y < 0 ? "F" : motion.y > 0 ? "B" : ""}${motion.x < 0 ? "L" : motion.x > 0 ? "R" : ""}`}
                  </button>
                  <button
                    aria-label="Step back"
                    title="Step back (safe from stumps)"
                    onClick={() => move(motion.x, motion.y + 3)}
                  >
                    ↓
                  </button>
                  <button
                    aria-label="Step right"
                    onClick={() => move(motion.x + 2, motion.y)}
                  >
                    →
                  </button>
                </div>
              </div>
            )}
            {(compact || full) &&
              !pending &&
              phase !== "fielding" &&
              batControls}
            {bat && !pending && !done && phase !== "fielding" && mode < 2 && (
              <div
                className="shot-targets"
                role="group"
                aria-label="Shot direction"
              >
                {shotTargets.map((target, i) => {
                  const shot = target[mode + 1];
                  return (
                    <button
                      key={target[0]}
                      type="button"
                      disabled={busy}
                      aria-pressed={selected === shot}
                      aria-keyshortcuts={String(i)}
                      title={`${i} · ${i === 0 ? "Choose from line and bounce" : shot}`}
                      onClick={() => select(shot)}
                    >
                      <span aria-hidden="true">
                        {["✦", "↙", "←", "↖", "↑", "↗", "→", "↘"][i]}{" "}
                        <small>{i}</small>
                      </span>
                      {target[0]}
                    </button>
                  );
                })}
              </div>
            )}
            {pending ? null : phase === "fielding" ? (
              <div className="runbar">
                <div aria-live="polite">{status || "Ball in play"}</div>
                {bat && !motion.live?.ch.boundary && (
                  <>
                    <button className="primary" onClick={() => callRun(true)}>
                      Run <kbd>R</kbd>
                    </button>
                    <button onClick={() => callRun(false)}>
                      Stop next <kbd>S</kbd>
                    </button>
                  </>
                )}
              </div>
            ) : (
              <div className="controls">
                {!done && bat && (
                  <div className="modes">
                    {["Ground", "Loft", "Defend"].map((v, i) => (
                      <button
                        key={v}
                        disabled={busy}
                        className={mode === i ? "active" : ""}
                        onClick={() => chooseMode(i)}
                      >
                        {[<MoveRight />, <MoveUpRight />, <Shield />][i]}
                        {v}
                        <kbd>{"GLD"[i]}</kbd>
                      </button>
                    ))}
                  </div>
                )}
                <button
                  className="primary"
                  disabled={phase === "played" || phase === "contact"}
                  onClick={advance}
                >
                  <Play fill="currentColor" />
                  {done
                    ? past
                      ? "New match"
                      : "Start chase"
                    : busy
                      ? phase === "played" || phase === "contact"
                        ? "Playing…"
                        : bat
                          ? "Play shot"
                          : "Release"
                      : bat
                        ? "Next ball"
                        : "Bowl"}
                  <kbd>Space</kbd>
                </button>
              </div>
            )}
          </div>
          <aside>
            <section className="score">
              <div className="teams">
                <Badge isUser={bat} />
                <b>{teamName(bat)}</b>
                <small>vs</small>
                <b>{teamName(!bat)}</b>
                <Badge isUser={!bat} />
              </div>
              <div className="numbers">
                {s.runs}
                <span>/{s.w}</span>
                <div>
                  <b>
                    {overs(s.balls)} <small>/ {f} ov</small>
                  </b>
                  <label>
                    {s.free ? "FREE HIT" : pp ? "POWERPLAY" : "OPEN FIELD"}
                  </label>
                </div>
              </div>
              <div className="rates">
                CRR <b>{((s.runs * 6) / (s.balls || 1)).toFixed(2)}</b>
                {past ? (
                  (() => {
                    const runsNeeded = Math.max(0, target - s.runs);
                    const ballsLeft = Math.max(0, f * 6 - s.balls);
                    const rrr =
                      runsNeeded === 0
                        ? "0.00"
                        : ballsLeft > 0
                          ? ((runsNeeded * 6) / ballsLeft).toFixed(2)
                          : "—";
                    return (
                      <>
                        <em />
                        RRR <b>{rrr}</b>
                        <em />
                        Target <b>{target}</b>
                        <em />
                        Need{" "}
                        <b>
                          {runsNeeded} off {ballsLeft}
                        </b>
                      </>
                    );
                  })()
                ) : (
                  <>
                    <em />
                    Balls left <b>{f * 6 - s.balls}</b>
                  </>
                )}
              </div>
            </section>
            {mind && (
              <DynamicsButton
                mind={mind}
                bat={bat}
                busy={busy}
                open={() => open("Match dynamics")}
              />
            )}
            <section>
              <h4>
                Batting <span>R</span>
                <span>B</span>
              </h4>
              {[s.striker, s.other].map((i, k) => (
                <div className="player" key={i}>
                  <div>
                    {bats[i].name} {!k && <i>✱</i>}{" "}
                    <Energy value={bats[i].energy} />
                  </div>
                  <b>{s.bat[i].runs}</b>
                  <small>{s.bat[i].balls}</small>
                </div>
              ))}
            </section>
            <section>
              <h4>
                Bowling <span>W–R</span>
                <span>OV</span>
              </h4>
              <div className="player">
                {!bat && pick && !done ? (
                  <select
                    aria-label="Bowler"
                    disabled={busy}
                    value={id}
                    onChange={(e) => {
                      save({ s: { ...s, bowler: +e.target.value } });
                      setVar(0);
                      setStyle(undefined);
                      e.target.blur();
                    }}
                  >
                    {options.map((i) => (
                      <option key={i} value={i}>
                        {bowls[i].name} · {bowls[i].energy}%
                      </option>
                    ))}
                  </select>
                ) : (
                  <div>
                    {bowler.name} <Energy value={bowler.energy} />
                  </div>
                )}
                <b>
                  {stats.w}–{stats.runs}
                </b>
                <small>{overs(stats.balls)}</small>
              </div>
              <small>{actionLabel(bowler,bat?undefined:style)}</small>
            </section>
            <section>
              <h4>{s.reset ? "Last" : "This"} over</h4>
              <div className="balls">
                {[
                  ...s.over,
                  ...Array(Math.max(0, 6 - s.over.length)).fill(""),
                ].map((v, i) => (
                  <span
                    key={i}
                    className={v === "W" ? "out" : v ? "filled" : ""}
                  >
                    {v}
                  </span>
                ))}
              </div>
            </section>
            <button
              className="cardlink"
              disabled={busy}
              onClick={() => open("Scorecard")}
            >
              <TableProperties />
              Scorecard
              <ChevronRight className="ml-auto" />
            </button>
          </aside>
        </div>
        <div className="intel">
          <Target />
          <b>{active.name}</b>
          <span>
            {motion.live
              ? "Throw accuracy " +
                motion.live.ch.player.throwing +
                " · Running speed " +
                match.bat.running +
                " / " +
                bats[s.other].running
              : insight ||
                (bat ? plan.reason : "Select Set field to move your fielders.")}
          </span>
          <small>{levels[level]} AI</small>
        </div>
        <footer>
          {bat ? (
            <>
              <kbd>←</kbd>
              <kbd>↑</kbd>
              <kbd>↓</kbd>
              <kbd>→</kbd> Move batter <em />
              <kbd>R</kbd> Run <kbd>S</kbd> Stop next
            </>
          ) : (
            "Choose your field, delivery and line."
          )}
          <em />
          <kbd>Space</kbd> Start & time {bat ? "shot" : "release"}
        </footer>
      </main>
      {pending && (
        <ReviewDialog
          night={night}
          pending={pending}
          reviews={reviews}
          challenge={challenge}
        />
      )}
      {modal && (
        <div className="backdrop" onClick={() => open("")}>
          <article
            className={modal.endsWith("field") ? "fieldmodal" : ""}
            onClick={(e) => e.stopPropagation()}
          >
            <h2>
              {modal === "Wagon wheel" ? "Match analysis" : modal}
              <button title="Close" onClick={() => open("")}>
                <X />
              </button>
            </h2>
            {modal === "Wagon wheel" || modal === "Match analysis" ? (
              <MatchAnalysis
                initial={modal === "Wagon wheel" ? modal : "Pitch map"}
                format={f}
                innings={[
                  ...(past && pastHistory
                    ? [
                        {
                          number: 1,
                          team: teamName(!bat),
                          short: (bat ? aiTeam : userTeam).shortName,
                          bowlers: bats,
                          players: bowls,
                          history: pastHistory,
                        },
                      ]
                    : []),
                  {
                    number: past ? 2 : 1,
                    team: teamName(bat),
                    short: (bat ? userTeam : aiTeam).shortName,
                    bowlers: bowls,
                    players: bats,
                    history,
                  },
                ]}
              />
            ) : modal === "Edge check" &&
              lastBall &&
              history.at(-1)?.contact ? (
              <Evidence
                night={night}
                contact={history.at(-1)!.contact!}
                delivery={lastBall}
                decision={lastReview}
                crease={lastCheck}
              />
            ) : modal === "Pitch report" ? (
              <PitchReport
                surface={surface}
                delivery={lastBall}
                wear={wear}
                end={end}
                contact={history.at(-1)?.contact}
              />
            ) : modal.endsWith("field") ? (
              <FieldBoard
                current={active}
                players={players}
                shots={history
                  .filter(
                    (r) => r.striker === s.striker && r.runs > 0 && r.travel,
                  )
                  .slice(-6)}
                pp={pp}
                bat={match.bat}
                editable={!bat}
                reason={plan.reason}
                apply={(draft) => {
                  if (!bat) save({ field: draft });
                  open("");
                }}
              />
            ) : modal === "Match dynamics" && mind ? (
              <DynamicsReport
                mind={mind}
                memory={memory}
                batter={match.bat.name}
                bowler={bowler.name}
                bat={bat}
                level={levels[level]}
                reset={() => save({ memory: newMemory() })}
              />
            ) : modal === "Scorecard" ? (
              <>
                {past && card(past, first)}
                {card(s, bat)}
              </>
            ) : modal === "How to play" ? (
              <div className="help">
                <h3>Batting</h3>Choose Ground (G) for control, Loft (L) for
                distance or Defend (D) to protect your wicket. Use the arrows to
                adjust your stance before the ball. Ground shots include
                Back-foot punch and Paddle sweep. Skip the second press to leave
                the ball or duck under a bouncer. Your wicket is still at risk.
                <h3>Aim and power</h3>Drag the joystick before the delivery. Up
                is straight, right is off side, left is leg side and down is
                behind the keeper. Orange dots show fielders. Tap the centre for
                Auto. Focus the stick and use arrows for 1° steps, or Shift and
                arrows for 15°. Slide Power down for a soft push or above 75%
                for a harder swing with less room for timing errors. Reset
                restores Auto and 75% power.<h3>Timing</h3>Press Space or tap
                Next ball. Press again as the marker crosses the green center.
                Press R after hitting to run, then R again to queue another. S
                cancels the next run. A crossing already underway must finish.
                Watch for wide throws and run-outs. Boundaries score
                automatically.<h3>Bowling</h3>Pick an eligible bowler at the
                start of each over. Choose over or round the wicket, then drag
                the pitch marker to set line and length. Press Space twice to
                start and time your release. Choose Set field to place your nine
                fielders and keeper. Save named formations for future matches.
                View field shows the opponent’s placements when batting. On Pro
                and Expert, follow a short ball with a well-timed yorker or
                slower ball. Repeating the same line and length lets the AI
                anticipate your delivery.
                <h3>Adaptive AI</h3>On Pro and Expert, select the confidence,
                rhythm and pressure bars to see what the AI has learned. It
                remembers recent patterns on this device across matches. Vary
                your shots and change your bowling sequence to catch it out.
                <h3>Pitch and shot selection</h3>In Ground or Loft, tap a
                direction or press 1–7 from fine leg through straight to third
                man. Directions match the wagon wheel for either batting hand.
                Press 0 for Auto or choose a specific stroke under Shot. Use the
                arrows before the bounce to adjust your feet. Front suits full
                balls, Back suits short ones. The center button resets your
                stance. Open the pitch report above the field to review swing,
                bounce and turn. Step back for short balls and forward for full
                ones. On dry pitches, try Ground against spin for a sweep.
                <h3>Energy and fielding</h3>
                Lightning shows energy. Bowling, running and diving tire
                players. Rest and breaks restore energy. Tired players move
                slower and lose accuracy. A lime ring marks the lead fielder and
                cyan marks a relay receiver.<h3>Highlights and sound</h3>
                Sixes, fours and wickets have automatic slow-motion replays. The
                winning XI lifts the trophy after the last replay. Press Esc to
                skip or select Celebration to watch it again. Skip with Esc, or
                start the next ball immediately with Space. Press H or choose
                Replay to watch again before the next delivery. The speaker
                controls commentary, crowd and on-field sounds.
                <h3>Winning</h3>
                Outscore your opponent in two innings. Start a new match to
                change overs, batting order and your XI.
                <h3>Cameras</h3>
                Switch between Batter, Bowler and Side between deliveries.
                Player close-up shows your striker or bowler until the next
                ball.
                <h3>Shot analysis</h3>
                Ball speed is measured at release. Distance tracks the ball
                until the stop or boundary. For sixes, estimated carry is the
                projected distance to the first bounce. Press W between balls to
                inspect the wagon wheel by batter and innings. Press A for pitch
                maps, scoring zones, Manhattan and worm graphs and partnerships.
                Tap the on-field stats banner to cycle through both batters, the
                bowler and the latest partnership.
                <h3>Third umpire</h3>
                Choose Charge against spin to step out. A miss can give the
                keeper a stumping chance. Run outs, tight returns and stumpings
                go to the third umpire automatically. Scrub the replay or step
                frame by frame to check the bat when the bails light up. These
                checks cost no reviews.
                <h3>Decision review</h3>
                On a disputed LBW or catch, press U to review or Space to
                accept. Each side has two reviews per innings. Overturned
                decisions and umpire’s call retain the review. Press Space to
                continue after tracking. Edge check shows the last delivery
                without changing the score.
                <h3>Player credits</h3>
                Cricket movement tracks adapted from{" "}
                <a href="https://commons.wikimedia.org/wiki/File:High_Beach_CC_v_Woodford_Wells_CC_at_High_Beach,_Essex,_England_off_drive_square_drive_and_cut_shots_1.webm">
                  High Beach CC v Woodford Wells CC by Acabashi
                </a>
                . The sampled and retargeted drive, bowling and wicketkeeping
                tracks are available under{" "}
                <a href="https://creativecommons.org/licenses/by-sa/4.0/">
                  CC BY-SA 4.0
                </a>
                . Faces adapted from{" "}
                <a href="https://github.com/mrdoob/three.js/tree/r180/examples/models/gltf/LeePerrySmith">
                  Infinite, 3D Head Scan
                </a>{" "}
                by Lee Perry-Smith / Infinite-Realities under{" "}
                <a href="https://creativecommons.org/licenses/by/3.0/">
                  CC BY 3.0
                </a>
                . Faces have been reshaped, recolored and fitted to the team
                kits.
                <p>
                  Motion data from the{" "}
                  <a href="https://mocap.cs.cmu.edu/">
                    CMU Graphics Lab Motion Capture Database
                  </a>
                  , funded by NSF EIA-0196217. BVH conversion by Bruce Hahne.
                </p>
              </div>
            ) : (
              <>
                <h3>Match length</h3>
                <div className="modes">
                  {([2, 5, 10] as const).map((n) => (
                    <button
                      key={n}
                      className={format === n ? "active" : ""}
                      onClick={() => setFormat(n)}
                    >
                      {n} overs
                    </button>
                  ))}
                </div>
                <h3>Pitch conditions</h3>
                <div className="surfaces">
                  {surfaces.map((v, i) => (
                    <button
                      key={i}
                      className={pitch === i ? "active" : ""}
                      onClick={() => setPitch(i)}
                    >
                      <span style={{ background: v.tint }} />
                      {v.name}
                    </button>
                  ))}
                </div>
                <p className="pitchhint">{surfaces[pitch].report}</p>
                <h3>AI difficulty</h3>
                <div className="modes">
                  {levels.map((v, i) => (
                    <button
                      key={v}
                      className={difficulty === i ? "active" : ""}
                      onClick={() => setDifficulty(i)}
                    >
                      {v}
                    </button>
                  ))}
                </div>
                <h3>{userTeam.name}</h3>
                <div className="modes">
                  {["Bat first", "Bowl first"].map((v, i) => (
                    <button
                      key={v}
                      className={batFirst === !i ? "active" : ""}
                      onClick={() => setFirst(!i)}
                    >
                      {v}
                    </button>
                  ))}
                </div>
                <details>
                  <summary>Playing XI & batting order ({xi.length}/11)</summary>
                  <small>Role · Batting / Bowling</small>
                  {[
                    ...xi,
                    ...roster.map((_, i) => i).filter((i) => !xi.includes(i)),
                  ].map((i, k) => (
                    <div className="row" key={i}>
                      <label>
                        <input
                          type="checkbox"
                          checked={xi.includes(i)}
                          onChange={() =>
                            setXi(
                              xi.includes(i)
                                ? xi.filter((j) => j !== i)
                                : [...xi, i],
                            )
                          }
                        />{" "}
                        {roster[i].name}
                      </label>
                      <small>
                        {roster[i].role} · {roster[i].bat}/{roster[i].bowl}
                      </small>
                      {xi.includes(i) &&
                        [-1, 1].map((d) => (
                          <button
                            key={d}
                            title={d === 1 ? "Move down" : "Move up"}
                            disabled={k + d < 0 || k + d >= xi.length}
                            onClick={() => {
                              let a = xi.slice();
                              a.splice(k, 1);
                              a.splice(k + d, 0, i);
                              setXi(a);
                            }}
                          >
                            {d === 1 ? <ArrowDown /> : <ArrowUp />}
                          </button>
                        ))}
                    </div>
                  ))}
                </details>
                <p>
                  {warning || "Starting a match replaces the current game."}
                </p>
                <button
                  className="primary"
                  disabled={!!warning}
                  onClick={() => {
                    clearEventBanners();
                    save({
                      ...fresh(format, batFirst, xi),
                      sound,
                      level: difficulty,
                      surface: pitch,
                    });
                    reset();
                    open("");
                  }}
                >
                  Start match <ChevronRight />
                </button>
              </>
            )}
          </article>
        </div>
      )}
      {paused && (
        <div
          className="pause-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Match paused"
        >
          <div className="pause-card">
            <h2>Match Paused</h2>
            <button
              type="button"
              className="primary"
              disabled={adPlaying}
              onClick={resumeMatch}
            >
              Resume Match <kbd>Space</kbd>
            </button>
            {bat && !busy && !s.free && !done && (
              <button
                type="button"
                className="ad-btn"
                disabled={adPlaying}
                onClick={() => void claimFreeHitAd()}
              >
                <span className="ad-pill">AD</span> Watch Ad: Free Hit
              </button>
            )}
            <button type="button" disabled={adPlaying} onClick={setup}>
              Back to Menu
            </button>
            {rewardMsg && <p className="pause-note">{rewardMsg}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
