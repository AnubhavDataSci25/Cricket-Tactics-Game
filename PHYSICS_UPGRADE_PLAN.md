# Physics upgrade plan

[Audit](REALISM_AUDIT.md) · [Rig interface](ANIMATION_ARCHITECTURE.md) · [Approval gates](REALISM_IMPLEMENTATION_ROADMAP.md)

**Design only · Baseline `9ee0d9b`.** Keep the custom TypeScript solver, outcome types and scoring authority. Introduce a second calculation in observation mode before it can decide a delivery. Retain the old path for comparison and rollback.

## Where the current model diverges

| Boundary | Evidence from the current build | Consequence |
| --- | --- | --- |
| Release | [ground.ts](src/ground.ts) uses the right palm before progress zero, then samples [physics.ts](src/physics.ts) at an independently chosen release X and height. `deliver` selects 2.03 m for spin and 2.19 m for pace. | The ball follows the hand in the run-up, as intended. A continuous hand-to-flight handoff is unproven. A fixed release point can jump. |
| Wicket | [crease.ts](src/crease.ts) maps simulation distance `s` to `−7.8 + s × 17.25 / 17.8`. The neutral plane maps to 9.45 m. The wicket test at `atDepth(d, −1.12)` maps to **10.535 m**, while `STUMP_Z` is **10.22 m**. | The renderer explicitly interpolates a bowled ball to the stump mesh. The 31.5 cm plane discrepancy is real, but it is not evidence that a particular LBW was wrongly decided. |
| Contact | [contact.ts](src/contact.ts) samples one depth and estimates a finite face, rim and time tolerance. [battingMotion.ts](src/battingMotion.ts) then places the blade using the resulting `faceX` and `faceH`. | Contact drives pose. There is no continuous test of the moving blade. The bat mesh is 125 mm wide while the face test spans 108 mm. Toe and splice are classifications, with no separate back or shoulder geometry. |
| Impact to chase | [main.tsx](src/main.tsx) begins impact at 115 ms on its follow clock and switches at 370 ms. It backdates the chase by 200 ms and advances its time at 1.25×. [live.ts](src/live.ts) starts the ray at `[0, −10]`. | Actual contact X, height and depth are absent from the chase origin. Even the neutral Z origin changes from 9.45 to 10 m. A camera cut can disguise the discontinuity. |
| Catch | `ballAt` multiplies in-flight height by 2.2 and `ground.field` divides by 2.2. Once caught, `ballAt` returns physical catch height and the renderer scales that by 0.19. | For a 1.50 m catch, rendered centre height can change from approximately 1.62 m to 0.405 m including the 0.12 m offset. Hand reach and ball ownership need a single metric reference. |
| Boundary | [simulation.ts](src/simulation.ts) uses projectile carry and rolling distance. Carry beyond the boundary bypasses `intercept`. | Timing does not award a boundary directly. A potential inside-rope catch on a projected six is never considered. Resolve event order explicitly in a later rules-reviewed change. |

**Audit probe.** Using the existing `squad(1)[7]` seam delivery on Balanced, line 0, age 0, full accuracy, right hand, zero noise and custom length 4 m, the wicket conversion above reproduced numerically. For `squad(0)[0]` at neutral stance, stock power and zero delay, all 22 profiles put the nominal blade anchor within 0.5 mm of the **computed pose target** at 115 ms. That checks the anchor calculation only. It cannot establish physical collision, edge normal or glove contact.

## One time and space convention

1. Define a fixed world frame in metres and seconds. +Y is up, +Z points from the bowler toward the striker, and world X remains fixed. Apply the batter sign once at the tactical adapter. Keep the joystick and wagon wheel batter-relative. Document both crease ends, striker origin, popping line, pitch surface and wicket dimensions in one surveyed transform.
2. Choose the authoritative wicket plane against the existing rule fixtures before changing the projection. Sample release, bounce, blade, pads, bails, return throw and DRS in that frame. Keep the enlarged on-screen ball, halo and camera shake purely visual. The current review radius is 36 mm.
3. Preserve `tempo.ts` input targets and explicit slow motion through a game-time mapping. Queue timestamped input. Advance physics at a proposed 120 Hz with bounded subdivisions around potential contact. Interpolate the last two completed states for rendering. Suspend and rebase elapsed time on pause, tab suspension and ads. Avoid dropping a pending collision during catch-up.
4. Keep separate, recorded random streams for plans, execution, umpire error, fielding and cosmetic variation. Persist seed, model version, inputs and ordered event IDs for reproducible replay. A review may amend a pending outcome once. A replay has read-only access.

