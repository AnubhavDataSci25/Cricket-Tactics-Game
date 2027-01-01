# Phase 3 · Bat and ball

Open [the offline game](dist/index.html) in Chrome. Start a batting innings, select a drive and press Space to start the delivery. Press again as the marker crosses green. Vary the timing and power, then compare the contact readout, carry and direction. Leave the second press out to let the ball through.

[Watch a four and the slow-motion replay](phase3-evidence/delivery.mp4) · [View the impact](phase3-evidence/impact.png)

## How contact works

- [Blade dynamics](src/blade.ts) uses metres, seconds and kilograms. A 36 mm radius, 156 g ball meets a moving, rotating 108 × 640 × 52 mm blade. The solver bounds the closing speed using the fastest rotating corner, advances by at most 2.5 ms and refines the first contact to a 2 µm gap tolerance. It runs once per committed shot, independently of browser frame rate.
- [Shot planning](src/contact.ts) sets the swing from the selected shot, line, footwork, timing, power and player attributes. The sweep starts no earlier than the swing request. The closest point and surface normal distinguish the sweet spot, off-centre face, shoulder, toe, back, inside and outside edges. Cross-bat shots distinguish top and bottom edges.
- The contact point velocity combines grip velocity with angular velocity crossed with the offset from the grip. The normal impulse accounts for effective mass and restitution. A friction-limited tangential impulse changes both velocity and spin. [Fielding](src/field.ts) tests the resulting flight against the boundary and interception times. A well-timed drive can still fall short or be caught.
- The match records the swing and impact for [the skeleton](src/rig.ts), [batting motion](src/battingMotion.ts), sound, ball flight, slow motion and [UltraEdge](src/reviewScene.ts). Earlier saved reviews retain a fallback bat pose.

## Performance

The match prepares audio and the timing display before the first input. The marker moves with a compositor transform. The broadcast camera reuses the distant shadow map during deliveries, staggers the other shadow passes and avoids resizing the render buffer during the ball's approach.

The following measurements used offline Chrome on Intel UHD graphics at a 1280 × 720 viewport with a 700 px match buffer. Each run allowed eight seconds for setup and measured rendered frames while the meter was active on two deliveries. These samples exclude page load, the outfield chase and replays.

| Measurement | [Phase 2](phase2-evidence/warmed.json) | [Phase 3](phase3-evidence/warmed.json) |
| --- | ---: | ---: |
| Longest first-delivery frame | 482.2 ms | 50.1 ms |
| Median frame | 16.7 ms | 16.7 ms |
| 95th percentile | 49.9 ms | 16.9 ms |
| Intervals over 20 ms | 23 of 169 | 3 of 220 |

Run `node phase3-evidence/profile.mjs` from the project root after a build to write a new local report to `phase3-evidence/latest.json`. The other JSON traces are diagnostic runs from tuning. Timing varies with shader compilation, browser scheduling, graphics hardware and system load. This targets 60 FPS and still has occasional dropped frames. The video uses a stepped clock for inspection and is separate from the performance measurement.

## Verification and limits

Run `npm.cmd test` and `npm.cmd run build`. Tests cover a 70 m/s pass between frames, a rotating blade striking a stationary ball, near misses differing by 0.2 mm, edges, momentum and spin, saved replay reconstruction and mirrored bat alignment. Browser fixtures explicitly use full power for sixes. On the same seeded first delivery, a slightly early 75% shot hits off centre and bounces before crossing the rope.

This is a calibrated game model. The blade uses a rectangular contact surface, a short interval of constant grip and angular velocities and an effective recoil mass. Incoming spin is estimated from the delivery. After impact the game uses gravity and outfield deceleration. It omits bat flex, seam deformation and aerodynamic drift from outgoing spin. Joint reach and foot planting can limit exact bat alignment on extreme stretches.
