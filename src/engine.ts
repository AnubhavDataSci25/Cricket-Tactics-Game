export type Format = 2 | 5 | 10;
export function squad(side: number) {
  const names = side
    ? "Theo Blake,Max Wells,Oliver Reed,Joel Ward,Liam Marsh,Sam Clarke,Noah Fox,Ethan Cole,Alex Dunn,Harry Finch,Ben Nash,Jack May,Ian Lane,Ari Cole,Zac Hill,Dan Boyd,Leo Park,Tim Kent,Alan Wood,Roy Brooks"
    : "Arjun Rathore,Kabir Sharma,Dev Mehta,Rohan Kapoor,Vihaan Rao,Aman Das,Neel Shah,Aditya Jain,Veer Singh,Anil Dev,Ravi Nair,Yash Gupta,Pranav Gill,Raj Soni,Nikhil Roy,Aryan Joshi,Karan Verma,Jay Patel,Harsh Kumar,Sahil Khan";
  return names.split(",").map((name, i) => {
    const role = [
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
    ][i];
    const skill = (n: number) => 65 + ((i * 13 + n * 7 + side * 3) % 30);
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
export type Player = ReturnType<typeof squad>[number];
export const powerplay = (format: Format) =>
  format === 2 ? 1 : format === 5 ? 2 : 3;
export const overs = (b: number) => Math.floor(b / 6) + "." + (b % 6);
export function innings() {
  return {
    runs: 0,
    w: 0,
    balls: 0,
    striker: 0,
    other: 1,
    reset: false,
    free: false,
    previous: -1,
    bowler: 7,
    bat: Array.from({ length: 11 }, () => ({ runs: 0, balls: 0, out: "" })),
    bowl: Array.from({ length: 11 }, () => ({ runs: 0, balls: 0, w: 0 })),
    over: [] as string[],
  };
}
export type Inn = ReturnType<typeof innings>;
export function eligible(s: Inn, team: Player[], format: Format) {
  return team
    .map((p, i) =>
      p.bowl && i !== s.previous && s.bowl[i].balls < (format === 10 ? 12 : 6)
        ? i
        : -1,
    )
    .filter((i) => i >= 0);
}
export type Ball = {
  runs: number;
  extra?: "Wd" | "Nb" | "B" | "Lb";
  out?: string;
  dismissed?: number;
  crossed?: boolean;
};
export function score(
  old: Inn,
  { runs, extra, out, dismissed, crossed }: Ball,
) {
  const s = structuredClone(old),
    a = s.bat[s.striker],
    b = s.bowl[s.bowler];
  const illegal = extra === "Wd" || extra === "Nb";
  if (
    (s.free || illegal) &&
    out !== "Run out" &&
    !(out === "Stumped" && extra === "Wd" && !s.free)
  )
    out = undefined;
  if (!extra || extra === "Nb") a.runs += runs;
  if (extra !== "Wd") a.balls++;
  s.runs += runs + Number(illegal);
  if (extra !== "B" && extra !== "Lb") b.runs += runs + Number(illegal);
  if (!illegal) {
    s.balls++;
    b.balls++;
    s.free = false;
  }
  if (extra === "Nb") s.free = true;
  if (out) {
    const victim = out === "Run out" ? (dismissed ?? s.striker) : s.striker;
    s.bat[victim].out = out;
    if (out !== "Run out") b.w++;
    s.w++;
    if (s.w < 10) {
      if (s.other === victim) s.other = s.w + 1;
      else s.striker = s.w + 1;
    }
  }
  if (old.reset) s.over = [];
  s.reset = false;
  s.over.push(
    out
      ? runs
        ? runs + "W"
        : "W"
      : extra
        ? (runs || "") + extra
        : String(runs),
  );
  if ((runs + Number(!!crossed)) % 2)
    [s.other, s.striker] = [s.striker, s.other];
  if (!illegal && s.balls % 6 === 0) {
    [s.other, s.striker] = [s.striker, s.other];
    s.previous = s.bowler;
    s.reset = true;
  }
  return s;
}
export function finished(s: Inn, f: Format, target?: number) {
  return s.w === 10 || s.balls >= 6 * f || (!!target && s.runs >= target);
}
