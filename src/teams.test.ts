import { expect, it } from "vitest";
import {
  TEAMS,
  autoPickXI,
  getTeam,
  getTeamRatings,
  validateXI,
} from "./teams";

it("defines 5 unique AI-company teams with brand colors", () => {
  expect(TEAMS).toHaveLength(5);
  expect(new Set(TEAMS.map((t) => t.id)).size).toBe(5);
  expect(new Set(TEAMS.map((t) => t.name)).size).toBe(5);
  expect(new Set(TEAMS.map((t) => t.shortName)).size).toBe(5);
  for (const team of TEAMS) {
    expect(team.colors.deep).toMatch(/^#[0-9a-f]{6}$/i);
    expect(team.colors.mid).toMatch(/^#[0-9a-f]{6}$/i);
    expect(team.colors.light).toMatch(/^#[0-9a-f]{6}$/i);
    expect(team.colors.edge).toMatch(/^#[0-9a-f]{6}$/i);
    expect(team.colors.helmet).toMatch(/^#[0-9a-f]{6}$/i);
    expect(team.players).toHaveLength(20);
  }
});

it("auto-picks a valid playing XI for every team and format", () => {
  for (const team of TEAMS) {
    for (const format of [2, 5, 10] as const) {
      const xi = autoPickXI(team, format);
      expect(xi).toHaveLength(11);
      expect(new Set(xi).size).toBe(11);
      expect(validateXI(team, xi, format)).toBe("");
    }
  }
});

it("rejects invalid playing XI selections", () => {
  const team = getTeam("gemini");
  expect(validateXI(team, [0, 1, 2], 2)).toContain("11 players");
  // Exclude both keepers (indices 2 and 14)
  const noWk = [0, 1, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  expect(validateXI(team, noWk, 5)).toContain("wicketkeeper");
  // Pick mostly pure batters for 5 overs
  const fewBowlers = [0, 1, 2, 3, 4, 11, 12, 13, 14, 5, 6];
  expect(validateXI(team, fewBowlers, 5)).toContain("bowlers");
});

it("computes bounded team ratings", () => {
  for (const team of TEAMS) {
    const r = getTeamRatings(team);
    for (const val of [r.bat, r.bowl, r.pace, r.spin, r.overall]) {
      expect(val).toBeGreaterThanOrEqual(40);
      expect(val).toBeLessThanOrEqual(100);
    }
  }
});
