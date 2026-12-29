# Stellar Abyss — Mobile Performance Diagnostics V6.1.4.18

## Scope and limits

This change adds opt-in profiling and independent visual A/B switches. It does not change the normal quality defaults, gameplay cadence, enemy count, projectile count, or simulation timing. The existing audit at `docs/PERFORMANCE-AUDIT-V6.1.4.16.md` remains the historical development baseline. Its measurements were desktop-host/headless, not a physical phone.

## What is measured

Open the game with `?perf`. The menu and gameplay expose a read-only browser API:

```js
window.__STELLAR_PERF_DIAGNOSTICS__.snapshot()
window.__STELLAR_PERF_DIAGNOSTICS__.exportJson()
window.__STELLAR_PERF_DIAGNOSTICS__.download()
```

The JSON contains bounded frame-time samples and p50/p95/p99, mean frame time and derived average FPS; canvas render dimensions, DPR and Babylon hardware scaling; backend and quality profile; sampled active/total meshes, draw calls, triangles, material and texture counts; visual effects and projectile counts/pool telemetry; navigation and script resource timing; boot marks; available JS heap figures; and captured runtime errors. Scene counters update twice per second, outside the DOM. Frame times are recorded in memory only while `?perf` is active, with a 3,600-sample ring. Babylon draw-call instrumentation is dynamically imported only in this mode.

Boot marks include `jsEntry`, backend capability/init boundaries, `engineInitStart/End`, scene creation/constructor completion, menu interactivity, first rendered frame, shader/texture scene readiness, and gameplay entry. Resource Timing can report script transfer/decoded byte totals. Browser JavaScript parse/compile time is not separated by the web API used here; use a browser Performance trace for that split.

## Temporary A/B switches

All switches require `?perf`; without it, they have no effect. Values are independent and may be combined:

| URL parameter | Diagnostic condition |
| --- | --- |
| `perfScale=.65` | Lower internal render scale (accepted range `.4`–`1`) |
| `perfGlow=off` | Disable GlowLayer only |
| `perfParticles=.35` | Reduce emitted visual sparks/fragments only (range `.1`–`1`) |
| `perfAtmosphere=simple` | Use two atmosphere integration samples instead of four |

For example: `/?renderer=webgl&perf&perfScale=.65&perfGlow=off&perfParticles=.35&perfAtmosphere=simple`. During a `?perf` run, adaptive mobile resolution changes are held so the A/B render scale stays fixed. The four diagnostic effects are independent; no standard visual profile is persisted or modified.

## Production bundle and root-base check

`node scripts/perf-bundle-report.mjs` runs a production Vite build with `base: '/'` to `dist-local/` and prints an entry/dependency report. The ordinary `npm run build` remains unchanged and uses the project’s existing `/deathstar/` base.

Measured on this checkout:

| Item | Result |
| --- | ---: |
| Rollup transformed modules | 2,269 |
| Entry modules | 1,972 |
| Babylon Core modules in entry graph | 1,908 |
| Babylon Loaders modules in entry graph | 60 |
| Application modules in entry graph | 34 |
| Main JS entry after the diagnostics panel | 6,518,393 bytes decoded; 1,442,471 bytes gzip |
| Additional diagnostic instrumentation chunk | 13,088 bytes decoded; 1,750 bytes gzip |

Dependency module counts identify the dominant graph, but are not byte ownership: Rollup’s original module lengths overlap and are not additive after minification. No claim is made that removing a given package would save the same fraction of the entry. Babylon Loaders registration and broad imports remain candidates for a later isolated bundle analysis. Vite still warns that the main chunk exceeds 500 kB.

Root-base production serving was checked with Vite preview: `/` served the built index and its `/assets/...` JS/CSS URLs were fetched successfully. The prior `dist-local/` contents were retained at `dist-local.before-v61418/` before generating the new output.

## Browser diagnostic run

Production check used Chrome headless, WebGL2, a 390×844 mobile-emulated viewport at DPR 2, with all four A/B switches enabled together. The fresh browser context/cache state was not controlled as a cold-versus-warm benchmark. The diagnostic page loaded, exposed the export API, recognized all four settings, and reported no page or console errors.

