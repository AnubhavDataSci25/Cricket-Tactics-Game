# Cricket Tactics

Open [dist/index.html](dist/index.html) in Chrome with WebGL 2 and hardware acceleration enabled to play offline. Choose teams, match conditions and your XI. Call the toss to determine who chooses whether to bat or bowl. Starting a match replaces the local save.

## Victory celebration

After a win, the winning eleven gather for a trophy lift once the final highlight finishes. The first player in the winning lineup leads the celebration. Press **Esc** or tap **Skip** to return to the pitch. Select **Celebration** to watch again without changing the score. Ties have their own result banner.

## Difficulty

Club has the widest batting window. Pro and Expert narrow it, with the biggest cost for mistimed lofts. Bowling timing is the same across difficulty levels. The AI tracks each batter’s recent lofts and varies its replies. When bowling, set up the batter with stock balls, then change length or pace with an accurate release. Expert batters recover faster and attack predictable deliveries more often.

### Adaptive AI and match dynamics

On Pro and Expert, select the three bars in the score panel to see the AI’s current read. It learns from up to 18 of your recent swings and 18 of your deliveries, saved locally across matches. It weighs newer examples more heavily. Expert acts on fewer examples and commits to its predictions more often. Try a different line or length when the AI starts anticipating your sequence. **Clear learned patterns** forgets both sets of tendencies while keeping the current match, score and player form. Club neither uses nor updates this memory.

Confidence belongs to the striker and rhythm belongs to the selected bowler. Each starts at 50 every innings. Clean strokes help the batter recover from misses. Dots, wickets and accurate releases help the bowler recover from expensive deliveries. Pressure depends on the chase, wickets, recent scoring and balls remaining. The score panel shows your side’s pressure. Open **Match dynamics** for both sides. These effects adjust timing tolerance, shot choices and release control while the usual contact, fielding and review rules determine the result.

## Ball speed and shot analysis

The strip below the match shows release speed in km/h and tracks shot distance in metres up to the stop, catch or boundary. For a six, **Est. carry** shows the projected distance to the first bounce. Misses and byes have no shot distance.

Between deliveries, choose **Wagon wheel** or press **W**. Filter by innings, batter or runs, then pick a line or use the shot selector to see the stroke, contact, distance and release speed. The chart puts the off side on the right for both batting hands and draws sixes to the rope. It includes runs off the bat on no-balls and excludes extras. First-innings history is retained when starting the chase. Older saves only show data they recorded.

Choose **Analysis** or press **A** between balls. Filter the pitch map by bowler and batter, select a bounce, or explore eight scoring zones. Manhattan shows runs per over and the worm compares cumulative scores by legal ball. Choose an over to compare both innings. The graphs require delivery records from the start of an innings. Partnerships include extras and break down each batter’s contribution. Click the TV banner on the pitch to cycle through both batters, the bowler and the latest partnership.

## Bowling and decision reviews

The desktop match view uses a 2:7:3 grid for the bowling plan, the ground and the scorecard. On narrow screens the pitch controls and scorecard sit below the ground.

- Choose **Over the wicket** or **Round the wicket** before starting a delivery. Drag on the left pitch map or the 3D strip to pick a bounce point. With the map focused, the arrow keys adjust line and length. Leg and off follow the striker's handedness.
- On a disputed LBW or catch, use **U** to challenge the on-field call or **Space** to accept it. The CPU can also challenge. Press **Space** after a review to confirm the result and update the score.
- Both sides start each innings with two reviews. A failed challenge costs one. A reversal or umpire’s call keeps the review.
- **3D tracking** follows the recorded flight in cyan, the bounce to impact in lime, and the projected path to the wickets in orange. Switch angles or jump to **At wickets**.
- **UltraEdge** illustrates the contact model with a moving trace. Choose **At bat** and use the frame buttons for 0.5 ms steps. The trace is generated from the simulation, with no microphone input.
- Against spin, **Charge** advances the striker down the pitch for one ball. If the striker misses, the keeper's gather and transfer compete with the time needed to regain ground.
- Run-outs, close safe returns and stumping attempts trigger a free third-umpire check. Choose **Bail frame** to compare bat and crease at the instant of the break. Toggle between square-leg and overhead views, or scrub and step in 5 ms intervals. The umpire inset shows the TV referral and decision.
- **Edge check · Last ball** reopens the completed delivery without changing the score. Crease replays reconstruct the final movement from the saved throw and running times, including the batter at risk and the end attacked.

