# Character animation architecture

[Audit](REALISM_AUDIT.md) · [Asset specification](ASSET_REQUIREMENTS.md) · [Physics handoff](PHYSICS_UPGRADE_PLAN.md)

**Proposal for approval · No rig or clip changes.** Retain Three.js, the existing game clock, teams and control semantics. Phase 1 should prove a single skinned athlete and its fallback across the current roles before investing in specialist capture.

## Current ownership

| Layer | Current behaviour | Migration boundary |
| --- | --- | --- |
| [main.tsx](src/main.tsx), [ground.ts](src/ground.ts) | A mutable `motion` object carries delivery, stance, progress, swing time, contact, live chase and match presentation. The renderer uses either this object or a sampled highlight. | Read a typed pose input for one actor at a timestamp. Keep match state writes outside the rig. |
| [capture.ts](src/capture.ts) | Eight baked tracks. Linear interpolation of millimetre landmarks, shoulder-derived yaw, roll and lean. Time is a normalized clip fraction. | Retain the sampler for reference, fallback and retargeting. It has no bind pose, bone rotations, fingers or attachment tracks. |
| [player.ts](src/player.ts) | `athlete` constructs rigid pieces. `rod` rescales geometry between endpoints. `pose` blends drive, bowling, keeper, running, throwing and receiving with procedural overrides. An elbow pole projects a sampled joint onto the arm plane. | Preserve the public athlete adapter, team dressing and hand/head access. Replace the near-body implementation behind that interface. |
| [battingMotion.ts](src/battingMotion.ts) | 22 profiles set lift, stride, crouch, turn, finish and grip. A spherical vector arc and quaternion orient the bat. Both palms are offset along its axis. | Keep intent and existing timing as comparison data. Remove outcome-driven positioning only once the replacement swing and collision models are validated. |
| [ground.ts](src/ground.ts), [live.ts](src/live.ts) | Actor paths are set directly in delivery and field modes. Runner progress and direction change at each end, while animation cycles advance independently. | Give one controller ownership of travel and a second, bounded layer ownership of local pose corrections. |
| [highlights.ts](src/highlights.ts), [replayCamera.ts](src/replayCamera.ts), [reviewScene.ts](src/reviewScene.ts) | Highlight replay resamples the existing rig. Review uses a separate renderer and reconstructed evidence. | Both should consume the same dated pose and contact record. No gameplay callbacks on replay. |

The existing rig already has useful constraints. It does **not** contain a runtime `Skeleton`, skin weights or a continuous deforming body. `AnimationMixer` in [bake-motion.mjs](tools/bake-motion.mjs) runs during offline conversion. The single GLB has one unskinned head mesh. The baseball swing track exists, but the live batting path samples `drive`.

## Phase 1 design

### Rig and mesh

Use one metre-scale, Y-up skeleton shared by all roles. Give each active avatar its own bone transforms and mixer. Share read-only geometry, inverse-bind data where safe, clips and material resources. Use an authored neutral pose with bent elbows and knees as the safe fallback.

| Chain | Independently addressable controls |
| --- | --- |
| Centre | Motion root → pelvis → lower and upper spine → chest → neck → head. Add gaze and breathing offsets without altering the collision root. |
| Each arm | Chest → clavicle → shoulder pivot → upper arm and twist → elbow hinge → forearm and twist → wrist → hand → separate thumb and four finger chains. Include a palm socket and grip offsets. |
| Each leg | Pelvis → thigh and twist → knee hinge → lower leg → ankle → foot → toe. Mark heel, ball of foot and toe contact points. |
| Equipment | Parent helmet and face to head, pads to shins, shoes to feet, glove cuffs to wrists. Give the bat an independent grip frame, top and bottom hand targets, face, toe and edge markers. Give each palm a ball-release socket. |

Bind a connected body and conforming shirt/trousers with normalized weights and up to four influences per vertex. Paint twist falloff across shoulders, hips and forearms. Keep hard shells rigid. Check extreme flexion with pads and gloves attached. Export local bind axes, inverse binds, rest lengths and joint limits with the asset. Validate the bind pose before replacing the current model on screen. Do not reuse a single animated skeleton across actors.

### Order of evaluation

1. Read the immutable actor input for the presentation time. Resolve role, batting hand, bowling arm, equipment, targets, contact ownership, movement distance and event markers. Keep batting hand and bowling arm independent.
2. Sample the base clip and root displacement. Retarget rest-relative local rotations via bind-space conversion. Match scale by measured leg and arm lengths. Remap left/right bone pairs, pole directions, twist signs and socket frames once. Test normal and tangent orientation before retiring the current group reflection.
3. Crossfade compatible clips using aligned plant and impact markers. Use shortest-arc quaternion SLERP and time-based easing. Carry outgoing angular and linear velocity into a short decaying offset for inertialization. Reset this history on seeks, teleports, actor changes and replay cuts.
4. Warp root motion to the authoritative path and speed. Use distance along the path for gait phase. Apply weight transfer, pelvis shift over the support foot, breathing, ground slope, head stabilization and bounded secondary motion as additive layers. Preserve absolute world distance. Never add a second copy of root travel.
5. Evaluate hierarchy by forward kinematics. Transform planted targets into parent space. Solve feet, pelvis and spine, then shoulders, arms, wrists and fingers. Constrain joint swing and twist in local space, recompute descendants, and check the remaining target error.
6. Publish skeleton matrices and equipment transforms once. Animation exposes time-stamped socket poses to physics and consumes resolved events for follow-through. The scoring engine remains the sole owner of outcomes.

