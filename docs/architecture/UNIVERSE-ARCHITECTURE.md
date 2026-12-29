# Stellar Abyss — Universe Architecture

This document describes the current V6.1.2 universe implementation. It is an audit, not a proposal implemented in code.

## 1. Coordinate model

The game has one global Babylon `Vector3` coordinate space. The player starts at `[0,0,0]`; the initial forward vector is local +Z. The chase camera follows the player and is not an independent navigation origin.

### Persistent world anchors

| Anchor | Coordinates |
|---|---:|
| Náris | `[2700,650,4800]` |
| Náris moon | `[-1900,-600,4800]` |
| Náris moonlet | `[1850,-150,4450]` |
| Khoros | `[-2450,-300,5250]` |
| Aurelia | `[4300,-950,7900]` |
| Aurelia moon | `[5050,-770,7900]` |
| Vesta | `[-3600,1250,7600]` |
| Monumental station root | `[-1050,620,3100]` |
| Náris solar position | `[-1800,1200,14000]` |

There is no floating origin, global clamp or universal arena boundary. `enforceSafeApproach()` only prevents the player from crossing Náris's visual surface. Asteroids are recycled locally when farther than 3,400 units from the player; this is object recycling, not player recentering.

## 2. Regional model

```mermaid
classDiagram
  class SpaceRegionDefinition {
    id: SpaceRegionId
    name: string
    seed: number
    center: Vector3Tuple
    activationRadius: number
    palette: string[3]
  }
  class RegionVisualEntry {
    mesh: Mesh
    regionId: SpaceRegionId
    fade: boolean
    baseAlpha: number
  }
  class SpaceEnvironment {
    regionRoot: TransformNode
    regionVisuals: RegionVisualEntry[]
    regionRotators: RootSpeed[]
    activeSpaceRegion: SpaceRegionId
    regionVisitOrder: SpaceRegionId[]
    resolveSpaceRegion(position)
    updateRegionActivation(position)
  }
  SpaceEnvironment o-- SpaceRegionDefinition
  SpaceEnvironment o-- RegionVisualEntry
```

Current regions:

| ID | Center | Activation | Visual activation envelope |
|---|---:|---:|---:|
| `limiar` | `[0,0,2500]` | 7,800 | 14,000 from center |
| `pilares-cosmicos` | `[0,300,6500]` | 2,200 | 8,400 from center |
| `forja-estelar` | `[-500,-250,10000]` | 2,200 | 8,400 from center |
| `abismo-profundo` | `[800,150,14000]` | 2,600 | 8,800 from center |

`resolveSpaceRegion()` chooses the nearest center; it does not use polygonal boundaries or a graph. `updateRegionActivation()` marks the region as visited and enables/fades meshes in the shared scene.

## 3. Deep, planetary, orbital and combat layers

```mermaid
flowchart TB
  Deep[Deep space: panorama + starfield]
  Planetary[Planetary: Náris, Khoros, Aurelia, Vesta, moons, rings, atmospheres]
  Regional[Regional: nebula planes, regional stars, worlds, structures, phenomena]
  Orbital[Orbital: monumental relay station]
  Combat[Combat: player, enemies, projectiles, asteroids, boss]
  Effects[Transparent/effect pools: sparks, fragments, shockwaves, shield]
  Scene[One Babylon Scene]
  Deep --> Scene
  Planetary --> Scene
  Regional --> Scene
  Orbital --> Scene
  Combat --> Scene
  Effects --> Scene
```

The separation is logical, not a set of independent scenes. It is useful for debug isolation (`spaceLayer=deep|planetary|combat`) and category controls, but it does not provide independent streaming or memory ownership.

## 4. Generation and resource ownership

At construction time `SpaceEnvironment`:

1. Creates the distant sky and a 2,100-instance starfield.
2. Creates the panorama and solar landmark.
3. Creates all current planetary bodies and their generated textures.
4. Creates 65 regular asteroids and 96 meteorite clones in a fixed pool.
5. Creates the monumental station.
6. Creates all non-Limiar regional nebula, star, world, structure and phenomenon meshes.

The `AssetManager` caches named `StandardMaterial` instances. Procedural `DynamicTexture` surfaces are generated once at construction, not each frame. Region dynamic textures are not evicted after leaving a region.

The current implementation has no explicit sector lifecycle:

```text
constructor -> create all environment resources
flight      -> setEnabled / alpha fade / rotate / recycle asteroids
restart     -> reset gameplay entities; environment remains
style swap  -> visual proxy synchronization; environment remains
dispose     -> no top-level Game/Scene shutdown path exposed for a session
```