## Match audio

The landing page loops **Powerplay**, an original 30-second electronic instrumental bundled for offline play. If the browser blocks autoplay, interact with the menu to start playback. The **Music** button remembers your preference separately from match audio. The music pauses in background tabs and during ads, and stops when you enter a match.

Use the speaker in the top bar to mute or restore the whole stadium mix. The setting is saved locally. A restored match may need a click or key press for browser audio to start. Switching tabs silences the game.

The game bundles original English commentary, cricket effects and stadium crowd recordings generated with Sound. Thirteen short calls cover boundaries, dismissals, extras, selected dots and singles, and over changes. Sixteen additional lines respond to the score, wickets, consecutive boundaries, milestones, dot balls, the chase and the result. Each delivery can trigger one follow-up. Starting another ball cancels any pending analysis.

The Web Audio mixer in `src/broadcast.ts` plays embedded MP3s. It varies the pitch bounce by speed and surface and selects a clean strike, a harder crack or a thin edge from the contact model. An outfield landing uses a softer impact. A bowled dismissal, run-out or direct return triggers a wooden clatter. Replay effects are quieter and lower in pitch.

## Highlights

Fours, sixes and wickets automatically cut to a player celebration, followed by slow motion through contact and a second angle for the boundary, catch or run-out. **Skip** or **Esc** returns to the normal view. **H** or **Replay** plays the last highlight again. **Space** moves straight to the next delivery or the next innings when available.

`src/highlights.ts` keeps a single in-memory snapshot of the finished delivery, including its ball path and running clock. `src/replayCamera.ts` stages the players and cameras from that snapshot. Replays never call the scoring engine. Starting a new ball, switching innings or reloading clears the highlight. Completed scores remain saved.

## Controls

- Player close-up shows your current batter or bowler. Starting the next ball returns you to the selected playing camera.
- Both markers move 10% faster through the timing zone. Aim for the center of the green zone. The ideal bowling input stays at 1.068 seconds. Batting depends on delivery speed.
- Use the camera button in the lower right of the ground between deliveries to cycle through Broadcast, Side and Batter views. The fielding camera follows the ball and both wickets automatically. A lime ring identifies the main fielder and a cyan ring marks a relay.
- Choose Ground, Loft or Defend with G, L or D. Choose a stroke in Shot or leave Auto selected. Use the arrow keys or touch controls to shift across the crease and choose Front, Neutral or Back. You can adjust your feet until the bounce. The center button resets your stance.
- Press Space or tap Next ball to begin. Press again when the timing marker crosses the center. After contact, press R or tap Run for a single. Call again while running to queue the next crossing. S or Stop next cancels the queued run. Both batters finish a crossing once committed. Boundaries score automatically.
- When bowling, select a bowler at the start of each over. Pick the field, variation and line, then use the same two presses to bowl.
- Use Scorecard for individual statistics. The browser saves completed deliveries locally. File-based saves may vary by browser and file location.

## Pitch and ball movement

Choose a surface in **New match**. Balanced has moderate bounce, Green encourages seam movement, Dry grips spin, and Hard retains pace. Select the pitch name above the field to see the last delivery from the side and overhead. Speed and distance are simulated estimates. The game slows the flight for playability.

Pace bowlers offer seam, yorker, bouncer, slower ball, inswing, outswing and two cutters. Spin bowlers offer off spin, slider, googly, leg break, top spin and arm ball. New balls swing more and turn increases with wear. The ball resets for each innings.

Release near the center of the bowling meter to control line and length. Batters should watch the bounce and time their swing. **Auto (0)** reads the line relative to your stance and the height at contact. After a straight hit it favors playing to either side when there’s room. Short balls can produce cuts, pulls or hooks. Ground mode on a dry surface can produce a sweep against spin. Left-handers use mirrored stances.

### Shot aim and power

Before **Next ball**, drag the joystick in **Ground** or **Loft** to aim anywhere around the wicket. Up is straight, right is off side, left is leg side and down is behind the keeper. Orange dots show the fielders. The stick holds its angle when released and picks a suitable stroke. You can also choose a specialist stroke in **Shot** and fine-tune the direction nearby. Tap the centre for Auto. With the joystick focused, use the arrows for 1° adjustments or Shift and arrows for 15°. Home aims straight and End aims behind.