## Phase 3 · moving blade and ball

- The Phase 2 rig must supply previous and current blade poses, grip offsets, and linear and angular velocities **before** the result is known. Derive velocities in world space from time-stamped transforms. Use shortest-arc quaternion deltas. Ignore camera, render scale and interpolation jitter.
- Sweep a sphere against the translating and rotating oriented blade box. Use conservative bounds over both transforms including tip rotation. Subdivide by relative travel and angular displacement, bracket the earliest separation crossing, then refine the time of impact. Include tangency, initial overlap, rapid rotation and corner contacts. Endpoint overlap alone misses fast balls.
- Return a contact point, outward normal, time, penetration or separation, local face coordinates and feature ID. Resolve simultaneous contacts into one stable manifold. Classify sweet spot, face, toe, shoulder, inside edge, outside edge and back. Swap inside and outside consistently for handedness.
- Compute blade point velocity as `vGrip + ωBat × (point − grip)` and ball surface velocity as `vBall + ωBall × (point − centre)`. Project their difference onto the normal. Apply an impulse only when closing, with normal magnitude based on restitution, ball mass and bat effective mass including rotational leverage. Limit tangential impulse by friction times normal impulse. Update linear velocity, spin and bounded bat recoil. A player-driven bat supplies work, so inspect energy in the moving contact frame.
- Let power and player strength drive achievable swing speed. Timing shifts swing phase. Aim and stroke family set the intended plane. Off-centre contact, spin and face angle determine the outgoing vector. Preserve defence, edges, misses, no-ball and free-hit handling. Continue the unused fraction of the step after impact.
- Emit one event per contact with time, source, position, normal, velocities, spin and feature. Reuse it for sound, dust, replay, UltraEdge, pad precedence and launch. Protect against repeated hits while intersecting. Treat a later genuine second contact as a separate event.

## Phases 4–6 · release, air, surface and field

**Release.** Transfer ownership from the animated hand socket at the authored release marker. Calibrate run-up speed and wrist rotation to deliver the chosen speed and target. Preserve pitch-map controls through a bounded launch solve with a logged fallback. Aim for position continuity within 10 mm and time within one physics step.

**Air and pitch.** Retain `deliver`, `sample`, `atDepth`, `strike`, `travelAt` and `timeTo` as comparison interfaces. Today horizontal speed decays exponentially, with a prescribed swing curve, gravity, a single rebound, a turn term and constant rolling deceleration. The next integrator should include gravity, air-relative quadratic drag, spin lift, seam orientation, side force, angular damping and quaternion seam integration. Separate conventional and reverse swing, drift, dip and skid through fitted parameters. Track age, surface roughness and seam orientation independently of the current 18 wear cells. Calibrate all four surfaces for friction, restitution, moisture and post-bounce spin. Preserve end changes and wear persistence. Record sampled trajectories for reports and time queries.

**Field.** Pass the same position and velocity through the chase handoff. Compare ground, rope, glove, pad, bat and wicket event times in one ordered sequence. Preserve sprint, reaction, stamina, throw accuracy, drops, relay choice, manual running and review rules. Keep ball ownership in the catching hand through gather and release. Replace the shared analytic crease margin with evidence from a grounded bat or runner only after parity testing.

## Verification and rollback

| Fixture | Proposed gate |
| --- | --- |
| Right and left, each stroke, 0/75/100% power, front/neutral/back, charge | Mirrored geometry, legal timing windows and direction conventions. Log contacts by feature including genuine misses. |
| Fast yorker, shallow graze, edge, late cut, rapid face rotation, back hit | No tunnelling or duplicate impulse. Adjacent near misses remain misses. Physical face and visual witness agree within 10 mm. |
| 30/60/120 Hz render schedules, dropped frames and pause | Same inputs produce the same event order, score and review decisions. Compare event times within one physics tick and positions within 10 mm. These are proposed tolerances. |
| Catch before rope, bounce before rope, carried six, relay, missed throw, tight crease | Earliest valid event wins. Verify hand reach, catch height continuity and grounded bat evidence. |
| Legacy saves, both innings and every format | Preserve `engine.score` as the sole scoring boundary. Snapshot old and new results side by side. Review every changed dismissal and significant run-rate drift before enabling new results. |

Keep the legacy trajectory selectable per match until the new model passes. Never switch simulation versions partway through a ball. No solver, calibration or score changes were made during this audit.
