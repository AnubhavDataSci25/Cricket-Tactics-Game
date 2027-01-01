import type { Format, Player } from "./engine";

export type TeamId = "gemini" | "claude" | "meta" | "openai" | "nvidia";

export type TeamIcon = "sparkles" | "flame" | "orbit" | "hexagon" | "cpu";

export interface TeamPalette {
  deep: string;
  mid: string;
  light: string;
  edge: string;
  ink: string;
  helmet: string;
}

export interface TeamConfig {
  id: TeamId;
  name: string;
  shortName: string;
  wordmark: string;
  icon: TeamIcon;
  colors: TeamPalette;
  rosterSeed: number;
  players: Player[];
}

export interface TeamRatings {
  bat: number;
  bowl: number;
  pace: number;
  spin: number;
  overall: number;
}

const ROLES = [
  "BAT",
  "BAT",
  "WK",
  "BAT",
  "BAT",
  "AR",
  "AR",
  "Pace",
  "Spin",
  "Pace",
  "Spin",
  "BAT",
  "BAT",
  "BAT",
  "WK",
  "AR",
  "AR",
  "Spin",
  "Pace",
  "Pace",
];

function buildSquad(namesCsv: string, seed: number): Player[] {
  return namesCsv.split(",").map((name, i) => {
    const role = ROLES[i];
    const skill = (n: number) => 65 + ((i * 13 + n * 7 + seed * 3) % 30);
    return {
      name,
      role,
      bat:
        i === 0 ? 85 : skill(2) - (role.length > 2 && role !== "BAT" ? 26 : 0),
      bowl: ["BAT", "WK"].includes(role) ? 0 : skill(1),
      power: skill(3),
      left: i % 3 === 1,
      bowlingArm: [9, 10, 16, 19].includes(i) ? -1 : 1,
      vSpin: i === 0 ? 61 : skill(4),
      vPace: i === 0 ? 92 : skill(5),
      death: skill(6),
      speed: skill(7),
      reaction: skill(8),
      catching: role === "WK" ? 96 : skill(9),
      throwing: skill(10),
      arm: skill(11),
      running: skill(12),
      stamina: skill(13),
      footwork: skill(17),
      swing: skill(15),
      turn: skill(16),
      agility: skill(14),
      energy: 100,
      spin: role === "Spin" || i === 6,
    };
  });
}

export const TEAMS: TeamConfig[] = [
  {
    id: "gemini",
    name: "Gemini Kings",
    shortName: "GMK",
    wordmark: "GEMINI",
    icon: "sparkles",
    colors: {
      deep: "#0b1a4a",
      mid: "#2563eb",
      light: "#60a5fa",
      edge: "#a78bfa",
      ink: "#ffffff",
      helmet: "#1d4ed8",
    },
    rosterSeed: 0,
    players: buildSquad(
      "Arjun Rathore,Kabir Sharma,Dev Mehta,Rohan Kapoor,Vihaan Rao,Aman Das,Neel Shah,Aditya Jain,Veer Singh,Anil Dev,Ravi Nair,Yash Gupta,Pranav Gill,Raj Soni,Nikhil Roy,Aryan Joshi,Karan Verma,Jay Patel,Harsh Kumar,Sahil Khan",
      0,
    ),
  },
  {
    id: "claude",
    name: "Claude Fighters",
    shortName: "CLF",
    wordmark: "CLAUDE",
    icon: "flame",
    colors: {
      deep: "#431407",
      mid: "#c25934",
      light: "#e88c5d",
      edge: "#f5d0b5",
      ink: "#ffffff",
      helmet: "#9a3412",
    },
    rosterSeed: 1,
    players: buildSquad(
      "Theo Blake,Max Wells,Oliver Reed,Joel Ward,Liam Marsh,Sam Clarke,Noah Fox,Ethan Cole,Alex Dunn,Harry Finch,Ben Nash,Jack May,Ian Lane,Ari Cole,Zac Hill,Dan Boyd,Leo Park,Tim Kent,Alan Wood,Roy Brooks",
      1,
    ),
  },
  {
    id: "meta",
    name: "Meta Strikers",
    shortName: "MTS",
    wordmark: "META",
    icon: "orbit",
    colors: {
      deep: "#042159",
      mid: "#0866ff",
      light: "#38bdf8",
      edge: "#bae6fd",
      ink: "#ffffff",
      helmet: "#0251cc",
    },
    rosterSeed: 2,
    players: buildSquad(
      "Lucas Vance,Mateo Silva,Owen Hart,Miles Dean,Caleb Shaw,Ryan Brooks,Dylan Cross,Jude Mercer,Cole Hayes,Gavin Price,Eli Torres,Nolan Reid,Finn Gray,Toby Scott,Seth Grant,Jace Perry,Knox Webb,Drew Long,Reid Bell,Evan Ross",
      2,
    ),
  },
  {
    id: "openai",
    name: "OpenAI Royals",
    shortName: "OAR",
    wordmark: "OPENAI",
    icon: "hexagon",
    colors: {
      deep: "#0b1416",
      mid: "#10a37f",
      light: "#34d399",
      edge: "#d1fae5",
      ink: "#ffffff",
      helmet: "#0f766e",
    },
    rosterSeed: 3,
    players: buildSquad(
      "Aarav Sen,Rishi Bose,Samar Pal,Kunal Dey,Tushar Nag,Ishaan Ray,Vivaan Kar,Nikhil Das,Dhruv Roy,Tarun Sen,Varun Mitra,Omkar Guha,Manav Saha,Raghav Paul,Vikram Sur,Devraj Roy,Nitin Basu,Arnav Datta,Keshav Sen,Rohan Dhar",
      3,
    ),
  },
  {
    id: "nvidia",
    name: "Nvidia Titans",
    shortName: "NVT",
    wordmark: "NVIDIA",
    icon: "cpu",
    colors: {
      deep: "#0d120a",
      mid: "#76b900",
      light: "#a3e635",
      edge: "#d9f99d",
      ink: "#0b0f0a",
      helmet: "#4d7c0f",
    },
    rosterSeed: 4,
    players: buildSquad(
      "Kiran Rao,Marcus Hale,Victor Chen,Rory Kane,Roman Tate,Zane Moss,Blake Frost,Asher Knox,Pierce Cole,Grant Ford,Damon West,Lance Page,Beau Walsh,Chase Hunt,Brock Owen,Troy Reed,Nash Cruz,Wade Burke,Jett Lane,Colt Diaz",
      4,
    ),
  },
];