## 5. Scale and camera limits

- Camera near plane: 0.4.
- Camera far plane: 24,000.
- Default FOV: 0.92 radians.
- Boost FOV target: 1.13 radians.
- Náris visual radius: 1,300.
- Náris safe clearance: 180 beyond visual radius.
- Náris approach telemetry: 9,000 surface-distance band.
- Náris orbital telemetry: 3,500 surface-distance band.

The far plane and single-precision coordinates are sufficient for the current 14 km regional corridor. They are not a complete large-universe strategy.

## 6. What is required for 10–100 regions?

The current region array can hold more definitions, but each added region currently means more meshes/materials/textures held in the same scene. A scalable design would require:

1. `SectorDefinition` with coordinate bounds, seed, asset manifest and visual budget.
2. A region graph or spatial index instead of nearest-center scans alone.
3. Async loading and cancellation for visual packages.
4. Hysteresis so neighboring sectors do not thrash at boundaries.
5. Explicit disposal/eviction of textures, materials and meshes.
6. Shared material and mesh libraries with instance budgets.
7. LOD based on projected size and distance.
8. Camera-relative rendering or floating origin for large coordinates.
9. Stable persistence of visited/discovered state by seed and sector ID.
10. Runtime metrics for frame time, draw calls, triangles, memory and load stalls.

### Capacity conclusion

The current architecture is suitable for four to perhaps ten lightweight curated regions, with careful visual limits. It is not architecturally ready for 50 or 100 preloaded rich regions. That conclusion is based on ownership and lifecycle inspection; no maximum region-count benchmark was run.

## 7. Current versus planned maturity

| Capability | Current state | Needed for expansion |
|---|---|---|
| Deterministic region identity | Implemented | Preserve stable seed contracts |
| Organic normal-flight discovery | Implemented for four corridor regions | Add multi-direction graph |
| Region activation/fade | Implemented | Add hysteresis and ownership |
| Regional procedural visuals | Implemented | Move factories/catalog out of `SpaceEnvironment` |
| Sector streaming | Absent | Async load/unload/cache |
| LOD | Absent as explicit policy | Projected-size tiers |
| Floating origin | Absent | Camera-relative world window |
| Asset eviction | Absent | Ref-counted/cached disposal |
| Universe persistence | Visit order only in current session | Stable save/session contract |

## V6.1.3 foundation

The typed contracts now live under `src/world/universe/`: `RegionDefinition.ts` owns global-coordinate tuples, region identity, visual profiles, neighbor links, preload/unload radii and visual budgets; `RegionCatalog.ts` owns eight deterministic definitions; `RegionGraph.ts` owns bidirectional routes; `SectorLifecycle.ts` implements `UNLOADED → PREPARING → READY/ACTIVE → COOLDOWN → UNLOADED`; and `UniverseManager.ts` resolves position, discovery and lifecycle snapshots.

`SpaceEnvironment` remains the Babylon factory/orchestrator, but exclusive regional visuals are now created lazily and disposed after leaving the unload radius. Planetary bodies, deep sky, combat pools and shared `AssetManager` materials remain scene-owned. This is a foundation for sector streaming, not full large-world streaming: loading is synchronous, there is no floating origin and no explicit LOD yet.

## V6.1.4 navigation and regional identity

`RegionGraph.recommendedNeighbor()` now prefers a connected region that is not in the current visit history and falls back to a stable first neighbor after all connections have been visited. This fixes the observed HUD loop in which entering Pilares repeatedly recommended Limiar, while preserving voluntary return routes. It is a recommendation only; it does not steer or teleport the ship.

The eight definitions remain the same and retain their lifecycle ownership. Pilares and Forja visual identity factories now use alpha-density textures, translucent irregular cloud volumes and diffuse layers rather than solid ellipsoids and circular gas toruses. The visual change is regional and does not alter coordinates, collisions, combat space or the one-scene architecture.

## V6.1.4.1 visual phenomenon pass

The regional catalog and lifecycle remain unchanged. Natural-looking placeholder cones, aurora toruses, supernova/galaxy rings and closed translucent lobes were replaced by density-textured alpha layers. Legitimate structural rings belonging to stations, observatories and solar navigation boundaries remain separate categories. The detailed mapping is recorded in `COSMIC-VISUAL-AUDIT-V6.1.4.1.md`.

The discovery toast now has session-scoped first-discovery state. Returning to Limiar no longer emits `NEW REGION · THRESHOLD`; a region is announced only once per mission session, while the graph still allows voluntary return.

