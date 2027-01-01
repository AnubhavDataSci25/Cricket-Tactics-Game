# Performance baseline and budget

[Audit](REALISM_AUDIT.md) · [Raw observations](audit-evidence/profile.json) · [Roadmap](REALISM_IMPLEMENTATION_ROADMAP.md)

**Conclusion.** A 60 Hz target allows 16.67 ms per frame. This build often delivered work on successive refreshes but did not sustain that cadence. Aim first to reduce long transitions and near-player submissions. Adding skeletal detail without replacing rigid draw calls could make this worse.

## Measured baseline

One offline headless Chrome 159.0.8154.113 session, Windows, WebGL 2 via ANGLE on Intel UHD Graphics (0x8A56, Direct3D11), antialiasing on. Viewport 1280 × 720 at DPR 1. The initial **scene** measured 700 × 360 CSS pixels. The panel changes height during play. The GPU did not render the match at full viewport resolution.

After loading the existing `dist/index.html` and warming the scene, Chrome DevTools Protocol performance counters and a page-local WebGL probe recorded 22.09 s of wall time. The probe counted the four standard array/element draw entry points including instanced draws on the match canvas. It counted submitted triangle primitives with instance multiplicity across passes. It grouped nonempty submissions by animation frame, reading the adjacent UI mode. A fresh default two-over game, day preset and Loft were used. The controlled random source returned 0.3. Two scheduled batting taps landed about 1,557 and 1,576 ms after start. Nothing was added to the app.

| UI bucket | Nonempty frames | Adjacent intervals | Median / p95 interval | Worst | Intervals over 20 ms | Median / p95 draws | Median / p95 triangles |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Delivery | 185 | 183 | 16.7 / 33.4 ms | 150 ms | 42 | 1,317 / 1,334 | 472,382 / 577,084 |
| Field | 154 | 153 | 16.7 / 33.3 ms | 66.6 ms | 15 | 262 / 681 | 185,452 / 305,066 |
| Highlight | 156 | 155 | 16.7 / 33.2 ms | 2,082.4 ms | 8 | 171 / 891 | 183,594 / 522,034 |
| Other / ready | 130 | 128 | 18.1 / 116.7 ms | 1,898.9 ms | 63 | 330 / 1,321 | 228,128 / 473,118 |

**Interpretation limits.** Counts cover 625 frames. For each interval, both observations must be adjacent and in the same bucket. Percentiles are nearest rank. UI state can change between drawing and sampling. Other includes idle throttling and transitions. Calls include shadows, probes and render targets. Counts are neither visible polygon counts nor GPU-completion times. This short run includes observer overhead and cold paths. The 2.08 s highlight gap and 1.90 s other gap warrant a trace. Neither can be attributed to shader compilation, GC or a particular subsystem from this sample alone.

- Drawing buffer widths varied from 700 to 434 pixels. 67 of 185 delivery samples were at 434 pixels. The minimum linear scale of 0.62 gives about 38% of full pixel area. The median alone hides quality changes and dropped refreshes.
- CDP reported deltas of 14.92 s task time, 13.67 s script time, 219 ms layout and 49 ms style recalculation. These categories overlap. Do not sum them or treat them as GPU cost.
- Used JS heap rose from 20.73 to 32.44 MB, with 366 additional DOM nodes in the sample. No forced collection or repeated teardown was performed, so this does not prove a leak. GPU memory was not measured.
- The existing single-file HTML is 13,304,697 bytes, or 9,346,608 bytes when gzip-compressed locally. Source JPEGs total 6,691,099 bytes, MP3s 1,545,352, the head GLB 404,976 and motion JSON 47,393. These totals exclude decoded GPU/audio memory. The [sample clip](audit-evidence/delivery.mp4) uses a separate, stepped clock at 10 samples/s and must never serve as an FPS benchmark.

## Existing controls and risks

[ground.ts](src/ground.ts) paces active draws toward 60 Hz, throttles some idle work to roughly 115 ms intervals and caps input DPR at the minimum of device DPR, 1.45 and `1440 / CSS width`. An exponential average changes scale every 22 eligible samples in steps of −0.15 above 19 ms or +0.04 below 16.85 ms. Intervals ≥96 ms are excluded. A sustained stall can escape this controller. Measure stalls separately.

The scene caches the stadium during stationary deliveries, refreshes it after about 300 ms, uses a 64-pixel cube probe, two cached 128-size PMREM presets, three 768² shadow cascades and a small portrait background. Lower scale can skip alternate shadow updates, with exceptions for chasing and idle. The renderer disposes many owned objects, but repeated mount, lost context, late GLB completion and shared material reuse still need a soak test. A separate review renderer can temporarily overlap the match renderer.

