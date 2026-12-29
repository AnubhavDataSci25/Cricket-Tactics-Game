import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronRight,
  Cpu,
  Flame,
  Hexagon,
  Moon,
  Music2,
  Orbit,
  Play,
  Sparkles,
  Sun,
  VolumeX,
  Wand2,
} from "lucide-react";
import type { Format } from "./engine";
import { surfaces } from "./physics";
import { levels } from "./tactics";
import {
  TEAMS,
  autoPickXI,
  getTeam,
  getTeamRatings,
  validateXI,
  type TeamConfig,
  type TeamIcon,
  type TeamId,
} from "./teams";
import animeStadiumBg from "./assets/anime-stadium-bg.jpg";
import animeBatterBg from "./assets/anime-batter-bg.jpg";
import menuTheme from "./assets/Powerplay.mp3";
import { safeStorage } from "./storage";
import "./landing.css";

const HERO_BACKGROUNDS = [animeStadiumBg, animeBatterBg];

type Step = "teams" | "match" | "toss" | "xi";

export interface MatchSetupConfig {
  userTeamId: TeamId;
  aiTeamId: TeamId;
  format: Format;
  night: boolean;
  surface: number;
  level: number;
  first: boolean;
  ids: number[];
}

export function TeamCrest({
  team,
  size = "md",
}: {
  team: TeamConfig;
  size?: "sm" | "md" | "lg";
}) {
  const iconProps = { strokeWidth: 2.2 };
  const iconMap: Record<TeamIcon, React.ReactNode> = {
    sparkles: <Sparkles {...iconProps} />,
    flame: <Flame {...iconProps} />,
    orbit: <Orbit {...iconProps} />,
    hexagon: <Hexagon {...iconProps} />,
    cpu: <Cpu {...iconProps} />,
  };
  return (
    <span
      className={
        size === "sm"
          ? "team-crest team-crest--sm"
          : size === "lg"
            ? "team-crest team-crest--lg"
            : "team-crest"
      }
      style={{
        background: `linear-gradient(135deg, ${team.colors.light}, ${team.colors.mid} 55%, ${team.colors.deep})`,
        color: team.colors.ink,
      }}
      aria-hidden="true"
    >
      {iconMap[team.icon]}
    </span>
  );
}

interface LandingPageProps {
  initial: MatchSetupConfig;
  adPlaying: boolean;
  onStart: (config: MatchSetupConfig) => void;
}

function MenuMusic({ paused }: { paused: boolean }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [enabled, setEnabled] = useState(
    () => safeStorage.getItem("ct-menu-music") !== "off",
  );
  useEffect(() => {
    const player = audio.current!;
    player.volume = 0.22;
    if (!enabled || paused) return;
    function syncPlayback() {
      if (document.hidden) player.pause();
      // Autoplay can be blocked until a real tap or key press.
      else if (player.paused) void player.play().catch(() => {});
    }
    syncPlayback();
    document.addEventListener("visibilitychange", syncPlayback);
    window.addEventListener("click", syncPlayback);
    window.addEventListener("keydown", syncPlayback);
    return () => {
      document.removeEventListener("visibilitychange", syncPlayback);
      window.removeEventListener("click", syncPlayback);
      window.removeEventListener("keydown", syncPlayback);
      player.pause();
    };
  }, [enabled, paused]);

  return (
    <>
      <audio
        ref={audio}
        loop
        src={menuTheme}
        preload={enabled ? "auto" : "none"}
      />
      <button
        type="button"
        className="menu-music"
        aria-label="Menu music"
        aria-pressed={enabled}
        title={enabled ? "Mute menu music" : "Play menu music"}
        onClick={() => {
          safeStorage.setItem("ct-menu-music", enabled ? "off" : "on");
          setEnabled(!enabled);
        }}
      >
        {enabled ? <Music2 size={16} /> : <VolumeX size={16} />}
        <span>Music {enabled ? "on" : "off"}</span>
      </button>
    </>
  );
}

