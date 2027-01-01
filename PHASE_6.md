# Phase 6 · Fielding in motion

[Play the offline build](dist/index.html) · [Overhead catch](phase6-evidence/catch.png) · [Diving stop](phase6-evidence/dive.png) · [Overarm return](phase6-evidence/overarm.png)

## Try it

Play a ground shot into a gap. During the chase press **R** to run or queue another run. **S** cancels the queued run. The batters accelerate in separate lanes, turn at the crease and stretch their bats toward the line on a close return.

After an ordinary fielded shot, press **H** or click **Replay last highlight** to see the pickup and throw in slow motion. The replay switches to the receiving fielder for a relay. Wickets and boundaries keep their automatic highlights. Replaying a delivery leaves the score and stamina unchanged.

Try a loft near a fielder to see how the height and direction of the descending ball change the catching stance. On preset fields the keeper stands up for spin. A manually placed keeper stays in the chosen position.

## How it works

- [Interception](src/field.ts) samples the curved flight for catch opportunities. It checks ball height, distance to the rope, reaction, acceleration, sprint speed and the extra reach of a dive. Fielding ratings already include fatigue.
- [Field motion](src/fieldMotion.ts) plans the pursuit once per chase. Distance drives the foot cycle. The body blends a shuffle into a sprint and brakes into the pickup. Routes bend around nearby starting positions and the wickets. This steering is approximate and players on intersecting routes can still overlap.
- [The player rig](src/player.ts) solves shoulder, elbow, wrist and finger positions for the incoming ball. The ball follows the solved palms through the gather. Ground pickups, missed catches, forward and lateral dives, slides, jumping catches and recovery use distinct poses. Close returns use an underarm action. Longer throws and relay transfers use an overarm action.
- [The match clock](src/live.ts) controls pickup, release, relay and run-out times. The return follows a timed arc with the existing throwing accuracy model. [The replay](src/highlights.ts) samples the same movements from its own clock. The motion is procedural. It uses the existing player skeleton without new motion capture files.

## Verification

Run `npm.cmd test -- --maxWorkers=2` and `npm.cmd run build`. The [field motion tests](src/fieldMotion.test.ts) check the actual solved hands and bat, including mirrored approaches, a jumping catch, a diving stop, the two relay legs and a stumping. Use `node phase6-evidence/capture.mjs` with no option, `--catch` or `--throw` to capture each replay in offline Chrome.

The [real-time profile](phase6-evidence/latest.json) used Chrome 159 on Intel UHD graphics at 1280 × 720 with a 700-pixel-wide match canvas. It covered a live chase, diving stop, pickup, throw and direct hit. Across 171 frame intervals, the median was 16.7 ms, the 95th percentile was 17.0 ms and the maximum was 17.2 ms. Average presentation rate was 60.0 FPS. The first stadium render is prepared at scene setup. The camera reuses its drawing buffer during lens changes and staggers shadow updates on the transition into fielding.

Run `node phase6-evidence/profile.mjs` separately from the capture scripts to repeat the measurement. Small differences in real-time batting input can produce a different shot. The benchmark excludes loading, close-up replays and other devices.
