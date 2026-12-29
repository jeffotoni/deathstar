# Stellar Abyss — Full Performance Audit V6.1.4.16 (read only)

Audit date: 2026-12-28. This audit made no product-code, asset, gameplay, or Build ID changes. The working tree already contained local changes; measurements describe that checkout. Its actual Build ID is **V6.1.4.17**, not .16.

## Executive finding

The largest proven startup cost is synchronous scene construction on the main thread. In Chrome headless development runs, `new Game(...)` took 1.04–1.10 s; the menu became interactive in 2.13–2.28 s from navigation start. Gameplay entered `playing` in 8.07–8.40 s, including the mission intro. These figures are desktop-host/headless, not mobile-phone results.

The production build’s main JS is **6,508,840 bytes (6.21 MiB; about 6.51 MB decimal)** and **1,439,460 bytes gzip**. Production runtime timings were not collected: this checkout builds with base `/deathstar/`, while local `vite preview` returns the root document for `/deathstar/assets/...` instead of serving the file. The preview therefore never booted the game. No dev-versus-production performance conclusion is valid yet.

## Method and measured data

Chrome headless, same host and browser binary, Vite dev on 5173, 1440×900 desktop viewport and emulated 390×844 mobile at DPR 3. Both WebGL2 and WebGPU were selected explicitly. Dev instrumentation wrapped construction of `Game`, waited for first rendered scene, clicked the real start button, and sampled engine FPS/frame time for six seconds. No combat input was applied during that FPS window. The runner used `networkidle`, which includes development-server module requests and is not a cold mobile download.

| Mode | Backend | Menu interactive | Gameplay playing | Game ctor | First scene | FPS after warm-up | Engine frame time | Internal resolution |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Dev desktop | WebGL2 | 2.282 s | 8.402 s | 1.089 s | 1.470 s | 60.01 | 16.4 ms | 1440×900 |
| Dev desktop | WebGPU | 2.221 s | 8.240 s | 1.104 s | 1.421 s | 60.06 | 16.3 ms | 1440×900 |
| Dev mobile emulated | WebGL2 | 2.127 s | 8.068 s | 1.039 s | 1.334 s | 60.04 | 16.6 ms | 744×1611 |
| Dev mobile emulated | WebGPU | 2.306 s | 8.328 s | 1.057 s | 1.366 s | 60.01 | 16.7 ms | 744×1611 |

The emulated internal buffer was 1,198,584 pixels, near the configured 1.2 MP mobile cap. This is not equivalent to a phone GPU/CPU. Headless FPS is capped around 60 and does not measure device performance. A 6-second FPS sample cannot establish p95/p99 frame pacing or long-run stability. No percentiles are claimed.

Scene snapshot, after gameplay began in these runs: 1,507 total meshes, 65 materials, 12 textures, 516,318 triangles across enabled meshes. Active mesh count varied by context: 164 desktop and 68 emulated mobile. Those active counts are from a debug/browser setup and should be treated as diagnostic, not a retail benchmark. Babylon draw-call counters and GPU memory were not exposed by this run. No reliable CPU/GPU memory values were collected.

Performance navigation and gameplay timing included initial asset requests. Per-run resource entries totaled 250 requests and 13,304,915 decoded bytes in dev, including Vite module traffic. This is not wire transfer size and must not be compared directly to bundle gzip. Cache was not explicitly cleared, so cold/warm classification is **not available**. Browser timing showed navigation DCL 233–316 ms, load event 1.58–1.76 s; that excludes/does not isolate all Babylon compilation and scene work. `Game` construction accounts for about 1.0–1.1 s and first rendered scene followed around 1.33–1.47 s in these runs.

## Bundle, imports and assets

Production output inventory (`dist`): 2,268 modules transformed; one main JS chunk 6.509 MB / 1.439 MB gzip; CSS 185.6 KB / 33.2 KB gzip; remaining JS chunks include dynamic Babylon shader/material modules mostly below 12 KB each. Vite emits its >500 KB chunk warning. There is no source-map bundle analyzer or Rollup visualizer in the project, so exact byte ownership inside the minified main chunk cannot be attributed from current evidence.

Babylon dependencies are `@babylonjs/core` and `@babylonjs/loaders`. Source uses broad root imports in Engine, Game, PlayerShip, SpaceEnvironment, AssetManager and gameplay systems; explicit deep imports exist for BackgroundMaterial and EquiRectangularCubeTexture. The glTF loader is registered in `AssetManager.ts`, while `loadModel()` is not part of the observed startup path. Babylon tree-shakes modules into a single large entry; whether loader registration or particular feature modules account for material bytes requires a bundle analyzer build.

Largest local public assets (disk sizes):

| Asset | Size | Dimensions/format |
|---|---:|---|
| English logo | 1.74 MB | PNG 1536×1024 RGBA |
| Menu background | 1.69 MB | PNG 1672×941 RGB |
| Portuguese logo | 1.56 MB | PNG 1536×1024 RGBA |
| Vesta albedo | 1.34 MB | PNG 2048×1024 RGB |
| Khoros albedo | 1.18 MB | PNG 2048×1024 RGB |
| Náris albedo | 0.80 MB | PNG 2048×1024 RGB |
| Joy menu art | 0.67 MB | PNG 595×535 RGBA |
| Fran menu art | 0.54 MB | PNG 489×531 RGBA |
| Deep-space panorama | 0.37 MB | PNG 2048×1024 RGB |

The menu uses local logo/background and ship presentation images; planet/panorama textures are used by the environment. Network entry records showed 250 resources because dev modules are individually served. No exact startup asset subset or decode/texture-upload time was isolated. Evidence of startup texture availability: `SpaceEnvironment` creates planetary textures and panorama while constructing its world; these contribute to the synchronous scene path.

