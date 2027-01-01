# Phase 7 · Materials and lighting

Open `dist/index.html` in Chrome. The game loads the bundled scans, procedural surfaces and lighting offline.

- In a batting innings, select **Player close-up** and switch between **Day match** and **Night match**. Check the reflection along the helmet rim, the steel grille and the fabric across the sleeves.
- In a bowling innings, choose **Action preview → Freeze release → Inspect seam**. This camera follows the selected delivery's release orientation. Switch the lighting to compare cream stitches on red leather and dark stitches on white leather. **Show bowler** returns to the same frozen pose.
- Use **Back to pitch** to return to the normal camera. In a review the ball keeps the match colour and spin.

[Day](phase7-evidence/day.png) · [Night](phase7-evidence/night.png) · [Day portrait](phase7-evidence/helmet.png) · [Night portrait](phase7-evidence/helmet-night.png) · [Red ball](phase7-evidence/seam.png) · [White ball](phase7-evidence/white-ball.png)

## Rendering

`src/surfaceMaps.ts` generates repeatable texture tiles from seeded height fields. Colour is sRGB. Tangent normals and the packed occlusion, roughness and metalness channels are data. The grass and soil use the bundled ground scans and the pitch samples its maps at the parallax-adjusted UV. The jersey print stays unique to each player. Steel, rubber, leather, cotton, willow, pale stump wood and the other finishes share their tiles across the squad. The renderer selects the available anisotropy limit and uses mipmaps.

`src/lightmaps.ts` uses the stadium section layout to approximate static indirect irradiance over the outfield and strip. Both daylight and floodlight textures are calculated at ground setup. Moving player shadows and direct lights remain dynamic. The procedural HDR sky is filtered for image-based lighting. The helmet adds a local Fresnel reflection. The local reflection refreshes between deliveries when the lighting changes. ACES tone mapping and sRGB output are applied in both match and review renderers.

`src/textures.ts` builds six raised rows of stitches in one indexed mesh. Distant live views skip that mesh. The seam follows the existing ball rotation. These are visual changes to the ball and leave its physical radius and collision model intact.

## Reproduce

Run from the project root with dependencies installed and Chrome available.

```powershell
npm.cmd run build
npm.cmd test -- --maxWorkers=2
node phase7-evidence/capture.mjs
node phase7-evidence/capture.mjs --bowler
node phase7-evidence/profile.mjs
```

The profile samples rendered frames during a scripted live chase in offline Chrome at a 1280 × 720 browser viewport. [Local report](phase7-evidence/latest.json) includes the graphics adapter, drawing buffer width, frame intervals, draw counts and timings. Run it separately from other tests. The sample excludes startup, close-ups and reviews. Performance varies with hardware, viewport size and browser load.
