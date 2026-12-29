# Stellar Abyss — Technical Debt and Scalability Risks

This register reflects the current V6.1.2 source. It does not include fixes; it records risks and recommended future work only.

## 1. Priority matrix

| ID | Debt | Evidence | Impact | Priority | Recommendation |
|---|---|---|---|---|---|
| TD-01 | Black triangle/artifact report remains open | Prior human reports; automated artifact scan is not sufficient proof | Visual trust and render stability | P0 when reopened | Use existing Render Lab freeze/capture/JSON workflow; do not infer from scanner alone |
| TD-02 | `SpaceEnvironment` is a broad responsibility hub | It owns sky, planets, procedural textures, asteroids, solar hazard, station, regions and labs | Slows safe universe expansion | P0 | Extract data/factory/lifecycle modules incrementally |
| TD-03 | No sector streaming or disposal lifecycle | All regions created in constructor; no sector unload API | Memory/draw-call growth | P0 for >10 regions | Sector manager, async loading, eviction and budgets |
| TD-04 | No explicit LOD policy | No LOD levels or projected-size tiers found | Distant rich objects cost same geometry | P1 | Add planet/station/phenomenon LOD contracts |
| TD-05 | No floating origin | All coordinates are one float world | Large-world precision and far-plane risk | P1 | Camera-relative render window when scale grows |
| TD-06 | Region selection is nearest-center only | `resolveSpaceRegion()` scans four definitions | Weak for irregular regions and routes | P1 | Spatial index/region graph with explicit neighbors |
| TD-07 | Runtime determinism is mixed | Seeds exist, but recycling/effects use `Math.random()` | Replay/debug reproducibility | P1 | Separate seeded simulation RNG streams |
| TD-08 | Procedural visual factories remain inline | Many region/phenomenon branches in `SpaceEnvironment` | Hard to add catalog variants | P1 | Registry of typed visual factories |
| TD-09 | Hardpoint configuration is absent | `Game.fire()` hardcodes two side emitters | Limits weapon evolution | P1 | Typed hardpoint data and projectile budget policy |
| TD-10 | Shared projectile pool | `maxProjectiles=220` covers player and enemies | High hardpoint counts can drop shots | P1 | Partition or batch visual projectiles |
| TD-11 | Runtime metrics are incomplete | Active meshes available; draw calls/GPU memory/triangles aggregate absent | Weak optimization feedback | P1 | Backend-aware metrics panel and trace export |
| TD-12 | Restart retains one scene/environment | Player/enemy pools reset, environment remains | Possible stale visual state over long sessions | P2 | Formal session reset contract and leak test |
| TD-13 | Paper mode mirrors many meshes | `PaperDrawings` hides sources and creates proxies | Extra mesh/material cost and sync complexity | P2 | Cache sketches and define proxy ownership |
| TD-14 | CSS and HUD are large coupled surfaces | `HUD.ts`, `style.css`, `readability.css` combine many screens | UI regressions and large diffs | P2 | Component/style ownership map; avoid broad rewrite |
| TD-15 | Build bundle is large | Main JS approximately 6.2 MB raw | Load time and mobile memory | P2 | Code splitting/Babylon feature imports after profiling |
| TD-16 | Coverage instrumentation absent | No coverage script/provider in package | Unknown branch confidence | P2 | Add coverage only if CI/runtime budget supports it |
| TD-17 | Physical mobile coverage not automated | Browser tests are emulated | Device-specific rendering/input risk | P2 | Maintain explicit physical-device matrix |
| TD-18 | Catalog phenomena are visual placeholders | Galaxy/remnant/system use simple torus/sphere compositions | Artistic scalability | P3 | Dedicated original assets after architecture approval |

## 2. God-class and coupling observations

`Game` coordinates most systems and contains state transitions, input handling, firing, collision consequences, HUD updates, audio callbacks, diagnostics and camera behavior. This is a conventional game coordinator, but it is already a high-change-risk class.

`SpaceEnvironment` is the larger architectural hotspot. It combines:

- Deep-space setup and panorama.
- Starfield and solar hazard.
- Planet and moon construction.
- Procedural surface generation.
- Atmospheres, clouds and rings.
- Asteroid target creation/recycling.
- Regional catalog and identity meshes.
- Monumental station.
- Render/Planet/Station/Orbital/Universe Lab state.

The risk is not that these responsibilities are incorrect today; it is that adding regions or celestial families will make one file the implicit owner of every resource and lifecycle rule.

## 3. Known limitations not to misclassify as bugs

