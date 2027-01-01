# Phase 2 · Batting

The 24 procedural stroke tracks work with the Phase 1 weighted players. Existing motion samples supply the base pose. No additional capture files, external services or player assets are required. The two new shots are opt-in choices under **Ground**. Automatic shot selection, aim, power, timing, umpiring, scoring and the tactical AI retain their existing logic.

## On the pitch

- Try **Back-foot punch** for a short, compact movement back and across the crease. **Paddle sweep** uses a low, kneeling stance and rolls the wrists to guide the ball to fine leg.
- The batter breathes and taps the bat between balls. The trigger starts during the run-up. Front and rear feet take different paths depending on the stroke. Withhold the timing press for a leave or a height-dependent duck. A delivery can still hit the stumps or pads.
- The follow-through varies with power, contact and direction. Inside and outside edges twist the hands in opposite directions. Top and bottom edges change the vertical response. Mistiming can disturb balance. Calling a run blends the bat into a one-handed carry as the striker moves into the running lane.

## Implementation

[Shot profiles](src/battingMotion.ts) set the swing plane, grip targets, torso lean and finish. [Movement tracks](src/battingSequence.ts) set foot-down time, lateral stride, pelvis lead, leading elbow, wrist lag and release, and the duration of the follow-through. Hermite timing controls the wrist release. A cubic Bézier path carries the hands through the predicted face location. The animation follows the existing delivery and contact clocks. [Rig constraints](src/rig.ts) distribute rotation across the forearm and wrist, keep the handle rigid and position the rear knee for four sweep variants.

The [player](src/player.ts) and [renderer](src/ground.ts) hide fine detail at broadcast distance, stagger shadow cascades, reuse the stadium view during deliveries, prepare shaders early and defer resolution changes around impact. The idle stance is sampled at a lower cadence. Closer cameras restore detailed gloves, helmet and shoe geometry.

Phase 3 will address physical bat collision. Grip, reach and clearance corrections can move the visible blade relative to the predicted contact point. Batting is mirrored through the player transform. Head orientation follows the delivery, without independently animated eyeballs. Wrist follow-through and loss of balance are authored responses, not rigid-body physics.

## Checks

The [rig tests](src/rig.test.ts) sample 2,448 poses across both stances, covering all 24 shots. Maximum hand-to-socket error and drift after foot planting were below 1 mm in those fixtures. The four sweep variants also passed checks for rear knee height and front-foot grounding. [Batting tests](src/battingMotion.test.ts) exercise timing order, edges, evasion, tap, profile differences and contact targets.

Reviewing the lofted drive exposed a near-side forearm crossing the helmet. In the original fixture the closest distance between the forearm centreline and the head centre was 31 mm. The elbow plane now turns away from the head before the two-bone solve. A regression checks at least 175 mm clearance in 65 poses for each of four drives. This is a proxy distance, not a test of every mesh intersection.

The production build and all 141 unit tests passed. A separate offline Chrome session selected both new shots, paused each after the timing press, advanced the clock by 15 seconds and verified that resuming counted each ball once.

[Phase 1 clip](phase1-evidence/delivery.mp4) · [Phase 2 clip](phase2-evidence/delivery.mp4) · [Replay frame](phase2-evidence/impact.png) · [Follow-through](phase2-evidence/finish.png)

The videos use stepped clocks. They show the movements and are unsuitable for measuring performance.

## Live timing

Headless Chrome 159 on Intel UHD Graphics, 1280 × 720 viewport, two deliveries per run. The measurements below are intervals between nonempty WebGL submissions with the timing meter displayed. Neither the whole match nor physical screen presentation is measured. The two Phase 2 tests use different input methods and startup delays.

| Run | Median | 95th percentile | Worst | Over 20 ms | Median draw calls |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Phase 1 repeat](phase1-evidence/repeat.json) | 33.3 ms | 50.1 ms | 516.3 ms | 61 / 102 | 1,164 |
| [Phase 2 scripted presses, before elbow correction](phase2-evidence/final-profile.json) | 16.7 ms | 17.0 ms | 366.5 ms | 4 / 206 | 318 |
| [Phase 2 final keyboard test](phase2-evidence/warmed.json) | 16.7 ms | 49.9 ms | 482.2 ms | 23 / 169 | 289 |

**60 FPS is not locked.** In the last test, 21 of the 23 slow intervals occurred on the first delivery. The adaptive drawing buffer dropped from 700 to 525 pixels wide. The first-delivery delay persists even after shader preparation. Profile GPU and main-thread timing together before attributing that delay to any specific subsystem. Real phones and other browsers remain unmeasured.
