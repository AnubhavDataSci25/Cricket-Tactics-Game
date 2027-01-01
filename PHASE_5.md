# Phase 5 · Ball aerodynamics

[Play offline](dist/index.html) · [See the pitch report](phase5-evidence/flight.png) · [Inspect the frame times](phase5-evidence/latest.json)

## Try the new movement

1. Bowl first and select a fast bowler. Target a good length and compare **Inswing** with **Outswing**. Press Space to begin the approach and again to time release.
2. Open **Pitch report** after each ball. The blue dashes follow the release line. The green path shows the actual flight, gold marks the bounce and red shows the ball at the batter. The movement figures use the batter’s off and leg sides. Spin is given at release and immediately after the bounce.
3. Switch to a spinner. Compare **Top spin** and **Flipper** at the same length, then **Off spin** and **Leg break** on a dry pitch. A green pitch gives a seam bowler more deviation.
4. For reverse swing, try a fast bowler late in a ten-over innings. The change of direction depends on both ball wear and speed. The new innings resets ball wear and retains pitch wear.

## What the simulation does

[Air and impact forces](src/aerodynamics.ts) use a 156 g ball, 36 mm radius, gravity of 9.81 m/s² and a default air density of 1.20 kg/m³. Drag opposes motion and increases with the square of speed. The Magnus force acts across the spin axis and velocity. The seam rotates with the damped spin vector. Its orientation determines the lateral force, which changes with speed and surface wear. At bounce the model applies a normal restitution impulse and tangential friction, then updates both velocity and spin.

[Delivery and shot trajectories](src/physics.ts) advance in 1/120 second ticks using midpoint integration with up to eight substeps. Each delivery is solved for the selected length. A manually placed marker also sets the intended lateral landing point, subject to release error. The pitch changes with local wear, moisture, hardness, grass and friction. A struck ball uses the velocity and spin from the bat collision. Defenders, catch windows, rope crossings, replays and the distance counter sample the resulting curve. After landing, the ball rolls in the direction it was travelling with constant deceleration.

The coefficients are gameplay estimates. Ball age uses legal deliveries, with wear accelerated to fit short matches. The game assumes still air and averages out the seam force after a bounce or bat impact. Fielder return throws retain the previous animation model. Bat speed and outfield resistance were retuned so strong shots can still reach the rope with drag enabled.

## Performance and checks

The intended flight is prepared while aiming. Timed inputs determine the final release. The simulation caches trajectory samples and commonly queried depths for each active ball. Saves store launch conditions, allowing a review to rebuild the flight once. Older saves can still use their original curves. Catch tests reuse samples across defenders.

Run `npm.cmd test` and `npm.cmd run build`. The [physics tests](src/aerodynamics.test.ts) cover vacuum motion, drag and density, lift, swing reversal, spin, pitch response, seam continuity, save restoration and curved shots. Run `node phase5-evidence/report.mjs` for an offline screenshot with a controlled clock.

Run `node phase5-evidence/profile.mjs` separately for real-time playback. Offline Chrome on Intel UHD graphics at 1280 × 720 with a 700 px wide match buffer recorded 267 intervals across Fast and Sling deliveries. Median frame time was 16.7 ms, the 95th percentile was 16.9 ms, and one interval exceeded 20 ms at 33.1 ms. This measures the meter, approach, release and ball flight. It does not establish a 60 FPS lock during loading, chases or replays, or on other devices.
