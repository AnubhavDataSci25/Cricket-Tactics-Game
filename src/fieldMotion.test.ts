import { expect, it, vi } from "vitest";
import * as T from "three";
import { athlete } from "./player";
import { squad } from "./engine";
import { reaction, pursuit, arrivalTime, type Point } from "./field";
import { chase, type Shot } from "./live";
import {
  fieldPose,
  planField,
  keeperPose,
  runnerPose,
  returnBall,
} from "./fieldMotion";

vi.mock("./world", async (load) => ({
  ...(await load<typeof import("./world")>()),
  paint: () => new T.Texture(),
}));
function actor(id = 3) {
  const material = new T.MeshStandardMaterial();
  return athlete(new T.Scene(), id, id < 2, [material, material], {
    geometry: new T.BufferGeometry(),
    face: () => ({ material, set: () => {} }),
  });
}
const team = squad(1);
function play(
  height = 0,
  dive = false,
  from: Point = [6, 19],
  drop = false,
  travel = 30,
) {
  const shot: Shot = {
    ball: height ? { out: "Caught", runs: 0 } : { runs: 0 },
    inPlay: true,
    loft: !!height,
    dive,
    speed: 15,
    dx: 0,
    dy: 1,
    catchTime: 2,
    catchHeight: height,
    read: {
      striker: 0,
      line: 0,
      variation: 0,
      mode: 0,
      wicket: !!height,
      stop: 0,
      runs: 0,
      angle: 0,
      travel,
    },
    reason: undefined,
  };
  return chase(shot, [from, [30, 15], [0, -22]], team, () =>
    drop ? 0.999 : 0.5,
  );
}
it("accelerates after reaction, steers around a teammate and reconstructs earlier poses", () => {
  const p = team[0],
    start = reaction(p);
  expect(pursuit(p, start)).toBe(0);
  expect(pursuit(p, start + 0.1)).toBeLessThan(pursuit(p, start + 0.2) / 2);
  expect(pursuit(p, arrivalTime(p, 7))).toBeCloseTo(7);
  const ch = play();
  ch.points[1] = [3, 19.6];
  const route = planField(ch, 1)[0];
  expect(Math.abs(route.bow)).toBeGreaterThan(0.8);
  expect(fieldPose(ch, 0, start, 1).root.distanceTo(route.from)).toBeLessThan(
    0.001,
  );
  const mid = fieldPose(ch, 0, 1, 1);
  fieldPose(ch, 0, ch.release, 1);
  expect(fieldPose(ch, 0, 1, 1)).toEqual(mid);
});
it("puts both solved hands on low, running, jumping and diving catches for either batting hand", () => {
  const player = actor();
  for (const height of [0.23, 0.63, 1.12, 1.74, 2.41])
    for (const dive of [false, true])
      for (const sign of [1, -1]) {
        if (dive && height > 1.23) continue;
        const ch = play(height, dive);
        const a = fieldPose(ch, 0, ch.pickup, sign);
        player.fieldAction(a);
        const actual = player.inHands(new T.Vector3(), a.hold);
        const target = planField(ch, sign)[0].target;
        expect(actual.distanceTo(target), a.move + " " + height).toBeLessThan(
          0.04,
        );
        expect(a.curl[1]).toBeGreaterThan(0.9);
        if (height > 2) expect(a.root.y).toBeGreaterThan(0.3);
      }
});
it("plants to pick up, recovers from a dive and releases from the solved throwing hand", () => {
  const player = actor();
  for (const dive of [false, true])
    for (const travel of [30, 44])
      for (const sign of [-1, 1]) {
        const ch = play(0, dive, [6, travel - 11], false, travel);
        const a = fieldPose(ch, 0, ch.pickup, sign);
        player.fieldAction(a);
        const actual = player.inHands(new T.Vector3(), a.hold);
        expect(
          actual.distanceTo(planField(ch, sign)[0].target),
          a.move,
        ).toBeLessThan(0.045);
        if (dive) {
          expect(a.dive).toBe(1);
          expect(
            player.rig.limbs[0].hand.getWorldPosition(new T.Vector3()).y,
          ).toBeGreaterThan(0);
        }
        const release = fieldPose(ch, 0, ch.release, sign);
        expect(release.move).toBe(travel === 30 ? "Underarm" : "Overarm");
        expect(release.dive).toBe(0);
        player.fieldAction(release);
        const held = player.inHands(new T.Vector3(), 1);
        expect(returnBall(ch, ch.release, sign).distanceTo(held)).toBeLessThan(
          0.03,
        );
        expect(returnBall(ch, ch.arrival, sign).x).toBeCloseTo(0);
      }
});
it("resets for a loose ball and closes the keeper's gloves before breaking the wicket", () => {
  const ch = play(0.7, false, [2, 20], true);
  expect(ch.drop).toBe(true);
  expect(fieldPose(ch, 0, ch.pickup + 0.58, 1).hold).toBe(1);
  const keeper = actor(11);
  const target = new T.Vector3(0.23, 0.68, 11.05);
  for (const t of [0, 0.21]) {
    const a = keeperPose(0, 11.48, 1, target, t, 0.21, true);
    keeper.fieldAction(a);
    const held = keeper.inHands(new T.Vector3());
    expect(
      held.distanceTo(t ? new T.Vector3(0, 0.715, 10.22) : target),
    ).toBeLessThan(0.04);
  }
  expect(
    keeperPose(0, 11.48, 1, target, 0.5, 0.21, true).hands[0].y,
  ).toBeGreaterThan(1.7);
});
it("reaches the popping crease with a grounded bat and pivots without swapping lanes", () => {
  const p = actor(0);
  const run = (k: number, n: number) =>
    runnerPose(3 * (n + k), k, 1, n, 1, 3, 3, 8, 1);
  const before = run(1, 0),
    after = run(0, 1);
  expect(before.root.distanceTo(after.root)).toBeLessThan(0.001);
  p.fieldAction(before);
  const toe = p.bat.localToWorld(new T.Vector3(0, -0.755, 0));
  expect(toe.y).toBeLessThan(0.1);
  expect(toe.z).toBeLessThan(-8.97);
  expect(run(0.1, 1).root.x).toBeCloseTo(before.root.x);
});

