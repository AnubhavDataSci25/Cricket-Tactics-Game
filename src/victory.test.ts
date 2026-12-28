import { expect, it } from "vitest";
import { matchWinner } from "./victory";

it("identifies the winning XI and reports the right margin for either toss result", () => {
  for (const userChasing of [false, true]) {
    expect(matchWinner(36, 37, 9, userChasing)).toEqual({
      user: userChasing,
      margin: "1 wicket",
    });
    expect(matchWinner(36, 42, 4, userChasing)).toEqual({
      user: userChasing,
      margin: "6 wickets",
    });
    expect(matchWinner(36, 35, 6, userChasing)).toEqual({
      user: !userChasing,
      margin: "1 run",
    });
    expect(matchWinner(36, 22, 10, userChasing)).toEqual({
      user: !userChasing,
      margin: "14 runs",
    });
    expect(matchWinner(36, 36, 4, userChasing)).toBeUndefined();
  }
});