| Measure | Observed |
| --- | ---: |
| JS entry transfer / decoded | 1.442 MB / 6.516 MB |
| Menu interactive from navigation start | about 1.38 s |
| Game constructor complete | about 1.42 s |
| First frame | about 1.49 s |
| Scene ready (textures/material readiness callback) | about 1.87 s |
| Internal buffer | 484×1,047, DPR 2; hardware scaling 0.806 |
| Frame sample | 76 frames, about 1.5 s |
| Mean frame / derived mean FPS | 19.65 ms / 50.9 FPS |
| p50 / p95 / p99 | 16.7 / 18.1 / 245.1 ms |
| Menu scene | 35 active meshes, 1,488 total meshes, 800 active-mesh triangles, 35 draw calls, 60 materials, 12 textures |
| JS heap (Chrome-only API) | about 191 MB used; desktop-host emulation, not phone memory |

The p99 includes an initialization stall and this short sample is not a sustained gameplay benchmark. The browser run is a desktop Chrome process emulating mobile dimensions/touch; it is not evidence of physical-device FPS, thermal behavior, mobile GPU memory, WebGPU performance, or combat performance. WebGPU was not exercised by this smoke check. The scene counters above describe the menu, not active combat.

## Reproducing a physical-phone A/B run

1. Build the root-base local production output: `node scripts/perf-bundle-report.mjs`.
2. Serve it on the development computer’s LAN interface: `npm run preview -- --host 0.0.0.0 --port 5180 --outDir dist-local`.
3. On the phone, open `http://<computer-LAN-IP>:5180/?renderer=webgl&perf`. Keep the same device, browser, orientation, power mode, network, and route for each run. Record phone model, OS/browser versions, and ambient/thermal state.
4. Repeat separately with one switch per run: `&perfScale=.65`, `&perfGlow=off`, `&perfParticles=.35`, or `&perfAtmosphere=simple`. Do not combine switches for attribution. Keep `?perf` present.
5. After menu warmup, play the same combat route for at least 60 seconds; export JSON from the browser console using `window.__STELLAR_PERF_DIAGNOSTICS__.download()`. Compare frame-time percentiles, internal resolution, draw calls, active meshes, and projectile/effect occupancy. Repeat a baseline run between variants to detect thermal drift.

The `0.0.0.0` server is intended for a trusted local network only. The snapshot is generated locally and does not upload data.

## Mobile diagnostics panel

With `?perf`, the page adds a compact touch panel. **INICIAR MEDIÇÃO** clears only frame-time samples and starts elapsed collection; boot marks and captured errors remain in the JSON. The status line refreshes twice per second with average FPS, internal resolution, elapsed collection time, and sample count. **EXPORTAR JSON** uses the existing download API. **EXIBIR JSON PARA CÓPIA** selects a read-only JSON text area for manual copy on Safari/iOS when a download from HTTP is unavailable. The panel is not inserted without `?perf`. The existing `window.__STELLAR_PERF_DIAGNOSTICS__` methods remain available, with `startMeasurement()` added.

## Findings and next steps

**Confirmed:** the minified entry is about 6.52 MB decoded / 1.44 MB gzip; synchronous menu scene construction is around one second in the measured production-emulated run; the app builds 2,269 transformed modules, dominated by Babylon Core; and the browser diagnostic A/B controls work independently.

**Still unverified:** physical-mobile cold and warm startup, mobile CPU/GPU frame pacing in combat, shader compile cost split from scene readiness, mobile memory pressure, WebGPU on phone, effect-specific sustained FPS gains, and repeated region/ship/restart memory growth. The measured run does not establish a 30 FPS mobile target.

Recommended incremental optimization sequence:

1. Collect cold and warm traces on representative iOS and Android phones with this build before changing defaults.
2. Use the A/B switches one at a time in the same combat route to rank render GPU cost.
3. Use the generated bundle report plus a sourcemap or visualizer workflow in a separate analysis build to attribute minified bytes accurately; then test whether loader/lab/debug imports can be deferred without breaking shader chunks or offline behavior.
4. If boot trace confirms scene construction dominates, split only nonessential menu/world setup into measured yield points; retain one Babylon scene/canvas and verify first playable time.
5. Only after physical-device evidence, tune mobile defaults. Keep enemy, projectile and simulation rates unchanged.

No universe change or triangle-artifact investigation was performed. No commit, push, merge, or deploy was performed.
