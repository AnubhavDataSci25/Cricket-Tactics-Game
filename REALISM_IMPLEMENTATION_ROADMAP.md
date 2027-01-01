# Realism implementation roadmap

[Audit](REALISM_AUDIT.md) · [Animation](ANIMATION_ARCHITECTURE.md) · [Physics](PHYSICS_UPGRADE_PLAN.md) · [Assets](ASSET_REQUIREMENTS.md) · [Performance](PERFORMANCE_BUDGET.md)

**Phases 1 and 2 implemented.** See the [player rig and pause notes](PHASE_1.md) and [batting and performance notes](PHASE_2.md). The remaining phases are proposals. Each row is a separate delivery and approval decision.

## Decisions before the first rig

1. Keep Three.js, React, Zustand, the single-file offline build and the custom cricket engine. Keep the current player path available until parity is demonstrated.
2. Resolve the confirmed in-flight pause issue as a separately approved correction or explicitly include it in the Phase 1 clock work. A paused game must not score, consume a review or age the ball. Reproduce the intermittent pitch-report reload failure with the pre-reload state recorded.
3. Document the coordinate conventions and timestamp contract before rig authoring. Keep current rule decisions fixed in Phase 1, even where this audit identifies a visual discrepancy. Later physics changes need explicit outcome comparison.
4. Agree on one reference skinned player and its rights record. Prove fit, performance and animation on a single rig before increasing asset count. Start budget measurements now and repeat them each phase.

## One phase at a time

| Phase | Work and dependencies | Acceptance before stopping | Relative effort / cost risk |
| --- | --- | --- | --- |
| **1 · Rig** | Add one weighted humanoid, hierarchical FK, constrained IK, bone-space retargeting, foot locks, hand sockets, state transitions and a fallback. Adapt existing pose inputs. | Test both hands, all roles, clipping, contacts, interrupted blends and replay seeking. No scoring or AI changes. Capture near and far baseline comparisons. | High · CPU pose and skinning |
| **2 · Batting** | On the approved rig, sequence feet, pelvis, chest, shoulders and wrists. Implement marker-driven curves for all current shots, charge, leave, duck, additional strokes and reactions. | Glove error within tolerance, distinct trajectories and recoveries. Mirror across hands. Keep power, aim, preset and timing controls. | High · authoring and IK |
| **3 · Contact** | Use Phase 2 blade transforms for swept sphere/rotating blade tests, impact features and impulse response. Run alongside legacy outcomes first. | No tunnelling in the agreed fixtures. A single time of impact drives contact, sound and tracking. Review every changed boundary or wicket. | High · collision subdivisions |
| **4 · Bowling** | Attach the ball to the releasing hand. Add pace/spin families, arm metadata, run-up, gather, brace, release, follow-through and finger motion. | No independent flight before release. Compare wrist and ball position, seam axis, speed and target errors for both arms and wicket sides. | High · clips and retargeting |
| **5 · Aerodynamics** | Add a fixed-time ball model, air and seam forces, spin decay, pitch response and wear calibration. Reuse pitch selection and targeting. | Validate lengths, bounce, swing, spin, landing, rolling and deterioration across all surfaces, ages and 30/60/120 Hz schedules. | High · calibration and reproducibility |
| **6 · Fielding** | Connect the solved ball path to pursuit, avoidance, constrained gathers, dives, catches, relays, keeper actions and independent runner contacts. | No unreachable catches, sudden root jumps or early possession. Confirm drops, grounding, run-outs, stumpings, manual calls and energy. | High · concurrent actors |
| **7 · Materials** | Reuse scans, PMREM, kit printing, wood and leather. Add calibrated roughness, normal/AO maps, cloth and protective materials. | Inspect bright sun, shade, portrait and night. Verify color conventions, texture cost and no shader errors. | Medium · texture memory |
| **8 · Shadows** | Fit cascades to animated bounds, project the ball from the light, soften with height and add a low-cost fallback. | Stable feet, ball and bat shadows across camera changes. Inspect acne, detachment and missed updates. | Medium · extra passes |
| **9 · Stadium** | Build on instancing and wear. Add camera-dependent grass, event marks, pavilion, flags, crowd variation and five atmosphere presets. | Preserve sight screens, live scoreboard, boundary shape, targets and readability. Compare each preset at identical settings. | High · overdraw and memory |
| **10 · Effects** | Pool time-based effects for landing, bounce, slides, bails, rope, fabric and celebrations. Drive them from the same events as physics. | No duplicate bursts on replay, stale dust or effects obscuring the ball. Check live and slow motion. | Medium · transparency |
| **11 · Cameras** | Retain the three user views. Add behind-stumps, tracking, boundary, aerial, wicket, slow-motion and release coverage using safe framing and damped movement. | Track the projected ball and HUD overlap at multiple aspect ratios. No forced cuts during timing or run input. | Medium · visibility and extra passes |
| **12 · Spatial audio** | Reuse recordings and mute settings. Route position-aware sources through effects, crowd and voice buses with ducking and controlled reverb. | One cue per physical event, no double speech, correct panning, ad/pause silence and volume restoration. | Medium · decoded audio and mixing |
| **13 · Replay** | Extend the single highlight into a bounded snapshot and event buffer with seek, interpolation, independent cameras and analysis overlays. | Replay, scrub, skip and review without mutating score, random state or fitness. Match original bat, ball and crease positions. | High · memory and state isolation |
| **14 · Optimization** | Consolidate the low, medium and high tiers after each subsystem is measured. Tune LOD, culling, batching, asset delivery, shader warm-up and disposal. | Publish cold and warm profiles, worst stalls, actual resolution, memory trend and device matrix. Report missed targets. | High · device variability |

Effort indicates comparative engineering and art risk. No staffing, schedule or hardware assumptions are implied. Make only the current phase's integrations. For example, the rig may expose a wrist transform in Phase 1 while the actual release controller waits until Phase 4.

## Regression and approval package

For each phase, retain one baseline and one candidate for identical inputs. Record commit, browser, GPU, viewport, DPR, drawing-buffer resolution, quality, camera, match seed, time schedule and input timestamps. Label clock-stepped footage separately from performance recordings.

| Suite | Minimum cases |
| --- | --- |
| Rules and persistence | 2, 5 and 10 overs, bat/bowl first, chase, tie, all-out, illegal ball, free hit, overs, DRS counts, reload after settlement, victory skip and new match |
| Interaction | Touch, keyboard and mouse. Ground/Loft/Defend, 360° and numbered targets, power 0/75/100, charge, release, custom fields, runs, pauses, ads and sound preferences |
| Animation and geometry | Both hands, both ends, all current shots, bowler and keeper, landing, release, catches at height limits, dive, relay, crease grounding, transitions and replay seeks |
| Tactical continuity | Club, Pro and Expert, custom plans, recent-shot memory, pressure, confidence, rhythm, fitness, wear and analysis. Compare selected decisions at fixed seeds. |
| Visual and performance | Day/night, portrait, broadcast, side, batter, aerial chase, review and victory. Capture screen-space visibility, socket errors, p50/p95, worst frame, submissions and memory across repeated matches. |

Each delivery should list implemented scope, remaining defects, evidence, test counts, unsupported cases, known outcome changes, fallback and rollback instructions. A failed safety or parity gate keeps the candidate off the default path. Stop for the user's approval before moving on.