it("transfers the first throw into the relay hands and sends the second from the same player", () => {
  const ch = play(0, false, [3, 48], false, 60);
  const relay = {
    i: 1,
    point: [0, 28] as Point,
    receive: ch.release + 0.86,
    release: ch.release + 1.23,
    miss: 0.32,
  };
  ch.relay = relay;
  ch.arrival = relay.release + 0.7;
  const player = actor();
  for (const sign of [1, -1]) {
    const a = fieldPose(ch, relay.i, relay.receive, sign);
    player.fieldAction(a);
    const held = player.inHands(new T.Vector3(), a.hold);
    expect(held.distanceTo(returnBall(ch, relay.receive, sign))).toBeLessThan(
      0.04,
    );
    const thrower = fieldPose(ch, relay.i, relay.release, sign);
    expect(thrower.move).toBe("Relay");
    player.fieldAction(thrower);
    expect(
      returnBall(ch, relay.release, sign).distanceTo(
        player.inHands(new T.Vector3(), 1),
      ),
    ).toBeLessThan(0.03);
  }
});
it("extends the bat along the turf on an emergency dive", () => {
  const p = actor(0);
  const a = runnerPose(3, 1, 1, 0, 1, 3, -Infinity, 3.05, 1);
  expect(a.dive).toBe(1);
  p.fieldAction(a);
  const toe = p.bat.localToWorld(new T.Vector3(0, -0.755, 0));
  expect(toe.y).toBeGreaterThan(0);
  expect(toe.y).toBeLessThan(0.1);
  expect(toe.z).toBeLessThan(-8.97);
});