Set **Power** from 0–100%. At 0% the bat still redirects some incoming pace. At 75% you get the original hitting strength. Above 75%, the bat moves faster and mistimed swings lose more control. **Reset** restores Auto and 75% power. Aim and power lock for each delivery. **Defend** uses its own blocking technique. Check the pitch report to compare the chosen power and aim with actual speed and direction.

Tap a preset or use the number keys for quick selection. Switching between Ground and Loft keeps your target. The directions match the wagon wheel for either hand. Timing, footwork, bounce and edges can change where the ball goes.

| Key | Direction | Ground | Loft |
| --- | --- | --- | --- |
| 1 | Fine leg | Leg glance | Scoop |
| 2 | Square leg | Sweep | Slog sweep |
| 3 | Midwicket | Flick | Pick-up shot |
| 4 | Straight | Straight drive | Lofted drive |
| 5 | Cover | Cover drive | Inside-out drive |
| 6 | Point | Square drive | Square drive |
| 7 | Third man | Glide | Ramp |

## Contact and pitch wear

Front meets the ball further down the pitch. Back lets it travel longer. Late cuts wait longer still. Match your footwork to the shot and watch the delivery height. The swing uses the signed timing error, alignment, blade angle, batter ratings and fatigue. A mistimed stroke can miss or strike the edge, toe or splice. Check the pitch report to see the estimated contact point and exit speed.

Each end tracks three length bands and three lanes. The grid runs from full at the top to short at the bottom. A lime outline marks the last bounce. Repeated landings concentrate wear. The percentage is the most worn patch on that end. Worn areas slow the ball, make bounce more variable and encourage turn. The pitch carries over between innings, while the ball is replaced. A new match resets both.

## Live ball

The overhead view highlights the lead fielder in lime. A second player backs up. A marginal ground shot can trigger a dive. An agile player can cover more ground but needs time to get up before throwing. For long returns, the fielding side compares a direct throw with a relay through a teammate marked in cyan. The receiver must have time to get into position. A poor first throw can delay the transfer. Watch the return to the highlighted wicket and the progress bar in the lower left. A missed throw takes longer to recover. The slower batter sets the pace. A run-out preserves completed runs. The CPU calls its own runs.

Select a numbered player or the keeper on either field map to inspect their sprint speed, reaction, catching, arm strength and throwing accuracy. The nine outfielders follow lineup order excluding the current bowler and wicketkeeper.

## Energy

The lightning indicator shows current energy. Bowling, sprinting, diving and repeated crossings cost energy based on individual stamina. Rest between deliveries and breaks between overs and innings restore some energy. A new match resets energy. Fatigue reduces movement, throwing, catching, agility, bowling accuracy and batting power. Check the field map for adjusted ratings and the bowler list before choosing the next spell.

## Field tactics

When bowling, open **Set field** before a delivery. Drag the nine numbered players and K, or select one and tap a destination. Keyboard users can focus a marker and press the arrow keys. Name and save a layout to reuse it across matches. **Apply field** sets the current formation.

The dashed ring marks the fielding restriction. Two fielders can stand outside during the powerplay and five afterward. At most two outfielders can stand behind square on the leg side. Presets adjust after the powerplay. Custom placements stay fixed relative to the batter and mirror automatically for left-handers.

**View field** shows the opponent's layout when batting. Both maps show up to six recent scoring shots for the current striker. Lime marks boundaries. The central camera only shows the part of the field in front of the batter.

Choose Club, Pro or Expert in New match. At Pro and Expert, the opponent adjusts its field to recent scoring directions and changes bowling plans after boundaries. Difficulty affects gap selection, timing and matchup preferences. The AI considers the chase, recent wickets and repeated deliveries.

## Development

Use Node 20.19+ or 22.12+ and npm. Run `npm ci` and `npm run dev`. Run `npm test` for scoring, fielding, running and tactics tests. Run `npm run build` followed by `npm run e2e` for the offline match test with installed Google Chrome.