export const TEAM_MAP: Record<TeamId, TeamConfig> = Object.fromEntries(
  TEAMS.map((t) => [t.id, t]),
) as Record<TeamId, TeamConfig>;

export function getTeam(id: TeamId | string | undefined): TeamConfig {
  if (id && id in TEAM_MAP) return TEAM_MAP[id as TeamId];
  return TEAMS[0];
}

export function getTeamRatings(team: TeamConfig): TeamRatings {
  const xi = team.players.slice(0, 11);
  const batters = xi.filter(
    (p) => p.role === "BAT" || p.role === "WK" || p.role === "AR",
  );
  const bowlers = xi.filter((p) => p.bowl > 0);
  const pacers = bowlers.filter((p) => !p.spin);
  const spinners = bowlers.filter((p) => p.spin);
  const avg = (arr: number[]) =>
    arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0;

  const bat = avg(
    batters.map((p) => Math.round(p.bat * 0.65 + p.power * 0.35)),
  );
  const bowl = avg(bowlers.map((p) => p.bowl));
  const pace = avg(pacers.map((p) => Math.round(p.bowl * 0.6 + p.swing * 0.4)));
  const spin = avg(
    spinners.map((p) => Math.round(p.bowl * 0.6 + p.turn * 0.4)),
  );
  const overall = Math.round((bat + bowl) / 2);
  return { bat, bowl, pace, spin, overall };
}

export function validateXI(
  team: TeamConfig,
  ids: number[],
  format: Format,
): string {
  if (ids.length !== 11) return `Select exactly 11 players (${ids.length}/11)`;
  const selected = ids.map((i) => team.players[i]).filter(Boolean);
  if (selected.length !== 11) return "Invalid player selection";
  if (!selected.some((p) => p.role === "WK"))
    return "Select at least 1 wicketkeeper (WK)";
  const minBowlers = format === 2 ? 2 : 5;
  const bowlCount = selected.filter((p) => p.bowl > 0).length;
  if (bowlCount < minBowlers) {
    return `Select at least ${minBowlers} bowlers or all-rounders (${bowlCount}/${minBowlers})`;
  }
  return "";
}

export function autoPickXI(team: TeamConfig, format: Format): number[] {
  const indexed = team.players.map((p, i) => ({ p, i }));
  const wk = indexed
    .filter(({ p }) => p.role === "WK")
    .sort((a, b) => b.p.bat - a.p.bat)[0];
  const minBowlers = format === 2 ? 2 : 5;
  const picked = new Set<number>([wk.i]);

  const bowlers = indexed
    .filter(({ p, i }) => !picked.has(i) && p.bowl > 0)
    .sort((a, b) => b.p.bowl + b.p.bat * 0.25 - (a.p.bowl + a.p.bat * 0.25));
  for (const b of bowlers.slice(0, minBowlers)) picked.add(b.i);

  const rest = indexed
    .filter(({ i }) => !picked.has(i))
    .sort(
      (a, b) =>
        b.p.bat +
        b.p.power * 0.4 +
        b.p.bowl * 0.35 -
        (a.p.bat + a.p.power * 0.4 + a.p.bowl * 0.35),
    );
  for (const r of rest) {
    if (picked.size >= 11) break;
    picked.add(r.i);
  }

  // Put strongest batters at the top, WK near middle, specialist bowlers lower
  return Array.from(picked).sort((ia, ib) => {
    const a = team.players[ia],
      b = team.players[ib];
    const scoreA =
      a.bat * 1.1 +
      a.power * 0.25 -
      (a.role === "Pace" || a.role === "Spin" ? 30 : 0);
    const scoreB =
      b.bat * 1.1 +
      b.power * 0.25 -
      (b.role === "Pace" || b.role === "Spin" ? 30 : 0);
    return scoreB - scoreA;
  });
}
