# Phase 8 · Dynamic shadows

Open `dist/index.html` in Chrome. Try the three camera angles and switch between day and night. The shadow system follows the match lighting automatically.

[Day](phase8-evidence/day.png) · [Night](phase8-evidence/night.png) · [Side](phase8-evidence/side.png) · [Bowler release](phase8-evidence/release.png) · [Outfield chase](phase8-evidence/chase.png) · [Projected fallback](phase8-evidence/lite-day.png)

## What changes during play

- The delivery camera uses three directional depth maps at 1024, 768 and 384 pixels. Splits at 16, 44 and 128 metres concentrate detail around the players. Camera positions snap to shadow texels. Depth bias and normal bias follow texel size. The soft PCF filter estimates blocker separation to vary the edge width.
- The bat, skinned players, posts and flying bails cast shadows. The two broadcast cascades covering the action take turns updating. Close cuts refresh all three. The ground gets a separate baked mask from the stand roofs and floodlight pylons for each preset. The mask approximates the shape of the stadium without drawing every seat into each depth map.
- Ground contact darkens below planted boots and diving bodies. The ball projects onto the turf along the main light ray, with a wider, fainter shadow as it climbs. The physical centre drives the projection before the chase camera enlarges the visible ball. When the projected point passes outside the ground, the existing tracking ring remains the location cue.
- During a chase, joint-driven projected silhouettes replace depth passes. The same fallback is available on constrained devices. It sacrifices detailed self-shadowing for lower rendering cost. The engine can lower render resolution under sustained load. These choices leave match physics and scoring unchanged.
- The renderer uploads scan textures before a close view needs them, warms the dust shader and reuses graphics buffers when the running controls appear.

## Performance check

Tested offline in Chrome 159 on Intel UHD Graphics, a 1280 × 720 viewport and a 700-pixel-wide game buffer. The profile measures intervals between frames with WebGL draw submissions. It excludes loading and idle menus. These are short single-delivery samples, not a continuous frame-rate guarantee.

| Preset | Chase average | 95th percentile | Slowest chase interval | Slowest delivery interval |
| --- | ---: | ---: | ---: | ---: |
| [Day](phase8-evidence/latest.json) | 59.6 FPS | 17.0 ms | 33.2 ms | 33.4 ms |
| [Night](phase8-evidence/night.json) | 60.0 FPS | 17.0 ms | 17.2 ms | 33.5 ms |

One daytime chase frame and one frame early in each delivery missed the 60 Hz refresh. A strict 60 FPS lock remains unverified. Hardware, resolution and browser load affect frame timing.

## Reproduce

Run each profile independently from the project root. The scripts use local Chrome and the offline build. The optional `--lite` flag forces the projected fallback in a temporary browser context.

```powershell
npm.cmd run build
npm.cmd test -- --maxWorkers=2
node phase8-evidence/capture.mjs
node phase8-evidence/capture.mjs --lite
node phase8-evidence/profile.mjs
node phase8-evidence/profile.mjs --night
node phase8-evidence/profile.mjs --trace
```
