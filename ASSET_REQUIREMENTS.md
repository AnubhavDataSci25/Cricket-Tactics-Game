# Asset and dependency requirements

[Audit](REALISM_AUDIT.md) · [Rig design](ANIMATION_ARCHITECTURE.md) · [Budget](PERFORMANCE_BUDGET.md)

**Procurement decision.** The first useful asset is one editable, weighted cricket player with a common rig, a compatible bat and a short reference motion set. Validate it under the existing broadcast and replay cameras before commissioning a roster. No downloads, package changes or licensing clearance were performed.

## Reuse inventory

| Local source | What it supplies | What it cannot supply |
| --- | --- | --- |
| [player.ts](src/player.ts), [kit.ts](src/kit.ts), [teams.ts](src/teams.ts) | Procedural body parts, protective gear, identity mapping, printed kit, team colors and four far-body proxy pools | Continuous topology, bind transforms, weight maps, finger articulation, reliable contact sockets or distinct bowling-arm data |
| [faces.ts](src/faces.ts), `LeePerrySmith.glb`, `Map-COL.jpg` and `Infinite-Level_02_Tangent_SmoothUV.jpg` | One head scan with color and normal textures, cropped and varied in a shader | A whole athlete, independent scanned identities, facial skeleton or supplied clips. The GLB contains one mesh with position, normal and UV attributes and no skin or animations. |
| [pitch.ts](src/pitch.ts), [textures.ts](src/textures.ts), [materials.ts](src/materials.ts) | Ground037 color, Brown Mud Dry color/height/normal, procedural willow and leather normals, helmet clearcoat and reflection | Complete roughness/AO atlases, separate collision proxies, universal grass LOD or baked stadium lighting |
| [stadium.ts](src/stadium.ts), [grove.ts](src/grove.ts), [lighting.ts](src/lighting.ts) | Modular bowl, seat and fan instances, signs, live scoreboard, sight screens, towers, vegetation and procedural HDR sky | Authored pavilion, dugouts, flags, multi-weather data or a per-event crowd motion library |
| [broadcast.ts](src/broadcast.ts) and [LandingPage.tsx](src/LandingPage.tsx) | `commentary.mp3`, `situations.mp3`, `crowd.mp3`, `impacts.mp3` and `Powerplay.mp3` | Separate close and distant stems or spatial recordings for every impact. Toe and splice currently reuse the edge sound. |
| `anime-stadium-bg.jpg` and `anime-batter-bg.jpg` | Landing page artwork | No in-match geometry or surface data |

### Motion sources inspected

[cricket.json](src/assets/cricket.json) and [motion.json](src/assets/motion.json) contain 34 integers per sample. One stores height and the other 33 encode 11 landmark triples. The cricket estimator uses nose as the final landmark and the BVH pipeline uses head. The samples do not encode grip orientation, local bone rotations, foot plant events or root paths.

| Track | Samples | Use and limitations |
| --- | ---: | --- |
| drive | 45 | Batting torso and limb reference shared by all shots |
| bowling | 27 | One cricket action blended with a procedural delivery arm |
| keeping | 53 | Keeper stance and movement reference |
| run | 23 | Shared running loop across roles |
| pitch | 40 | Baseball throw reference used in fielding |
| catch | 25 | High receive reference |
| pickup | 72 | Pickup and low receive reference |
| swing | 40 | Baseball swing data available to tests. The current live batting selection uses drive. |

The original BVH takes and club footage are not shipped in the tracked asset set. Preserve [bake-motion.mjs](tools/bake-motion.mjs), [track-cricket.py](tools/track-cricket.py), [bake-cricket.py](tools/bake-cricket.py) and [source credits](src/assets/cricket-CREDITS.md). A reproducible rebake also needs the exact source files, frame rates, crops and coordinate conventions.

## Acquisition and authoring queue

| Priority | Deliverable | Minimum acceptance |
| --- | --- | --- |
| Phase 1 | One editable full-body mesh with shared humanoid skeleton, clothing, skin weights, rigid helmet and pads, glove and shoe variants, three LODs | Metre scale, Y-up, neutral bent-limb rest pose, stable bone names and axes, no negative bone scales, normalized weights, ≤4 influences per vertex. Test both hands and bat grips. |
| Phase 1 | Socket and collision reference kit | Grip points, palms, finger pads, toe, heel, bat face, ball centre, wicket and bails. Export pivots, dimensions, local transforms and debug geometry separately from visual meshes. |
| Phase 1 | Calibration motions | Ready, crouch, loaded turn, drive, recovery, stride, catch and throw. Include markers for foot plant/release, grip, impact and ball transfer. Check blending before adding variants. |
| Phases 2–4 | Bat and ball, keeper gloves, pads, wicket and independent bails | Face dimensions match physics. Identify edge, shoulder, toe and seam orientation. Test left/right bat alignment and release in slow motion. |
| Phase 6 | Fielding and running equipment | Groundable bat toe, moving keeper glove pockets and articulated fingers. Verify clearance in slides and dives. |
| Phases 7–10 | Surface sets and stadium modules | Wood, grip rubber, leather and raised seam, woven cloth, gloves, pads, shell, grill, shoes, stumps, bails, grass, clay and rope. Add roughness and tangent normals, AO where useful, weather and wear masks, pavilion, dugouts, flags and crowd variants. |
| Phase 12 | Dry, separately editable effects and ambience | Sweet spot, toe, edge, defensive block, bounce, roll, tap, footfalls, gloves, pads, stumps, slide, anticipation, appeals, boundaries and wickets. Retain distinct voice and crowd buses. |