### Constraint policy

| Problem | Proposed solution | Failure behaviour |
| --- | --- | --- |
| Bent arms and legs | Analytic two-bone IK with fixed lengths, joint limits, elbow and knee poles. At a straight limb, reuse a stable prior pole or bind-plane axis. | Clamp reach just inside the solvable interval. Shift shoulder or pelvis within limits. Never scale the bone to reach. |
| Whole-body reach | Coordinate support feet, centre of mass, pelvis and chest. Apply bounded FABRIK passes along the spine and clavicle chain for residual reach. | Keep feet and primary grip as priority constraints. Return residual error to the planner when a catch is impossible. |
| Orientation correction | Use cyclic coordinate descent for a small wrist or toe residual when analytic IK leaves a twist error. Limit iterations and per-joint rotation. | Stop at tolerance or the iteration budget. Skip redundant solvers on a chain that already converged. |
| Foot locking | Sample terrain height and normal at heel and toe, pin the world-space anchor during stance, pivot around the toe for push-off, then release through an authored weight curve. | Avoid locking a running foot throughout the swing phase. Release stale locks at cuts and change of ends. |
| Bat and ball ownership | Drive one bat frame from the primary hand path. Solve both palm targets from its sockets and orient the wrists. Pass the ball from hand to flight at one release marker. | A missed shot keeps a physical gap. Check hand error before accepting the animation. Never pull the bat onto a known hit after the fact. |

### Animation state machine

| State | Entry and work | Exit |
| --- | --- | --- |
| Idle | Actor spawned or settled. Safe neutral stance and low-rate motion. | Delivery selected or field set. |
| Ready | Establish support foot, equipment and gaze. | Run-up, trigger, pursuit or receive cue. |
| Anticipation | Load the bat, gather, shift weight or prepare hands. | Existing timing input or role-specific action marker. |
| Action | Execute the swing, delivery, receive, throw or run. | A contact, release, miss or completion marker, once per action. |
| Follow-through | Retain momentum, grip and support. | Blend into recovery, another running stride or a return throw. |
| Recovery | Decelerate, release pins and restore balance. | Idle or Ready. |

Interrupts include no input, dismissal, dive, appeal, pause, replay, victory and a new innings. Preserve the last valid pose until the next clip is loaded. Freeze accumulated time on pause. Seeking a replay must reconstruct or restore state including foot pins and blend history. Avoid simultaneously updating the live rig and replay rig from different clocks.

## Later phase handoffs

- **Batting.** Give the 22 profiles per-shot curves and markers, add missing actions from the [clip inventory](ASSET_REQUIREMENTS.md), and verify left-handed contact. Use cubic Hermite or Bézier curves for stride, pelvis lead, shoulder separation, elbow drive, wrist release and recovery. Keep joystick aim, presets and energy effects.
- **Bowling.** Reuse delivery choice and line targets. Synchronize gather, brace, wrist and release. Feed continuous wrist velocity and seam orientation to ball flight.
- **Fielding.** Require a feasible arrival, compatible glove trajectory and recovery from a dive. Keep tactical decisions, throwing ratings, relay choice and manual runs. Match feet to travel and ground the bat at the crease.
- **Rendering.** Retain the four existing distant proxy pools as the fallback. Choose detail before expensive posing, add hysteresis and cache shared far poses. Keep ball carriers and review subjects precise even at a distance. Refresh bounds for skinned shadows, release mixers, bone textures and per-instance resources on teardown.

## Proposed acceptance measurements

Start with one actor and one mirrored pair in a separate test scene. Then exercise the complete eleven plus both batters, an umpire signal and a trophy lift. Compare with the [baseline clip](audit-evidence/delivery.mp4).

- Test bind pose, missing clips, interrupted loads, disabled graphics features, skeleton clones and reloads. Reject non-finite transforms, visible bind-pose flashes and cross-actor pose sharing.
- Target under 10 mm glove-to-socket error during active grip, under 15 mm horizontal foot drift per planted interval, under 10 mm sole penetration and under 1% limb length change. Report max and p95 per actor and role. Exempt authored toe rolls and actual airborne phases.
- Log per-joint angle and speed violations against authored limits. Inspect elbow pole flips, bent knees, hand clipping, pad intersections and LOD changes frame by frame from both sides.
- Replay identical inputs at 30, 60 and 120 Hz with pause, skip, slow motion and seek. Compare marker order and socket positions at equal simulation times. Recheck score, fitness, analytics, review counts and save compatibility.
- Compare CPU and GPU cost against the [performance budget](PERFORMANCE_BUDGET.md). These are future acceptance targets. The present landmark rig has no instrumentation that establishes all of them.