## Render and scene cost

GlowLayer is instantiated unconditionally in `Game.ts`; touch viewports select ratio .28/kernel 16/intensity .38, desktop .45/32/.55. No A/B timing that isolates GlowLayer, atmosphere, planets, particles or post-process was performed. The render loop is one `runRenderLoop` in the constructor. Existing adaptive scaling observes FPS only on touch viewports and changes hardware scaling after sustained windows; no new code was introduced by this audit.

The measured enabled mesh triangle total is 516,318 in the tested initial play state. A draw-call count, overdraw estimate, shader compile duration per material, and GPU memory measurement are unavailable. Shader first-use is included in first render but not split out. Planet and atmosphere contribution remains an unverified hypothesis without controlled subsystem toggles and GPU timings.

## Lifecycle and memory

Evidence from existing code: regional resources are prepared when lifecycle enters PREPARING (`SpaceEnvironment.ts` around 1032–1036), and unloaded regions call `disposeRegion`. Previous local atmosphere diagnostics (V6.1.4.13) observed one retained `lost-frontier-galaxy material` per repeated region load/unload; this is a known candidate leak, not re-measured in this read-only audit. Region registration and initial object population are not all deferred: baseline mesh total is 1,507 after starting gameplay.

Ship selection replaces the current PlayerShip root via `Game.selectShip` / `replacePlayerShip`; no repeated-switch memory trace was collected here. Mission restart calls `start()` and resets gameplay state. One `runRenderLoop` call was found in `Game` construction. Resize listeners are registered once in that constructor; observer disposal on game destruction could not be verified because Game has no exercised teardown path in the benchmark. No heap snapshots, GPU resource counters, repeated restart test, or mobile memory-pressure run were performed.

## Bottlenecks confirmed vs hypotheses

**Confirmed:** synchronous `Game` construction is about one second in measured dev runs; 6.51 MB JS entry is large; many assets are large PNGs; initial scene contains 1,507 meshes and ~516k enabled triangles; no production comparison or mobile-device result exists; dev module traffic inflates resource count.

**Not verified:** mobile CPU/GPU throughput, shader compile time as a separate phase, cold-cache minutes-long load, memory growth during extended combat, glow/atmosphere subsystem share, loader inclusion’s byte cost, texture decode/upload stalls, and whether 30 FPS is sustained on any real phone. These require device and isolated instrumentation.

## Prioritized recommendations (not implemented)

| Priority | Recommendation | Expected impact | Effort | Risk |
|---|---|---|---|---|
| 1 | Add a production bundle analyzer report and inspect Babylon import graph; consider feature-level dynamic chunks for labs/debug and unused loader registration. | High on download/parse if removable bytes are found | Medium | Medium (WebGPU shader modules and labs can be broken by chunk boundaries) |
| 2 | Split boot into essential menu/engine and deferred gameplay/world work, yielding between measured phases; show real phase progress. | High on menu responsiveness and long-task blocking | High | High (scene ownership/order, first mission latency) |
| 3 | Audit menu image payloads and texture decode/resize; use responsive/compressed variants and defer full-resolution planet maps until needed. | Medium–high mobile transfer/memory | Medium | Medium (art fidelity/platform support) |
| 4 | Instrument per-frame long tasks, draw calls and GPU timings with Babylon instrumentation; run controlled GlowLayer/atmosphere/particle A/B. | High diagnostic value; performance impact unknown | Medium | Low–medium |
| 5 | Trace repeated ship switches/restarts/sector transitions with heap snapshots and scene resource counters; fix retained galaxy material only after reproducing current behavior. | Medium memory stability | Medium | Medium (shared resource disposal) |
| 6 | Benchmark production on physical phones at fixed 30 FPS target and thermally warmed 10-minute route. | Required to validate goal | Medium | Low |

Suggested sequence: establish production analyzer and repeatable benchmark; reduce parse/transfer cost; make boot incremental; instrument render costs; then tune quality profiles against real devices. Do not infer a mobile target from emulation.

## Reproduction and mobile procedure

Development: `npm run dev -- --port 5173` then `http://127.0.0.1:5173/?renderer=webgl` (repeat `renderer=webgpu` if supported). Production currently builds with `/deathstar/`; preview needs a server that maps that prefix to `dist/` before it can be measured. For each run use same phone/browser/backend, clear site cache/storage for cold run, record browser Performance trace from navigation through menu and start, then repeat once warm. Record model/OS, browser version, viewport, DPR, backend, network, battery/thermal state. Capture at least 60 s idle and 10 min combat/exploration; report frame-time p50/p95/p99 from raw frame samples, not average FPS alone. Record internal canvas dimensions, mesh/draw counts, textures/materials and available memory. Desktop and emulated mobile should be reported in separate rows.

## Evidence and source locations

- Build size: `dist/assets/index-Dw-nwz26.js`; config `vite.config.ts:3–6`.
- Entry and boot phases: `src/main.ts:7–16`.
- Engine selection and scaling: `src/core/Engine.ts:1–75`.
- Synchronous Game setup, GlowLayer, world and managers: `src/core/Game.ts:76–90`; first loop: around line 224.
- Scene counters in existing debug HUD: `src/core/Game.ts` around lines 540–550.
- Regional preparation/unload: `src/world/SpaceEnvironment.ts:484–500, 1032–1042`.
- Planet textures/clouds: `src/world/SpaceEnvironment.ts` around 330–370 and 850–930.
- Asset loader registration: `src/core/AssetManager.ts:1–3, 140–147`.
- Raw benchmark results were collected locally in temporary files and are not committed as project artifacts; tables above preserve the extracted measurements.

No code or Build ID was altered for this audit. No commit, push, merge, or deploy was performed. The triangle artifact was not investigated.
