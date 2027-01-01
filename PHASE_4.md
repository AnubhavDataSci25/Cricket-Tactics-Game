# Phase 4 · Bowling actions

[Open the game](dist/index.html) · [Watch the action preview](phase4-evidence/bowling.mp4) · [Inspect the fast release](phase4-evidence/release.png) · [Inspect the left-arm sling](phase4-evidence/sling.png)

## Try a delivery

1. Bowl first. Pick a bowler on the right. In the default Gemini Kings XI, Aditya Jain bowls right-arm pace, Anil Dev bowls left-arm pace and Veer Singh bowls spin.
2. Pick an action in **Bowling plan**. Pace bowlers can use Fast, Medium pace, Side-on, Front-on or Sling. Auto uses the bowler's usual style. For spin, choose Off spin, Slider, Googly, Leg break, Top spin, Arm ball, Flipper or Carrom ball in the delivery menu.
3. Use **Action preview** and **Freeze release** to inspect the bowling wrist and seam. Change deliveries or wicket sides while frozen to compare the release. **Play action** resumes the preview. **Back to pitch** returns to the broadcast.
4. Aim the ball and press Space twice as before. The second press controls accuracy. The ball leaves the hand at the release marker. Previewing a delivery does not change the score, wear or stamina.

## Implementation

[The action model](src/bowlingMotion.ts) evaluates a pose at a signed time relative to release. It integrates an accelerating root path, adjusts stride length by style, lifts the pelvis during the bound, plants the back and front shoes in sequence and brakes into the recovery. The pelvis leads the shoulders. The bowling arm passes through an action-specific plane with wrist lag, pronation and separate finger motions. The spin action uses a shorter approach and a wider pivot.

[Player animation](src/player.ts) applies those targets to the existing articulated rig. The release socket is sampled from the same leg, spine, shoulder and grip geometry once per arm, action and variation. The ball follows the hand before release. At release the flight begins at that socket, and the seam switches from the wrist rotation to a continuous free-flight spin. [Launch physics](src/physics.ts) solves for the selected pitch target using the release height. The bowler starts fielding at the end of the follow-through.

These are procedural actions. The existing 1.251 s bowling control window and shortened 0.630 s opponent run-in are preserved. The approach is compressed compared with a full real-world fast-bowling run-up. Ground reaction, finger pressure and seam spin are approximations. The seam animation does not add a new aerodynamic model.

## Verification

- Run `npm.cmd test` and `npm.cmd run build`. Tests cover acceleration, foot pins, legal front-foot placement, joint reach, release point, seam continuity and all eight spin variations. The release test checks both arms and both wicket sides against the rendered skeleton within 1 mm.
- Run `node phase4-evidence/profile.mjs` after the build to measure live deliveries in offline Chrome. The [recorded run](phase4-evidence/latest.json) used Intel UHD graphics, a 1280 × 720 viewport and a 700 px match buffer. Fast and sling deliveries produced 265 intervals with a 16.7 ms median, 17.0 ms 95th percentile and 33.3 ms maximum. One interval exceeded 20 ms. The sample covers the timing meter, run-up, release and approach to the batter. It excludes loading, previews, replays and the outfield chase. A locked 60 FPS across browsers and hardware is unverified.
- The browser capture in [capture.mjs](phase4-evidence/capture.mjs) uses a stepped clock, separate from performance testing. It checks the preview, switches arms and spin variations, and bowls a carrom ball round the wicket.