**Starting art budgets.** Trial 18–28k triangles for a complete near body including gear, 5–9k for mid distance and ≤1.5k for distant silhouettes or existing proxy instances. Start with one shared 1K body atlas and a separate head material. Reserve 2K maps for proven close-up benefit. Tag color textures as sRGB, keep normal, roughness, metallic, AO and displacement data linear, and include mipmaps. Compare actual submissions and memory against [performance gates](PERFORMANCE_BUDGET.md). These are proposed limits, not counts measured on new assets.

## Clip list by role

Each entry describes motion coverage. Mirroring, procedural layers and validated retargeting may cover several variants from one source take.

- **Batting base.** Idle, breathing, bat tap, grip adjustment, trigger, front/back step, back-and-across, advance against spin and return to guard.
- **Existing 22 profiles to preserve.** Straight drive, cover drive, on drive, flick, square cut, late cut, pull, hook, sweep, reverse sweep, lofted drive, leg glance, square drive, glide, scoop, slog sweep, pick-up shot, inside-out drive, upper cut, ramp, forward defence and back-foot block. Give each load, stride, hip lead, impact and finish markers. Reuse the current angle/height and stance preferences as validation fixtures.
- **Additional batting coverage.** Back-foot punch, paddle sweep, leave, duck, miss, inside/outside/top/bottom edge reactions, mistiming, balance recovery and transition into running. Edge reactions follow the resolved contact, not a preselected dismissal.
- **Bowling.** Pace and spin run-up, gather, bound, rear and front foot contacts, brace, release, deceleration. Supply right and left pace, medium, front-on, side-on and sling variants. Preserve current pace variations. Include off spin, leg break, googly, top spin, slider, arm ball, flipper and carrom ball with wrist/finger detail. New delivery choices require later gameplay approval.
- **Fielding and keeping.** Crouch, anticipation, sprint start/stop, strafe, shuffle, pivot, ground and one-hand pickup, forward/lateral dive, slide, low/chest/overhead/running/diving catch, drop, boundary save, underarm/overarm/relay, recovery. Keeper squat, rise, side reach, dive, closure, gather, stump and appeal.
- **Running and presentation.** One-handed carry, acceleration, bat stretch, grounding, change of ends, dive, run-out response, appeal, celebration, trophy and umpire signals. Keep existing presentation timing and skip controls.

## Tools, offline delivery and rights

- **Installed.** Keep Three.js 0.180.0, its GLTFLoader and available animation/skinning primitives, TypeScript, React, Zustand, Vite single-file packaging, Vitest and Playwright. A specialist rigid-body engine or paid animation service is not a prerequisite.
- **Authoring.** Prefer in-house or commissioned original assets with explicit distribution rights. Blender or an equivalent DCC can export GLB. Keep source scenes outside the shipped bundle. The optional existing landmark pipeline uses Python, MediaPipe 0.10.21, OpenCV and NumPy. BVH conversion uses Node and Three.js extras.
- **Conditional optimizations.** Evaluate Meshopt or Draco after geometry profiling, KTX2/Basis for textures after device tests. Package decoders, workers and WASM locally when used. Verify the offline `file:` build and hosting policy. Avoid adding parallel decoders before measuring benefits.
- **Provenance.** [Project credits](README.md) record Ground037 and Brown Mud Dry as CC0, the adapted head as CC BY 3.0, and the cricket tracks as CC BY-SA 4.0. Preserve creator, source, license and edit notices. Review share-alike implications for any redistributed adaptations and verify the CMU conversion chain separately. These are repository attributions, not independently verified commercial clearance.
- **Intake record.** For each asset keep its author, original URL or commission, license version and evidence, permission for modification and game redistribution, consent where applicable, edit history, import settings, owning module, offline fallback and final bytes. Verify branding, fonts, generated artwork, speech, effects and music separately. Prefer clearly documented free or original material. Do not ship a source pack merely because it was free to download.