- Orbital telemetry is not orbital physics.
- The Náris safe approach is not a gravity or surface collision model.
- Regional activation/fade is not sector streaming.
- The starfield follows player translation to preserve deep-space appearance; it is not a physically translated starfield.
- Decorative planets, stations and phenomena do not create gameplay objectives or collisions unless explicitly registered.
- Paper mode is an artistic proxy layer, not a second gameplay renderer.

## 4. Recommended debt sequence

1. Add runtime metrics and a repeatable baseline capture format.
2. Define region/sector ownership and lifecycle without moving gameplay rules.
3. Extract cosmic catalog factories from `SpaceEnvironment`.
4. Introduce LOD and instance budgets.
5. Add asset cache/eviction and long-session leak tests.
6. Define hardpoint/projectile budgets before increasing weapons.
7. Revisit the black triangle only with a captured real frame and diagnostic JSON.

## V6.1.3 debt changes

| ID | Status | Note |
|---|---|---|
| TD-02 | Reduced, still open | Region contracts/lifecycle moved into `src/world/universe`; `SpaceEnvironment` remains the visual factory hub |
| TD-03 | Partially addressed | Regional visuals now have lazy preparation and disposal; loading is synchronous and shared resources remain scene-owned |
| TD-06 | Addressed for current catalog | Explicit neighbor graph and deterministic routes added; spatial indexing remains future work |
| TD-09 | Addressed for four points | Typed hardpoints exist for both ships; only four are exposed |
| TD-10 | Partially addressed | Projectile reservations separate laser/enemy/heavy capacity; GPU metrics remain incomplete |
| TD-19 | New | Lifecycle preparation is synchronous; async loading/concurrency scheduling is required for large assets |

The black-triangle debt (TD-01) was deliberately not investigated or modified in V6.1.3.

## V6.1.4 changes and open risks

- TD-09 hardpoint configuration: expanded from four to ten points for both ships. The list remains data-driven and extensible; final balance is pending playtest.
- TD-10 projectile capacity: reduced for the ten-hardpoint experiment by independent reservations (480 laser, 96 enemy, 32 heavy). Draw-call and GPU-memory instrumentation remain incomplete.
- TD-18 placeholder phenomena: still open. Pilares/Forja identity geometry was improved with density-textured clouds, but it is not a volumetric simulation or final art asset.
- TD-20 regional recommendation: addressed for the observed Pilares → Limiar loop by preferring undiscovered graph neighbors. Destination selection is still recommendation-only; an explicit player-selected route UI remains future work.
- TD-01 black triangle: explicitly unchanged and out of scope for V6.1.4.

## V6.1.4.1 disposition

- TD-09 hardpoints: expanded to fourteen configured points on both ships. Ten previous points are preserved; four upper points are distinct local 3D origins. Final balance remains a human-playtest concern.
- TD-10 projectile telemetry: laser reservation is now 640 with 96 enemy and 32 heavy slots. The code exposes counts and drops, but comparable GPU profiling still requires a browser run.
- TD-18 natural-phenomenon placeholders: reduced for comets, Pilares, Véu, supernova remnants and distant galaxies through alpha-density layers. This is not a final volumetric asset solution.
- TD-20 discovery toast: addressed for repeated return to Limiar using session-scoped discovery state. Destination selection remains recommendation-only.
- TD-01 black triangle: deliberately unchanged and not investigated in V6.1.4.1.

## V6.1.4.2 disposition

- TD-09 hardpoint readability: improved with a separated upper layer, reduced laser cross-section and debug projection telemetry; visual approval still requires gameplay capture.
- TD-10 projectile telemetry: Game debug output now reports expected, emitted and dropped laser shots per salvo aggregate, while the existing per-kind pool diagnostics remain active.
- TD-21 shield density: reduced base alpha/emission and retained localized impact particles. Cross-backend visual verification remains pending.
- TD-22 hull recovery: resolved for the requested first-pass pickup system; balance, drop frequency and long-session economy remain experimental.
- TD-01 black triangle: deliberately unchanged and outside V6.1.4.2 scope.

## V6.1.4.3 disposition

- TD-09 hardpoint readability: the upper layer now has larger vertical and lateral local-space separation; projected gameplay readability still requires owner approval.
- TD-21 shield density: center opacity and Fresnel rim were rebalanced toward a visible ice-white/cyan edge; cross-backend capture remains pending.
- TD-22 hull recovery: values, drop opportunities and lifetime were rebalanced; the 24-item pool is still experimental until long-session runtime telemetry is available.
- TD-23 input semantics: resolved in code by one shared normalizer for keyboard, pointer and touch, with global immediate `invertY`; physical-device validation remains open.
- TD-01 black triangle: deliberately unchanged and explicitly outside V6.1.4.3 scope.

