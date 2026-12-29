# STELLAR ABYSS / Echoes of Exile

[Português (Brasil)](README-PT_BR.md)

![Stellar Abyss gameplay screenshot](deathstar.jpeg)

Stellar Abyss: Echoes of Exile is an original Babylon.js space-combat prototype built with TypeScript and Vite. It is one web application with a playable mission flow: launch, integrated training, combat waves, progression, the Obelisk capital-ship encounter, victory, defeat, pause, restart, desktop and touch controls, four ships, one 3D visual profile, localized UI, and procedural audio.

## Story

One thousand years before the known stellar empires, the Order of the Threshold erased its routes and vanished beyond mapped space. Darian, its last exiled navigator, follows a signal into the Náris Belt, where an unnamed military force guards the only passage home. A reconnaissance flight becomes a battle against escalating squadrons and the Obelisk, a capital ship emerging from the Stellar Abyss. Darian must master the ship, unlock weapons, and dismantle the Obelisk subsystem by subsystem.

The universe, ships, environment, music, and sound design are original and procedural. No protected ships, characters, logos, music, or effects from existing franchises are used.

## Confirmed links and media

- Repository: [github.com/jeffotoni/deathstar](https://github.com/jeffotoni/deathstar)
- Published build: [jeffotoni.github.io/deathstar](https://jeffotoni.github.io/deathstar/)
- Distribution destinations identified for the project: [itch.io](https://itch.io/) and [PixelPunk Studio](https://pixelpunk.studio/). No specific public Stellar Abyss page on either service is confirmed here.
- Trailer: no public trailer URL is confirmed in the repository.
- Screenshot: [deathstar.jpeg](deathstar.jpeg). Temporary smoke captures are outside the repository and are not release screenshots.

## Ships and visual profiles

| Selection | Description |
| --- | --- |
| Arthur Comet | Original mission ship |
| Gael Ray | Original mission ship |
| Joy | Robust wide-wing explorer with blue and amber details |
| Fran | Long aerodynamic ship with cyan and teal details |

Selections persist in the browser. They can be changed during a mission without restarting or restoring health, shield, score, weapons, cooldowns, position, speed, or progression; the swap is visual and reuses current gameplay state.

## Integrated training

A non-combat training drone appears ahead of the player during the first mission opening, before the first enemy wave. The existing mission clock/events control the window.

- Desktop: EN “Mouse to steer · Left click to fire”; PT-BR “Mouse para pilotar · Clique esquerdo para atirar”.
- Touch: EN “Joystick to steer · Button to fire”; PT-BR “Joystick para pilotar · Botão para atirar”.
- The first hit uses the normal projectile, hit indicator, and audio, then removes the drone and shows a brief calibration confirmation.
- If ignored, it is removed when the first wave begins.
- It cannot attack, cause collision damage, grant points, count as a kill, or grant rewards.

## Controls

### Desktop

| Input | Action |
| --- | --- |
| Mouse | Steer; distance from center controls turn intensity |
| Arrow keys | Turn and pitch |
| W / S | Increase / reduce cruise speed |
| A / D | Roll |
| Q / E | Strafe |
| Left mouse button or Z (hold) | Laser pulse; continuous fire |
| Right mouse button or X (hold) | Plasma cannon after unlock; continuous fire |
| R | Energy rupture after unlock |
| Left Shift | Hold to boost; existing recharge rules apply |
| Space | Dodge/manoeuvre; existing cooldown and invulnerability apply |
| V | Existing shield action |
| F | Select the most aligned contact |
| Tab | Cycle contacts and capital-ship subsystems |
| Esc | Pause/resume |
| M | Mute/unmute audio |
| N | Cycle Arthur Comet / Gael Ray / Joy / Fran during the mission |
| F3 | Show/hide debug diagnostics |

HELP and pause also expose the available controls. N and T do not restart or pause the mission.

### Mobile and touch

| Control | Action |
| --- | --- |
| Virtual joystick | Pilot on horizontal and vertical axes |
| Fire button | Continuous fire while held |
| Shield button | Existing shield action |
| Boost button | Boost while held, using desktop rules |
| Dodge button | Same action as Space |
| HUD buttons | Pause, audio, HELP, customization, fullscreen |
| Portrait | Discreet rotate-device message during a mission |
| Landscape | Preferred orientation |

Touch uses Pointer Events, pointerId, pointer capture, pointerup, pointercancel, and lostpointercapture. Joystick, fire, and the three action buttons support simultaneous multitouch. States are cleared on pause, HELP, focus loss, orientation change, restart, cancellation, and mission exit. The combat surface prevents accidental scrolling, selection, and gestures. Touch controls are shown for an appropriate touch/mobile mode while mouse and keyboard remain available on hybrid devices.

## Weapons, actions, and unlocks

| System | Current behavior |
| --- | --- |
| Dual laser | Primary fire, available from the beginning |
| Plasma cannon | Secondary fire, unlocked by progression, area damage |
| Energy rupture | High-impact weapon, unlocked later, existing cooldown |
| Shield | Absorbs damage and regenerates after the existing delay |
| Boost | Shift or touch button while held; release/recharge behavior preserved |
| Dodge/manoeuvre | Space or touch button; duration, invulnerability, cooldown, and resources preserved |
| Integrity | Hull does not regenerate; existing collision/combat damage applies |

Progression unlocks weapons through the mission stages. Asteroids and capital-ship subsystems use the existing projectile and collision systems.

For weapon inspection, open the game with `?weaponTest=1` (for example, `http://localhost:5176/?weaponTest=1`). This opt-in mode unlocks Plasma and Energy Rupture from mission start and uses 0.35 s and 1.0 s minimum cooldowns, respectively. Damage, projectile pools, effects, and hardpoints are unchanged. The game has no finite-ammunition mechanic; without the query parameter, normal unlocks and cooldowns apply.

## Mission and boss

The mission progresses through reconnaissance, scout interception, larger patrols, assault fighters, and the Obelisk siege. The capital ship exposes defense turrets, shield generators, ion engines, and a reactor. Victory, defeat, restart, pause, and timers remain controlled by the existing loop. Test Flight advances mission time at 4× without changing movement, damage, weapons, or cooldowns.

## Living universe and cinematic combat

V6.0.2 refines that space into three logical layers: deterministic deep space (stars, localized nebulae and solar light), planetary space (Náris, Khoros, Aurelia, Vesta, rings, atmospheres and moons), and the unchanged combat space. Planet surfaces use coherent seeded geographic fields, controlled Fresnel atmospheres, multi-band rings, matte rocky moons and shared ambient resources. The deep-space dome is continuous and dark by default, with diagnostic flags for isolating `deep`, `planetary`, or `combat` layers and toggling atmospheres. Ambient landmarks are not combat targets and do not change collision or mission progression.

V6.0.3 is being delivered incrementally. Checkpoint A replaces the procedural deep-space backdrop with a local 2:1 original panorama PNG, loaded once through Babylon's `BackgroundMaterial`, while retaining thin-instance stars. Checkpoint B uses a dedicated Náris albedo asset so the pilot planet has readable oceans and separated continents under real scene lighting. V6.0.4 adds dedicated Khoros and Vesta albedo assets, deterministic ultra-slow body rotation metadata, a non-occluding transparent shield configuration, and a restrained atmospheric shell that does not darken the planetary surface. V6.0.5 removes the panorama join by converting the local equirectangular artwork once to Babylon's `EquiRectangularCubeTexture`, refines the shield as a low-alpha cyan Fresnel edge, and applies deterministic in-place asteroid deformation with recomputed normals while preserving collision/gameplay data. Checkpoints A, B and C remain the current human-review scope; Aurelia, the full station pass and broader environment expansion remain pending approval. No orbital or atmospheric gameplay is included.

Enemy classes use readable low-poly silhouettes, class colors, engines, cockpits, assault spines, and elite crests. The V5.3 encounter profiles remain centralized and unchanged by the visual pass. Pooled sparks, shield particles, projectile flashes, and destruction shockwaves provide feedback without changing damage, cadence, range, cooldowns, or unlocks.

## Pause, HELP, customization, and fullscreen

- Pause freezes the simulation in an overlay while the 3D scene and HUD remain visible.
- HELP opens over the frozen scene; H, Esc, and its close button close it.
- Pause keeps Continue Flight primary, with compact four-ship selection, audio settings, language, fullscreen, and a discreet red Restart Mission link.
- The circular customization HUD button and pause panel select all four ships immediately; Continue resumes the same mission state.
- Fullscreen is available in HUD and pause. The native Fullscreen API is used when supported; fullscreenchange, fullscreenerror, external exits, iframe restrictions, and unsupported browsers are handled. Input state is cleared during transitions.
- The manifest uses display standalone, relative start_url/scope, the existing favicon, and landscape orientation. There is no service worker or offline cache. On iPhone, the fallback suggests adding the game to the Home Screen when real fullscreen is restricted.

## Audio and settings

Audio is generated with Web Audio using master, music, and SFX buses plus a compressor. AudioContext activation is attempted from an explicit player gesture; suspended/interrupted contexts are recovered; mute and persisted volumes are respected; a muted choice is not undone automatically. The implemented iOS/WebKit media-session unlock path is used when available.

The audio icon reflects mute state. Pause exposes master, music, and SFX sliders. The ?debug query reports context/session state, mute, bus levels, activation attempts, and last activation/error.

## Languages

The UI supports English and Brazilian Portuguese. EN / PT-BR is available and touch-accessible in the initial menu and pause panel, and persists in the browser. Training, HELP, pause, HUD, audio, fullscreen, and orientation messages are translated.

## Technology and architecture

- Babylon.js 8 for scene, materials, lighting, camera, effects, and rendering.
- TypeScript with strict compile-time checking.
- Vite 7 for development and production.
- WebGPU is attempted first; WebGL2 is the fallback and can be forced with ?renderer=webgl.
- Procedural assets/effects; no external 3D model is required to play.

~~~text
src/
  audio/AudioManager.ts       boss/CapitalShip.ts
  core/                       engine, loop, assets, input
  enemies/                    AI and formations
  effects/                    combat and visual effects
  localization/               EN/PT-BR strings
  player/                     flight and health
  progression/                mission progression and unlocks
  training/                   first-mission training drone
  ui/                         HUD and fullscreen manager
  weapons/                    pooled projectiles and collision
  world/                      space environment
  config.ts                   gameplay constants
  main.ts                     application entry point
public/                       favicon and web manifest
scripts/                      browser smoke and optional visual study
tests/                        combat, touch, and training tests
.github/workflows/            GitHub Pages deployment
~~~

## Run locally and over Wi-Fi

Requirements: current Node.js LTS and npm.

~~~sh
git clone https://github.com/jeffotoni/deathstar.git
cd deathstar
npm ci
npm run dev
~~~

Open http://127.0.0.1:5173. For a phone on the same Wi-Fi:

~~~sh
npm run dev -- --host 0.0.0.0
~~~

Open http://<your-computer-ip>:5173 on the phone. Allow the port through the firewall and keep both devices on the same network. Debug example: http://127.0.0.1:5173/?renderer=webgl&debug.

Production preview:

~~~sh
npm run build
npm run preview
~~~

## Validation and debug

| Command | Purpose |
| --- | --- |
| npm test | Run the Node test suite |
| npm run build | Type-check and create the Vite production build |
| node scripts/browser-smoke.mjs | Run the Playwright browser smoke test |
| git diff --check | Detect whitespace errors |

The smoke test covers renderer startup, launch, acceleration, boost, combat, pause/resume, restart, four-ship customization, fullscreen controls, and mobile HUD checks.

Latest V6.1.4.2 validation: the native Node runner passed 41 tests; production and relative itch.io builds passed with the existing Babylon bundle-size warning; both browser scripts parse; and `git diff --check` passed. The `npm test` wrapper still fails before tests because `tsx` cannot create its IPC pipe (`listen EPERM`). Playwright smoke and regional flight were attempted, but Chrome aborted during startup (`SIGABRT`/`EPERM`), so no browser screenshots, WebGL/WebGPU or mobile-emulation success is claimed. Human visual approval remains pending.

Use ?debug for FPS, frame/game diagnostics, player position/speed, active enemies/projectiles/meshes, mission time, and audio diagnostics.

## Publish and contribute

.github/workflows/deploy.yml runs npm ci, npm run build, and GitHub Pages deployment on pushes to main. It publishes dist/; generated output does not need to be committed. The itch.io and PixelPunk Studio service links above are not confirmed Stellar Abyss release pages.

Fork the repository, create a focused branch, make a player-facing change, run relevant checks, and open a pull request. Use Conventional Commits:

~~~text
feat(game): add capital ship encounter
fix(input): preserve firing while steering
test(combat): cover projectile splash damage
docs(readme): update local testing instructions
~~~

Include the player-facing result, affected systems, validation commands, and screenshots/recording for visual changes. Do not commit secrets, .env, dist/, personal data, or unrelated refactors. See SECURITY.md for private vulnerability reporting.

## License and credits

### V6.1.4.10 — 3D Core Consolidation

The active game is exclusively the Original 3D profile. Arthur Comet, Gael Ray, Joy and Fran remain in the shared ship catalog, with the existing combat, shield, controls, universe, audio, fullscreen and localization systems unchanged. Legacy Caneta e Papel source and assets were removed from the active build and preserved in the validated local archive `backups/STELLAR-ABYSS-V6.1.4.9-pre-3d-core-consolidation.tar.gz` for a future independent project. Old persisted Paper selections are treated as 3D on load.

This project is under the MIT License.

Copyright (c) 2026 Jefferson Otoni Lima.

## Known limitations and roadmap

Not implemented and therefore not current features:

- narration or voice acting;
- planetary destruction;
- Singularity Cannon;
- travel between universes;
- gamepad support;
- service worker/offline cache;
- guaranteed native fullscreen inside every iframe/distribution wrapper;
- final art assets, LODs, loading optimization, and a complete real-device/browser compatibility matrix.
- atmospheric entry and planetary combat; gravity, terrain, landing, surface exploration, and atmospheric physics remain intentionally unimplemented.

Planned Living Space milestones:

- V6.2 — cinematic atmospheric re-entry;
- V6.3 — atmospheric combat;
- V6.4 — a natural return to space by climbing and accelerating out of the atmosphere.

These milestones remain roadmap items. V6.1 currently provides Náris approach telemetry and a safe arcade proximity limit; orbital physics, atmospheric physics, planetary combat, landing, and surface exploration are not implemented.

V6.0.5 is the current incremental visual checkpoint. Checkpoints A (rendering foundation/deep space), B (hybrid deep space and Náris pilot) and C (Khoros/Vesta and slow celestial rotation) remain implemented for human visual review. This step converts the local panorama once to a cubemap to remove the join, uses a low-alpha cyan Fresnel edge for the shield, and applies deterministic asteroid deformation without changing collisions. Checkpoint D (Aurelia, complete moons/rings/stations and full Paper environment consolidation) is intentionally pending approval. It does not implement orbital transitions, atmospheric physics, planetary combat, landing or surface exploration. Current ships, procedural audio, touch controls, weapons, training, customization, pause/HELP, fullscreen fallback, and both visual profiles remain the implemented scope.

V6.0.6 is a focused rendering investigation and refinement. The panorama asset no longer clips nebula filaments against internal vertical margins before cubemap conversion; debug mode identifies the build, panorama path, active asteroid variants and suspicious enabled meshes by name/material/category. Six deterministic organic asteroid profiles replace the former single low-resolution silhouette, while preserving the existing target count and collision model. The shield uses a pale ice-blue/cyan energy edge with a nearly transparent center. The black triangle report was not reproduced in the available WebGL2/WebGPU smoke sessions; the debug scanner reported no suspicious enabled meshes. Human review remains required for long real-device flights.

V6.0.7 is a targeted asteroid and rendering-stability pass. V6.0.7.1 extends the investigation to the effective GPU path: the isolated explosion audit confirmed that the active 60-vertex flat `pooled fragment` icosphere (`fragment source` in `src/effects/Effects.ts`) was a valid mesh that the earlier invalid-geometry scanner could not flag, but could present a dark triangular face near an explosion. The pool now uses a smooth two-subdivision, deterministically deformed fragment with matte blue-gray material while preserving pool size, timing and gameplay events. Asteroids retain six smooth deterministic families, unchanged target count, radius model, collisions and recycling. The debug-only Render Lab (`?debug`, `window.__STELLAR_ABYSS_RENDER_LAB__`) exposes build identity, effect snapshots, category isolation, frame selection/capture, and a six-family asteroid laboratory; it is not part of the normal player UI. Panorama, planets, nebulas, shield and gameplay remain untouched. Human visual approval is still pending.

V6.0.8 introduces Náris as the monumental-planet pilot. Its visual radius is centralized at 1,300 world units (up from 1,000), with its rings and restrained atmosphere scaled proportionally; gameplay collision, ship physics, combat space, other planets and the 42 m/s cruise speed are unchanged. The debug-only Render Lab now includes `planetLab('distant'|'intermediate'|'horizon', atmosphere, wireframe)`, distance control, manual rotation, atmosphere isolation and snapshots with apparent diameter, surface distance, geometry vertices and ring state. The lab temporarily repositions and hides environmental meshes only while active, then restores them. This is an environmental composition checkpoint, not orbital navigation or atmospheric entry. Human approval remains required before applying the strategy to other bodies.

V6.0.8.1 is a focused investigation of the remaining human-review findings. The active build is verified as V6.0.8.1 on ports 5173, 5174 and the fallback 5176, with WebGL2 diagnostics and the same Render Lab API. Render Lab snapshots include nearby meshes, materials, categories, distances and a JSON export path to freeze and inspect an artifact. To capture a report during a real occurrence, open `?debug`, run `window.__STELLAR_ABYSS_RENDER_LAB__.freeze()`, then save `window.__STELLAR_ABYSS_RENDER_LAB__.capture()` and `window.__STELLAR_ABYSS_RENDER_LAB__.exportJson()` before toggling `setCategory('fragments'|'asteroids'|'transparent', false)` for isolation. The current automated reproduction did not show the reported black triangle (`artifacts: []`); the issue remains open for a human-triggered frame if it recurs. The gray lunar bodies (`moon`, `Náris moonlet`, `Aurelia moon`) now use deterministic mineral textures, matte StandardMaterials, zero specular and restrained emissive values; positions, scales, rotations and gameplay remain unchanged. Náris's V6.0.8 composition is preserved and its normal-flight validation remains separate from the debug-only Planet Lab.

V6.0.9 evolves the planetary materials without changing the flight or combat simulation. Náris, Khoros and Vesta now use deterministic spherical multi-scale surface fields generated once at load, with organic coastlines, mineral transitions and matte variation instead of the former flat asset maps. Náris also has a separate, very slow cloud layer; atmosphere and rings remain lightweight and independently inspectable. The debug-only Planet Lab can now select all registered planets and moons, toggle atmosphere/clouds/rings, inspect material/vertex data and restore the exact gameplay state. The black-triangle investigation remains intentionally suspended; Render Lab diagnostics are preserved. Human visual approval is still required before V6.0.10.

V6.0.10 introduces one shared monumental relay station for gameplay, Paper and the debug Station Lab. The former small satellite silhouette is replaced by a modular structure with a command hub, industrial spine, two segmented habitation rings, trusses, maintenance modules, radiators, antenna towers, solar arrays and localized amber/cyan/white navigation lights. Only the rings and selected tower rotate slowly; the station root remains stable and no collision, target, mission or combat rule changes. `?debug` exposes `stationLab`, distance, rotation, wireframe, animation and snapshot controls for the exact station instance used in flight. The black-triangle debt remains intentionally outside this version. Human visual approval is required before expanding the architecture to additional megastructures.

V6.1 adds the first real orbital-navigation layer for Náris without changing the combat simulation. Náris remains a persistent 3D body at its existing world position; the game now derives surface distance, altitude and `DEEP SPACE` / `PLANETARY APPROACH` / `ORBITAL REGION` from the player's actual position. A small safe-clearance guard prevents crossing the visual surface without changing speed, thrust, weapons, AI or collisions elsewhere. The debug-only Orbital Lab reuses the gameplay Náris mesh and exposes distance, atmosphere isolation and JSON-compatible snapshots. The shield keeps its existing mechanics and now uses a lighter white/ice-blue/electric-blue Fresnel edge with a transparent center.

V6.1.1 is implemented as the first expanding deep-space pass. The actual player position resolves four deterministic regions (`Limiar`, `Pilares Cósmicos`, `Forja Estelar`, `Abismo Profundo`) with independent seeds, palettes, nebula fields, regional stars, worlds, observatories and a catalog of comets, a supernova remnant, a distant galaxy and a stellar system. Region activation, fading and visit order follow displacement in the shared gameplay scene; there is no timer-based sky swap, second canvas or second engine. `?debug` exposes `universeLabSnapshot()` through the existing Render Lab, and the browser evidence route records each region and its phenomena. Future streaming of larger sectors, orbital physics and atmospheric transitions remain outside this pass. The black-triangle debt remains intentionally untouched.

V6.1.2 makes that regional expansion reachable during ordinary flight. The route centers are now spaced along a deterministic exploration corridor with adjacent gaps of roughly 3.5–4.0 km, so cruise or deliberate acceleration can discover a new region in a practical 30–90 second window without teleportation, timers, FOV changes or restarts. The HUD now reports the current region, the next route neighbor, approximate distance and relative direction, and announces first discovery. Pilares, Forja and Abismo also have distinct structural landmarks: dust pillars, gas filaments and an abandoned deep-space relay. `scripts/browser-regional-flight.mjs` records a continuous keyboard route through all four regions and a keyboard-driven return to Limiar. The black-triangle debt remains intentionally untouched.

V6.1.3 establishes the scalable-universe foundation and quad laser. `src/world/universe/` now contains typed region definitions, a branchable `RegionGraph`, deterministic `UniverseManager` discovery and a sector lifecycle with preload, active, cooldown and unload states. The catalog expands to eight regions: Limiar, Pilares Cósmicos, Forja Estelar, Abismo Profundo, Véu de Aurora, Mar de Gelo, Coração Rubro and Fronteira Perdida. Regional-exclusive meshes are created lazily and disposed after hysteresis; this remains a single Babylon scene and is not yet large-scale asynchronous streaming. Solar danger now reports SAFE/WARNING/THERMAL_DAMAGE/CRITICAL by distance to the star surface, with warning damage-free. The black-triangle debt remains deliberately untouched.

V6.1.4 evolves the existing universe rather than adding decorative objects to the starting arena. Arthur and Gael now expose ten configurable forward-axis laser hardpoints from mission start, with 10 damage per projectile and a 100-damage nominal volley. Laser capacity is reserved at 480 slots (390 are required for ten hardpoints at 0.13 s cadence and 5 s life), separate from enemy and heavy projectile pools. Regional HUD recommendations now prefer undiscovered connected regions, so Pilares no longer recommends Limiar indefinitely after discovery; returning remains possible through the graph fallback. Pilares and Forja use translucent, density-textured cloud volumes instead of solid pillar ellipsoids and torus-like gas rings. The black-triangle debt remains outside this version.

V6.1.4.1 adds four elevated hardpoints to the ten approved points, resulting in fourteen real forward-axis lasers for Arthur and Gael. Individual damage remains 10 and the experimental nominal volley is 140; reserved pools are 640 lasers, 96 enemy and 32 heavy projectiles. The discovery toast distinguishes first discovery from re-entry to Limiar. Comets, Pilares, Véu de Aurora, remnants and distant galaxies now use alpha-density layers instead of several uniform natural cones and toruses. The black-triangle debt remains out of scope and artistic approval still depends on real gameplay.

V6.1.4.2 refines the approved fourteen-laser system by separating the four upper hardpoints farther in world space and reducing only the visible laser cross-section to prevent bloom overlap. The shield now has a more transparent center, restrained Fresnel edge and localized impact feedback without changing shield mechanics. The new Hull Repair System adds pooled Repair Cells (+10), Repair Cores (+25) and Nanite Cores (+50), released by deterministic enemy-class drop tables, collected by swept proximity and capped at 24 active resources. The black-triangle debt remains outside scope.

V6.1.4.3 centralizes flight semantics for keyboard, mouse/trackpad and touch joystick. Left/right now share the visible horizontal convention, up/down share the vertical convention, and the persisted invert-Y preference is applied once to every source. The four upper laser origins were moved higher and wider in real ship-local space while the ten primary origins, forward direction, damage and pools remain unchanged. Shield readability was raised with a low-alpha ice-blue center and stronger Fresnel rim. Hull repairs are now +15/+35/+60, remain capped at 24 pooled resources, last 120 seconds of active gameplay, use doubled mutually-exclusive drop opportunities and expose a nearest-valid repair locator. The black-triangle debt remains explicitly out of scope; browser/device visual approval is still pending.

V6.1.4.4 is exclusively a shield visual polish pass. The gray veil was traced to the previous light diffuse shell combined with `ALPHA_COMBINE`; the shield now uses black diffuse, additive blending and separate opacity/emissive Fresnel edges, preserving the transparent center and localized impacts. The 14 lasers, flight controls, invert-Y preference, repair system and universe were frozen and untouched. The dynamic Babylon shader 404s remain a separate browser-server issue, not the cause of the gray shield.

V6.1.4.5 keeps the approved gameplay systems frozen and refines shield visibility plus localization. The shield now uses neutral global alpha with independent Fresnel opacity/emission, giving it a transparent center and a readable ice-blue rim without a gray veil. `?debug` exposes shield presets/snapshots through Render Lab. EN-US/PT-BR now share the existing `veu-locale` source of truth; menu, pause and in-game HELP selectors are synchronized, and hardcoded keycaps such as `ESPAÇO` are localized. Browser visual approval remains pending because Chrome terminated with SIGABRT/EPERM in this environment; no screenshots are claimed. The black-triangle debt and known Babylon/Vite shader 404s remain outside the shield/localization fix.

V6.1.4.6 recovers the Original 3D shield pipeline by explicitly enabling Babylon alpha blending on the real shield mesh, while keeping Fresnel opacity/emission independent and retaining the Paper outline as a separate presentation. Render Lab now offers a debug-only solid-material isolation mode. The EN/PT-BR selector is a compact non-wrapping component shared by menu, HELP and pause; navigation region labels resolve through i18n IDs. The approved combat, controls, repair and universe systems remain frozen. Human screenshots are still required for visual approval.

V6.1.4.7 is a local visual-regression pass. The language control is now two independent `EN` / `PT-BR` buttons with explicit spacing, non-wrapping labels and a responsive HELP header; Paper mode uses dedicated transparent illustrated ship assets and an amber hand-drawn launch action. Original 3D shield rendering adds a low-alpha visible shell alongside the Fresnel rim so `SHIELD VISIBLE` has a readable 3D field without changing protection mechanics. `npm test` (47 tests), production build, relative `dist-itch-v6147` build and `git diff --check` passed. Browser screenshots remain pending: the smoke run reached V6.1.4.7 but failed on known dynamic Babylon/Vite shader 404s, and a second Chrome launch ended with SIGABRT/EPERM. No visual approval is claimed; the black-triangle debt remains outside scope.

V6.1.4.8 adds the Joy and Fran playable ships through a shared four-entry catalog, with procedural 3D models, fourteen ship-specific hardpoints and state-preserving swaps. The Paper/UI cascade now reserves a responsive 2×2 fleet layout and a four-control HELP header; the Paper shield excludes the auxiliary shell from sketch conversion. Build ID is `V6.1.4.8`. Browser screenshots and live-mesh thumbnail validation remain pending where Chrome is unavailable; no visual approval is claimed.