export function LandingPage({ initial, onStart, adPlaying }: LandingPageProps) {
  const [step, setStep] = useState<Step>("teams");
  const [bgIndex, setBgIndex] = useState(0);
  const [userTeamId, setUserTeamId] = useState<TeamId>(initial.userTeamId);
  const [aiTeamId, setAiTeamId] = useState<TeamId>(
    initial.aiTeamId === initial.userTeamId
      ? TEAMS.find((t) => t.id !== initial.userTeamId)!.id
      : initial.aiTeamId,
  );
  const [format, setFormat] = useState<Format>(initial.format);
  const [night, setNight] = useState<boolean>(initial.night);
  const [surface, setSurface] = useState<number>(initial.surface);
  const [level, setLevel] = useState<number>(initial.level);
  const [ids, setIds] = useState<number[]>(initial.ids);

  // Toss state
  const [call, setCall] = useState<"HEADS" | "TAILS">("HEADS");
  const [flipping, setFlipping] = useState(false);
  const [coinResult, setCoinResult] = useState<"HEADS" | "TAILS" | null>(null);
  const [tossWinner, setTossWinner] = useState<"user" | "ai" | null>(null);
  const [first, setFirst] = useState<boolean>(initial.first);
  const [aiDecision, setAiDecision] = useState<"bat" | "bowl" | null>(null);
  const flipTimer = useRef<number | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      setBgIndex((i) => (i + 1) % HERO_BACKGROUNDS.length);
    }, 9000);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => {
    setBgIndex(step === "toss" || step === "xi" ? 1 : 0);
  }, [step]);
  useEffect(() => {
    return () => {
      if (flipTimer.current !== null) window.clearTimeout(flipTimer.current);
    };
  }, []);

  const userTeam = getTeam(userTeamId);
  const aiTeam = getTeam(aiTeamId);
  const ratingsMap = useMemo(
    () =>
      Object.fromEntries(TEAMS.map((t) => [t.id, getTeamRatings(t)])) as Record<
        TeamId,
        ReturnType<typeof getTeamRatings>
      >,
    [],
  );

  const xiWarning = validateXI(userTeam, ids, format);
  const minBowlers = format === 2 ? 2 : 5;
  const wkCount = ids.filter((i) => userTeam.players[i]?.role === "WK").length;
  const bowlCount = ids.filter(
    (i) => (userTeam.players[i]?.bowl ?? 0) > 0,
  ).length;
  const tossComplete = tossWinner !== null && !flipping;
  const canStart = tossComplete && !xiWarning;

  function resetToss() {
    if (flipTimer.current !== null) {
      window.clearTimeout(flipTimer.current);
      flipTimer.current = null;
    }
    setFlipping(false);
    setCoinResult(null);
    setTossWinner(null);
    setAiDecision(null);
  }

  function pickUserTeam(id: TeamId) {
    if (id === userTeamId) return;
    if (id === aiTeamId) setAiTeamId(userTeamId);
    setUserTeamId(id);
    setIds(autoPickXI(getTeam(id), format));
    resetToss();
  }

  function pickAiTeam(id: TeamId) {
    if (id === aiTeamId) return;
    if (id === userTeamId) {
      const prevAi = aiTeamId;
      setUserTeamId(prevAi);
      setIds(autoPickXI(getTeam(prevAi), format));
    }
    setAiTeamId(id);
    resetToss();
  }

  function handleFlip() {
    if (flipping) return;
    setFlipping(true);
    setTossWinner(null);
    setAiDecision(null);
    const landed: "HEADS" | "TAILS" = Math.random() < 0.5 ? "HEADS" : "TAILS";
    flipTimer.current = window.setTimeout(() => {
      flipTimer.current = null;
      setCoinResult(landed);
      setFlipping(false);
      const userWon = landed === call;
      if (userWon) {
        setTossWinner("user");
      } else {
        setTossWinner("ai");
        // AI prefers chasing at night or on balanced/green pitches
        const aiBatsFirst = !night && Math.random() < 0.45;
        setAiDecision(aiBatsFirst ? "bat" : "bowl");
        setFirst(!aiBatsFirst);
      }
    }, 1050);
  }

  function togglePlayer(idx: number) {
    setIds((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx],
    );
  }

  function moveOrder(pos: number, dir: -1 | 1) {
    setIds((prev) => {
      const next = prev.slice();
      const target = pos + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[pos], next[target]] = [next[target], next[pos]];
      return next;
    });
  }

  function handleStart() {
    if (!canStart) return;
    onStart({
      userTeamId,
      aiTeamId,
      format,
      night,
      surface,
      level,
      first,
      ids,
    });
  }

  const tossSummary = tossComplete
    ? tossWinner === "user"
      ? `${userTeam.shortName} won · ${first ? "Bat" : "Bowl"} 1st`
      : `${aiTeam.shortName} won · ${aiDecision === "bat" ? "Bat" : "Bowl"} 1st`
    : "Toss pending";

  const launchHint = !tossComplete
    ? "Complete the toss to start"
    : xiWarning
      ? xiWarning
      : "";

  const cssVars = {
    "--team-a": userTeam.colors.mid,
    "--team-a-light": userTeam.colors.light,
    "--team-b": aiTeam.colors.mid,
    "--team-b-light": aiTeam.colors.light,
  } as React.CSSProperties;

  return (
    <div className="landing" style={cssVars}>
      <div className="landing-bg" aria-hidden="true">
        {HERO_BACKGROUNDS.map((src, i) => (
          <img
            key={src}
            src={src}
            alt=""
            className={"landing-bg-img" + (bgIndex === i ? " is-visible" : "")}
          />
        ))}
        <div className="landing-bg-scrim" />
      </div>
      <header className="landing-header">
        <div className="landing-header-inner">
          <div className="landing-brand">
            <svg width="50" height="39" viewBox="0 0 50 39" aria-hidden="true">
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
          <div className="matchup-pill" aria-label="Match preview">
            <span
              className="matchup-dot"
              style={{ background: userTeam.colors.light }}
            />
            {userTeam.shortName}
            <span className="matchup-sep">VS</span>
            {aiTeam.shortName}
            <span
              className="matchup-dot"
              style={{ background: aiTeam.colors.light }}
            />
            <span className="matchup-sep">·</span>
            {format} OV
            <span className="matchup-sep">·</span>
            {night ? "NIGHT" : "DAY"}
          </div>
          <MenuMusic paused={adPlaying} />
        </div>
      </header>

      <main className="landing-main">
        {/* Live Matchup Banner */}
        <section className="hero-strip" aria-label="Selected matchup">
          <div className="hero-team">
            <TeamCrest team={userTeam} />
            <div className="hero-team-meta">
              <span className="hero-role">Your Team</span>
              <span className="hero-name">{userTeam.name}</span>
            </div>
          </div>
          <div className="hero-vs">VS</div>
          <div className="hero-team hero-team--right">
            <TeamCrest team={aiTeam} />
            <div className="hero-team-meta">
              <span className="hero-role">AI Engine Team</span>
              <span className="hero-name">{aiTeam.name}</span>
            </div>
          </div>
        </section>

        {/* Step Navigation */}
        <nav className="step-tabs" aria-label="Setup steps">
          {(
            [
              { id: "teams", label: "Teams", num: 1, done: true },
              { id: "match", label: "Match", num: 2, done: true },
              { id: "toss", label: "Toss", num: 3, done: tossComplete },
              { id: "xi", label: "Playing XI", num: 4, done: !xiWarning },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={
                "step-tab" +
                (step === tab.id ? " step-tab--active" : "") +
                (tab.done && step !== tab.id ? " step-tab--done" : "")
              }
              onClick={() => setStep(tab.id)}
            >
              <span className="step-num">
                {tab.done && step !== tab.id ? <Check size={13} /> : tab.num}
              </span>
              {tab.label}
            </button>
          ))}
        </nav>

        {/* Step 1: Teams Selection */}
        {step === "teams" && (
          <section className="setup-panel" aria-label="Select teams">
            <div className="panel-head">
              <div>
                <h1 className="panel-title">Choose Your Teams</h1>
                <p className="panel-sub">
                  Pick your squad and your AI Engine opponent from the 5
                  franchises.
                </p>
              </div>
              <button
                type="button"
                className="panel-next"
                onClick={() => setStep("match")}
              >
                Match Setup <ChevronRight />
              </button>
            </div>

            <div className="teams-grid">
              {TEAMS.map((team) => {
                const isUser = team.id === userTeamId;
                const isAi = team.id === aiTeamId;
                const r = ratingsMap[team.id];
                return (
                  <div
                    key={team.id}
                    className={
                      "team-card" + (isUser ? " is-user" : isAi ? " is-ai" : "")
                    }
                    style={
                      {
                        "--tc-mid": team.colors.mid,
                        "--tc-light": team.colors.light,
                      } as React.CSSProperties
                    }
                  >
                    <div className="team-card-top">
                      <TeamCrest team={team} size="sm" />
                      {isUser ? (
                        <span className="team-badge-tag team-badge-tag--user">
                          You
                        </span>
                      ) : isAi ? (
                        <span className="team-badge-tag team-badge-tag--ai">
                          AI
                        </span>
                      ) : (
                        <span className="team-badge-tag">OVR {r.overall}</span>
                      )}
                    </div>

                    <div>
                      <div className="team-card-name">{team.name}</div>
                      <div className="team-card-code">{team.shortName}</div>
                    </div>

                    <div className="team-stats">
                      {[
                        ["BAT", r.bat],
                        ["BWL", r.bowl],
                        ["PACE", r.pace],
                        ["SPIN", r.spin],
                      ].map(([label, val]) => (
                        <div className="stat-row" key={label}>
                          <span>{label}</span>
                          <div className="stat-track">
                            <div
                              className="stat-fill"
                              style={{
                                width: `${Math.min(100, Number(val))}%`,
                              }}
                            />
                          </div>
                          <span>{val}</span>
                        </div>
                      ))}
                    </div>

                    <div className="team-card-actions">
                      <button
                        type="button"
                        className={isUser ? "is-picked-user" : ""}
                        onClick={() => pickUserTeam(team.id)}
                      >
                        {isUser ? "Your Team" : "Play As"}
                      </button>
                      <button
                        type="button"
                        className={isAi ? "is-picked-ai" : ""}
                        onClick={() => pickAiTeam(team.id)}
                      >
                        {isAi ? "AI Rival" : "Set AI"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Step 2: Match Conditions */}
        {step === "match" && (
          <section className="setup-panel" aria-label="Match conditions">
            <div className="panel-head">
              <div>
                <h1 className="panel-title">Match Conditions</h1>
                <p className="panel-sub">
                  Set overs, day or night lighting, pitch surface, and AI
                  difficulty.
                </p>
              </div>
              <button
                type="button"
                className="panel-next"
                onClick={() => setStep("toss")}
              >
                Go to Toss <ChevronRight />
              </button>
            </div>

            <div className="conditions-grid">
              <div className="cond-box">
                <span className="cond-label">Number of Overs</span>
                <div className="option-row">
                  {([2, 5, 10] as const).map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={
                        "choice-btn" + (format === n ? " is-active" : "")
                      }
                      onClick={() => setFormat(n)}
                    >
                      <span>
                        {n} Overs
                        <span className="choice-btn-sub">
                          {n === 2
                            ? "Blitz"
                            : n === 5
                              ? "Quick T5"
                              : "Full T10"}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
                <p className="cond-hint">
                  {format === 2
                    ? "1 powerplay over · Max 1 over per bowler"
                    : format === 5
                      ? "2 powerplay overs · Max 1 over per bowler"
                      : "3 powerplay overs · Max 2 overs per bowler"}
                </p>
              </div>

              <div className="cond-box">
                <span className="cond-label">Match Time</span>
                <div className="option-row">
                  <button
                    type="button"
                    className={"choice-btn" + (!night ? " is-active" : "")}
                    onClick={() => setNight(false)}
                  >
                    <Sun />
                    <span>
                      Day Match
                      <span className="choice-btn-sub">Bright sunlight</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    className={"choice-btn" + (night ? " is-active" : "")}
                    onClick={() => setNight(true)}
                  >
                    <Moon />
                    <span>
                      Night Match
                      <span className="choice-btn-sub">Floodlights</span>
                    </span>
                  </button>
                </div>
                <p className="cond-hint">
                  {night
                    ? "Stadium floodlights under twilight skies."
                    : "Clear afternoon sunlight across the ground."}
                </p>
              </div>

              <div className="cond-box">
                <span className="cond-label">Pitch Surface</span>
                <div className="option-row option-row--wrap">
                  {surfaces.map((v, i) => (
                    <button
                      key={v.name}
                      type="button"
                      className={
                        "choice-btn" + (surface === i ? " is-active" : "")
                      }
                      onClick={() => setSurface(i)}
                    >
                      <span
                        className="surface-dot"
                        style={{ background: v.tint }}
                      />
                      {v.name}
                    </button>
                  ))}
                </div>
                <p className="cond-hint">{surfaces[surface].report}</p>
              </div>

              <div className="cond-box">
                <span className="cond-label">AI Engine Difficulty</span>
                <div className="option-row">
                  {levels.map((v, i) => (
                    <button
                      key={v}
                      type="button"
                      className={
                        "choice-btn" + (level === i ? " is-active" : "")
                      }
                      onClick={() => setLevel(i)}
                    >
                      {v}
                    </button>
                  ))}
                </div>
                <p className="cond-hint">
                  {level === 0
                    ? "Relaxed bowling lines and wider timing windows."
                    : level === 1
                      ? "Tighter shot timing. Vary pace and length to take wickets."
                      : "Precise timing required. Bowlers counter lofts and batters punish repetition."}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* Step 3: Toss */}
        {step === "toss" && (
          <section className="setup-panel" aria-label="Coin toss">
            <div className="panel-head">
              <div>
                <h1 className="panel-title">Match Toss</h1>
                <p className="panel-sub">
                  Call Heads or Tails to decide who bats first.
                </p>
              </div>
              <button
                type="button"
                className="panel-next"
                onClick={() => setStep("xi")}
              >
                Playing XI <ChevronRight />
              </button>
            </div>

            <div className="toss-stage">
              <div className="toss-side">
                <TeamCrest team={userTeam} size="lg" />
                <div className="hero-name" style={{ fontSize: 24 }}>
                  {userTeam.name}
                </div>
                <span className="hero-role">Your Call: {call}</span>
              </div>

              <div className="toss-center">
                <div className="coin-wrap">
                  <div
                    className={"coin" + (flipping ? " is-flipping" : "")}
                    style={
                      !flipping && coinResult === "TAILS"
                        ? { transform: "rotateY(180deg)" }
                        : undefined
                    }
                    aria-live="polite"
                  >
                    <div className="coin-face coin-face--heads">HEADS</div>
                    <div className="coin-face coin-face--tails">TAILS</div>
                  </div>
                </div>

                {!tossComplete && (
                  <>
                    <div className="option-row" style={{ width: "100%" }}>
                      {(["HEADS", "TAILS"] as const).map((side) => (
                        <button
                          key={side}
                          type="button"
                          disabled={flipping}
                          className={
                            "choice-btn" + (call === side ? " is-active" : "")
                          }
                          onClick={() => setCall(side)}
                        >
                          {side}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      className="launch-btn"
                      style={{ width: "100%" }}
                      disabled={flipping}
                      onClick={handleFlip}
                    >
                      {flipping ? "Flipping..." : "Flip Coin"}
                    </button>
                  </>
                )}

                {tossComplete && (
                  <div className="toss-result-card">
                    <div className="toss-winner-text">
                      {coinResult}!{" "}
                      {tossWinner === "user" ? (
                        <>
                          <b>{userTeam.name}</b> won the toss
                        </>
                      ) : (
                        <>
                          <b>{aiTeam.name}</b> won the toss
                        </>
                      )}
                    </div>

                    {tossWinner === "user" ? (
                      <>
                        <div className="option-row" style={{ width: "100%" }}>
                          <button
                            type="button"
                            className={
                              "choice-btn" + (first ? " is-active" : "")
                            }
                            onClick={() => setFirst(true)}
                          >
                            Bat First
                          </button>
                          <button
                            type="button"
                            className={
                              "choice-btn" + (!first ? " is-active" : "")
                            }
                            onClick={() => setFirst(false)}
                          >
                            Bowl First
                          </button>
                        </div>
                        <button
                          type="button"
                          className="panel-next"
                          onClick={resetToss}
                        >
                          Re-toss
                        </button>
                      </>
                    ) : (
                      <>
                        <p className="cond-hint" style={{ margin: 0 }}>
                          {aiTeam.name} elected to{" "}
                          <b>{aiDecision === "bat" ? "bat" : "bowl"} first</b>.{" "}
                          {userTeam.name} will{" "}
                          <b>{first ? "bat" : "bowl"} first</b>.
                        </p>
                        <button
                          type="button"
                          className="panel-next"
                          onClick={resetToss}
                        >
                          Re-toss
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="toss-side">
                <TeamCrest team={aiTeam} size="lg" />
                <div className="hero-name" style={{ fontSize: 24 }}>
                  {aiTeam.name}
                </div>
                <span className="hero-role">AI Engine</span>
              </div>
            </div>
          </section>
        )}

        {/* Step 4: Playing XI */}
        {step === "xi" && (
          <section
            className="setup-panel"
            aria-label="Playing eleven selection"
          >
            <div className="panel-head">
              <div>
                <h1 className="panel-title">{userTeam.name} — Playing XI</h1>
                <p className="panel-sub">
                  Select 11 players and arrange your batting order.
                </p>
              </div>
              <button
                type="button"
                className="panel-next"
                onClick={() => setIds(autoPickXI(userTeam, format))}
              >
                <Wand2 size={15} /> Auto-pick Best XI
              </button>
            </div>

            <div className="xi-toolbar">
              <div className="xi-chips">
                <span
                  className={
                    "xi-chip " +
                    (ids.length === 11 ? "xi-chip--ok" : "xi-chip--warn")
                  }
                >
                  {ids.length}/11 Players
                </span>
                <span
                  className={
                    "xi-chip " +
                    (wkCount >= 1 ? "xi-chip--ok" : "xi-chip--warn")
                  }
                >
                  WK: {wkCount}
                </span>
                <span
                  className={
                    "xi-chip " +
                    (bowlCount >= minBowlers ? "xi-chip--ok" : "xi-chip--warn")
                  }
                >
                  Bowlers: {bowlCount}/{minBowlers}
                </span>
              </div>
              {xiWarning && <span className="launch-warn">{xiWarning}</span>}
            </div>

            <div className="xi-split">
              <div className="xi-column">
                <span className="xi-col-title">
                  Squad Pool ({userTeam.players.length})
                </span>
                {userTeam.players.map((p, i) => {
                  const checked = ids.includes(i);
                  return (
                    <label
                      key={i}
                      className={"xi-row" + (checked ? " is-selected" : "")}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePlayer(i)}
                      />
                      <span className="xi-player-name">
                        {p.name}{" "}
                        <small style={{ color: "#7f94b0", fontWeight: 600 }}>
                          {p.left ? "(L)" : "(R)"}
                        </small>
                      </span>
                      <span
                        className={"xi-role xi-role--" + p.role.toLowerCase()}
                      >
                        {p.role}
                      </span>
                      <span className="xi-ratings">
                        {p.bat}/{p.bowl}
                      </span>
                    </label>
                  );
                })}
              </div>

              <div className="xi-column">
                <span className="xi-col-title">
                  Batting Order ({ids.length}/11)
                </span>
                {ids.map((id, pos) => {
                  const p = userTeam.players[id];
                  if (!p) return null;
                  return (
                    <div className="xi-order-row" key={id}>
                      <span className="xi-pos">{pos + 1}</span>
                      <span className="xi-player-name">{p.name}</span>
                      <span
                        className={"xi-role xi-role--" + p.role.toLowerCase()}
                      >
                        {p.role}
                      </span>
                      <div className="xi-move-btns">
                        <button
                          type="button"
                          title="Move up"
                          disabled={pos === 0}
                          onClick={() => moveOrder(pos, -1)}
                        >
                          <ArrowUp />
                        </button>
                        <button
                          type="button"
                          title="Move down"
                          disabled={pos === ids.length - 1}
                          onClick={() => moveOrder(pos, 1)}
                        >
                          <ArrowDown />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Sticky Bottom Launch Bar */}
      <div className="launch-bar">
        <div className="launch-bar-inner">
          <div className="launch-summary">
            <b>{userTeam.shortName}</b> vs <b>{aiTeam.shortName}</b>
            <span className="matchup-sep">·</span>
            <span>{format} Overs</span>
            <span className="matchup-sep">·</span>
            <span>{night ? "Night" : "Day"}</span>
            <span className="matchup-sep">·</span>
            <span>{surfaces[surface].name}</span>
            <span className="matchup-sep">·</span>
            <span>{tossSummary}</span>
            {launchHint && (
              <>
                <span className="matchup-sep">·</span>
                <span className="launch-warn">{launchHint}</span>
              </>
            )}
          </div>
          <button
            type="button"
            className="launch-btn"
            disabled={!canStart}
            onClick={handleStart}
          >
            <Play size={16} fill="currentColor" style={{ marginRight: 6 }} />
            Start Match
          </button>
        </div>
      </div>
    </div>
  );
}
