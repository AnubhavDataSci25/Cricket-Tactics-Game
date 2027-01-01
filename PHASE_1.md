# Phase 1 · Player rig and pause

This work applies to the live match, match highlights and the victory lineup. The separate third umpire scene uses its original stand-ins. No changes were made to ball outcomes, match rules, AI or saves.

## Character

- [Rig](src/rig.ts) creates 41 bones per athlete, including separate finger, wrist, clavicle, knee and toe controls. Each character has an independent skeleton. The group carries translation, heading and left-handed reflection. The solve uses actor-local metres, +Y up and −Z forward. Bone matrices are never shared between players.
- [Skin](src/athleteSkin.ts) builds one original procedural body from cross-sections and the existing jersey. Adjacent rings share normalized bone weights. Intermediate knee and elbow bones take half the bend. Trim stays on its own segment. Equipment, printed kit, scans and existing motion samples remain local. No new third-party assets or packages were added.
- [Pose adapter](src/player.ts) retargets the existing motion tracks and shot profiles. Transition blending and velocity carry occur before constraints. The legs determine reachable pelvis height. A bounded spine pass and clavicle correction help the arms reach one rigid bat. Hand goals sit 116 mm apart along the handle with a separate carrying grip. The final reach solve can adjust the handle on extreme poses. This is visual only. Phase 3 still owns physical blade contact.
- Stationary shoes are pinned to the flat playing surface. Batting uses support and stride phases, with alternating anchors during a charge. Running uses travelled metres for the ground-contact interval. A dive, sharp turn or change of ends can still interrupt a stride. The system does not fit uneven terrain.
- [Ground](src/ground.ts) retains the existing far-field instances and a rigid path on hardware without vertex textures. Player geometry is shared. Skeleton resources are released on ground teardown. Live transitions use the delivery clock. Highlight samples bypass history so seeking is reproducible.

## Pause

The match loop freezes immediately when Pause is pressed. The input meter, ball, run decisions, chase, replay and renderer resume after excluding the paused duration. Leaving a suspended ball invalidates its callback. Free-hit ads are available between balls to prevent a reward changing an already simulated ball.

## Reproduction

Run `npm test`, `npm run build`, then `node_modules\.bin\playwright.cmd test tests/pause.spec.ts tests/ground.spec.ts tests/highlights.spec.ts --workers=1`. The browser tests open the built single-file game in Chrome. The [rig tests](src/rig.test.ts) check actual bone transforms, both batting sides, all 22 shot profiles, deformation, fixed lengths, charge and sprint contacts, interrupted transitions, seek reconstruction, roles and fallback.

[Pre-change footage](audit-evidence/delivery.mp4) · [Phase 1 footage](phase1-evidence/delivery.mp4)

Both clips use a stepped browser clock and are visual references only. The new shot uses Loft, fixed random output 0.3 and a press at 1,540 ms. The capture skips the pause itself. Real hardware timing must be measured separately.

## Observations

- [Portrait](phase1-evidence/portrait.png), [paused delivery](phase1-evidence/paused.png), [replay downswing](phase1-evidence/impact.png) and [follow-through](phase1-evidence/finish.png) are from the offline build. The clip was recorded before the final head-axis reset for exact replay seeks.
- In 2,244 sampled poses spanning 22 shots and both batting sides, maximum wrist-to-handle error was under 1 mm. Once the stride was complete, the maximum ankle drift and vertical error in those fixtures were also under 1 mm. These are measurements of joint centres, not guaranteed clearance between the surfaces of gloves, kit and pads. Other targets, timing offsets and power levels can change the reach solution.
- The regression pauses for over 26 seconds each during timing, the committed shot and the chase. The saved score stays unchanged until resume. A six scores once, including when the replay itself is paused. Returning to the menu mid-ball leaves the next match at 0/0.

## Timing and remaining limits

Two headless Chrome 159 runs on Intel UHD Graphics measured intervals between nonempty WebGL submissions during two deliveries each, using a 1280 × 720 viewport and the default broadcast camera. Both runs reached an adaptive buffer width of 434 pixels. These are browser frame intervals with instrumentation overhead. They do not isolate GPU or animation costs.

| Sample | Intervals | Median | 95th percentile | Worst | Median draw calls |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Audit baseline](audit-evidence/profile.json) | 183 | 16.7 ms | 33.4 ms | 150 ms | 1,317 |
| [Phase 1](phase1-evidence/profile.json) | 115 | 16.9 ms | 50.0 ms | 533 ms | 1,164 |
| [Phase 1 repeat without video recording](phase1-evidence/repeat.json) | 102 | 33.3 ms | 50.1 ms | 516.3 ms | 1,164 |

**The 60 FPS target is unmet.** Submission counts decreased but frame pacing worsened in these runs. The first large stall needs tracing with a matched fresh baseline on the same machine. The historical audit and current samples differ in load, timing and instrumentation, so this comparison cannot assign the cause. Neither run reported browser errors. Mobile performance and visual clearance on every shot remain unverified.