- `src/engine.ts` defines players, innings, legal deliveries, extras, strike rotation and over limits.
- `src/simulation.ts` applies timing, player ratings, opponent decisions, field coverage and estimated shot distance.
- **src/fitness.ts** tracks individual effort, recovery and rating adjustments.
- **src/contact.ts** resolves shot selection, footwork, blade contact, exit angle and speed.
- **src/BatControls.tsx** renders the field joystick and power meter. **src/battingMotion.ts** layers procedural shot-specific technique onto the existing drive capture. The live rig and slow-motion replay share the same contact point, grip and follow-through.
- **src/physics.ts** calculates the ball path through the air, bounce, surface interaction and outfield deceleration. **src/PitchReport.tsx** plots the last delivery.
- **src/live.ts** models pursuit, throws, run calls and run-outs.
- **src/tactics.ts** selects bowlers, lines, variations, batting risk and opponent formations.
- **src/field.ts** handles field geometry, restrictions and interceptions. **src/FieldBoard.tsx** provides the editor and shot map.
- `src/ground.ts` runs the Three.js match scene, cameras, shadows, animated wickets and particles. `src/player.ts` poses the players from the simulation.
- `src/world.ts`, `src/materials.ts` and `src/stadium.ts` build the ground, shading and stands.
- `src/main.tsx` connects React controls, the match loop and Zustand persistence.

## 3D graphics and credits

The offline build embeds its textures. The outfield uses [ambientCG Ground037](https://ambientcg.com/view?id=Ground037), a CC0 photogrammetry scan, with procedural mowing stripes. The pitch uses Rob Tuytel’s [Brown Mud Dry from Poly Haven](https://polyhaven.com/a/brown_mud_dry) under [CC0](https://polyhaven.com/license). Its color, displacement and OpenGL normal maps drive parallax occlusion mapping. Wear marks follow the active end of the pitch.

The stadium, equipment and articulated players are procedural models. The crowd, stadium sections, foliage and pitch marks use instancing. Three filtered shadow cascades are supplemented by feathered contact shadows. `src/lighting.ts` generates HDR sky reflections for each preset using PMREM, including the bright sun, stadium lamps and grass bounce. The helmets combine clearcoat and metallic flakes with a local reflection probe. PBR surfaces use local scans and generated texture maps. `src/grove.ts` moves leaf clusters with wind and models shafts of light through bounded mist volumes. The floodlights use ray-marched cones. Pitch impacts and dives kick up particles.

The renderer targets 60 FPS during deliveries. It adjusts pixel density and shadow refresh under load, reuses the distant stands between updates and slows down when idle. Frame rate depends on the browser, display and GPU.

The player and ball animations use the match simulation. The ball is enlarged at distance to keep it readable. The field editor, reports and scoreboard remain flat overlays. The low golden sun, warm highlights, haze and long shadows share a single light direction.

### Players and motion capture

The detailed faces use [Infinite, 3D Head Scan](https://github.com/mrdoob/three.js/tree/r180/examples/models/gltf/LeePerrySmith) by Lee Perry-Smith / Infinite-Realities, licensed under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). A shared scan has been cropped, reshaped and tinted, with eyes and stubble shaded for the fictional players. Distant players use simpler faces. Bodies, equipment and team clothing are modeled in code. Shirt artwork follows the player’s squad number and surname.

The data used in this project was obtained from [mocap.cs.cmu.edu](https://mocap.cs.cmu.edu/). The database was created with funding from NSF EIA-0196217. [Bruce Hahne’s BVH conversions](https://github.com/una-dinosauria/cmu-mocap) provide five source takes. Run `node tools/bake-motion.mjs <directory>` with the five BVH files in that directory to regenerate the sampled joint tracks.

| CMU take | Recorded action | In-game use |
| --- | --- | --- |
| 124_07 | Baseball swing | Weight transfer, torso rotation and elbows |
| 124_01 | Baseball pitch | Bowling stride, upper body and fielder throws |
| 02_03 | Run | Run-up, chasing and running between wickets |
| 143_20 | Catch and throw | Receiving high balls and relays |
| 26_09 | Bend and pick up | Ground fielding |

The drive, delivery and wicketkeeper also use [markerless cricket tracks](src/assets/cricket-CREDITS.md) adapted from club footage by Acabashi under CC BY-SA 4.0. Single-camera depth and joint positions are estimates. The cricket bat path, release arm, dive and interactions with the simulated ball remain procedural. The body rig uses articulated sections, so extreme poses may show seams or clipping.

## Prototype scope

Ball flight uses a simplified drag and bounce model. The collision model projects the ball onto a finite blade at a single contact plane. It approximates impact and energy transfer without a full 3D rigid-body solver. Ties stand. Interceptions estimate reach from shot direction, speed and time in flight. The two runners share a crossing time. Throws target the closer wicket and use a simplified recovery delay for misses. The simulation currently generates bowled, LBW, run out and caught dismissals. Full dismissal and extras logic, Super Overs and further AI balancing remain future work.


