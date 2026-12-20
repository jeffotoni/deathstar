# STELLAR ABYSS / Echoes of Exile

[Português (Brasil)](README-PT_BR.md)

![Stellar Abyss gameplay screenshot](deathstar.jpeg)

Stellar Abyss: Echoes of Exile is an original Babylon.js space-combat prototype built with TypeScript and Vite. It is one web application with a playable mission flow: launch, integrated training, combat waves, progression, the Obelisk capital-ship encounter, victory, defeat, pause, restart, desktop and touch controls, two ships, two visual profiles, localized UI, and procedural audio.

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
| Arthur Comet | Colorful block-built explorer with the same gameplay rules as Gael Ray |
| Gael Ray | Original mission ship |
| 3D Original | Cinematic space presentation with procedural models, materials, lights, and effects |
| Pen & Paper | Hand-drawn line-art profile with reinforced contrast and gameplay readability |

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
| Left mouse button | Dual laser fire |
| Right mouse button | Plasma cannon after unlock |
| R | Energy rupture after unlock |
| Left Shift | Hold to boost; existing recharge rules apply |
| Space | Dodge/manoeuvre; existing cooldown and invulnerability apply |
| V | Existing shield action |
| F | Select the most aligned contact |
| Tab | Cycle contacts and capital-ship subsystems |
| Esc | Pause/resume |
| M | Mute/unmute audio |
| N | Swap Arthur Comet / Gael Ray during the mission |
| T | Swap 3D Original / Pen & Paper during the mission |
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

## Mission and boss

The mission progresses through reconnaissance, scout interception, larger patrols, assault fighters, and the Obelisk siege. The capital ship exposes defense turrets, shield generators, ion engines, and a reactor. Victory, defeat, restart, pause, and timers remain controlled by the existing loop. Test Flight advances mission time at 4× without changing movement, damage, weapons, or cooldowns.

## Pause, HELP, customization, and fullscreen

- Pause freezes the simulation in an overlay while the 3D scene and HUD remain visible.
- HELP opens over the frozen scene; H, Esc, and its close button close it.
- Pause keeps Continue Flight primary, with compact ship/style selectors, audio settings, language, fullscreen, and a discreet red Restart Mission link.
- The circular customization HUD button and pause panel select both ships and both visual styles immediately; Continue resumes the same mission state.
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
  visual/                     Original and Pen & Paper profiles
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
| node scripts/browser-paper-study.mjs | Optional Pen & Paper visual study |
| git diff --check | Detect whitespace errors |

The smoke test covers renderer startup, launch, acceleration, boost, combat, pause/resume, restart, customization, fullscreen controls, and mobile HUD checks. The paper study is optional, not a release test.

Latest recorded validation for this documentation review: npm test passed with 19 tests; npm run build passed with the existing large Babylon bundle warning; node scripts/browser-smoke.mjs passed in the available browser environment; and git diff --check passed. Real-device coverage, iPhone Safari/Chrome/Firefox, complete WebGPU coverage, and every boss/progression branch are not claimed as complete.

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

These are future work. Current ships, procedural audio, touch controls, weapons, training, customization, pause/HELP, fullscreen fallback, and both visual profiles are the implemented scope.