[player.ts](src/player.ts) supplies four instanced far-body pools. Near thresholds are 38 m for batters, 21 m for the bowler and 12 m for other fielders. The full pose is still computed before proxy selection. Rendering a bat, dozens of fingers, shirt parts and repeated shadow passes separately makes character batching a better first experiment than more screen-resolution cuts.

## Proposed budgets, not measurements

| Resource | Initial target | Decision rule |
| --- | --- | --- |
| Live frame pacing | 16.67 ms target. Median near one refresh, p95 ≤18 ms and p99 ≤33.4 ms at 60 Hz in warm gameplay | Report actual distribution, frames over 50 ms and longest stall separately. Averages cannot certify a lock. |
| Main thread | ≤10 ms p95 per active frame, including ≤1.5 ms rules/physics, ≤2.5 ms character evaluation, ≤4 ms scene and submission, ≤2 ms UI/audio | Profile at least two hero characters, keeper and full field. Preserve fixed simulation and input processing when visual work is reduced. |
| GPU | ≤13 ms p95 including shadows and compositing | Measure asynchronously where supported. CPU and GPU overlap. Use a frame trace if disjoint timers are unavailable. |
| Geometry | First milestone ≤700 p95 submitted draws on delivery and ≤600k submitted triangles for typical live views | Compare the same camera, passes and resolution. Merge near kit pieces and use a shared atlas before adding details. |
| Asset growth | Phase 1 trial ≤3 MB additional compressed transfer, ≤32 MB additional estimated resident GPU resources | Record buffer sizes, decoded mips and peak target allocations. Preserve offline load. Revisit with measurements. |
| Stability | No recurring context loss, repeated audio, or growing live renderers, mixers and textures over ten new-match/review cycles | Capture heap after equivalent idle/GC points and count owned resources after teardown. |

### Forecast by change

These are planning allowances to test in isolation, with no claim of measured speedup. They overlap and must fit the total frame budget.

- Reserve 1–2.5 ms CPU for near-actor blending and IK. Evaluate far actors at reduced rates, interpolate visible pose and preserve exact ball sockets. Skinned geometry may reduce draw calls while increasing vertex work in all shadow passes.
- Reserve 0.3–1.2 ms CPU for one moving ball, bounded collision subdivisions and event recording. Measure grazing-edge worst cases and avoid per-step allocations.
- Reserve 1–3 ms GPU for combined premium shadows, denser grass, mist and post-processing experiments. A fourth equal-size cascade adds one third more shadow-map texels before filtering. Doubling map width and height quadruples texels.
- Retain compact snapshots. A hypothetical uncompressed 10 s buffer of 13 actors × 65 bones × 7 float32 values × 60 samples/s is about 14.2 MB before events. Prefer sparse keyframes plus deterministic resampling.

### Candidate quality presets

| Preset | Character and shadow plan | Environment and resolution |
| --- | --- | --- |
| Low | Two priority rigs, proxy remainder, reduced shadow range and projected contacts | 0.62–0.85 scale, small textures, minimal particles, no volumetric cones or dynamic probe refresh |
| Medium | Near rigs plus active receiver, two cascades, staggered far updates | 0.75–1.0 scale, normal maps, cached lighting, moderate crowd and dust |
| High | Additional near rigs, three cascades, precise active-player shadows | Full allowed scale, richer materials, bounded mist, selective glow and replay-only focus effects |

Use hysteresis and a cooldown. Degrade optional passes before losing the ball marker, kit readability, crease lines or input responsiveness. Do not change physics, AI or review evidence by tier. These presets do not exist in the current UI.

## Retest protocol for every approved phase

1. Pin build, scenario, camera, viewport, DPR, seed, driver and power mode. Separate cold start, first event, warm play and teardown. Repeat three 60 s runs on integrated and discrete desktop GPUs and two real phone classes. Include portrait, landscape, focus view, day and night.
2. Capture timestamped frame intervals, CPU stacks, heap, long tasks, WebGL calls and per-pass GPU timings where available. Compare a run without probes. Mark first shadow draw, first new material, audio unlock, replays, DRS entry, context restoration and victory.
3. Exercise 30, 60 and 120 Hz presentation schedules against the same input timestamps. Compare simulation logs independently of performance. Reject any unapproved changes to score, dismissals, targeting or review outcomes.
4. Save matching before/after stills and motion clips, include actual buffer sizes and worst frames, and stop for review. Investigate any warm p95 regression above 10% at matched quality even when a single average looks acceptable.
