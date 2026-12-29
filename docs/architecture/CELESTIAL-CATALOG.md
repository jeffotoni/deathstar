# Stellar Abyss — Celestial and Phenomena Catalog

This catalog inventories the objects visible in the current V6.1.2 source. Dimensions are the values passed to Babylon builders or the metadata radius; they are not necessarily physical collision radii.

## 1. Regions

| ID | Name | Center | Seed | Activation | Identity | State |
|---|---|---:|---:|---:|---|---|
| `limiar` | Limiar | `[0,0,2500]` | `0x11a7` | 7,800 | Existing blue/cyan/violet environment | Implemented |
| `pilares-cosmicos` | Pilares Cósmicos | `[0,300,6500]` | `0x28c1` | 2,200 | Nebula, regional stars, world, pillars, observatory, comet, remnant | Implemented |
| `forja-estelar` | Forja Estelar | `[-500,-250,10000]` | `0x4f39` | 2,200 | Nebula, regional stars, world, gas filaments, observatory, galaxy, stellar system | Implemented |
| `abismo-profundo` | Abismo Profundo | `[800,150,14000]` | `0x71d3` | 2,600 | Dark nebula, stars, world, abandoned relay, observatory, comet | Implemented |

## 2. Persistent planetary bodies

| ID / mesh | Region | Position | Visual size | Geometry/material | Rotation | Collision/interaction | State |
|---|---|---:|---:|---|---|---|---|
| `naris` / `Náris` | Limiar | `[2700,650,4800]` | Diameter 2,600; metadata radius 1,300 | Babylon sphere, 64 segments; generated habitable `DynamicTexture`, `StandardMaterial`, specular black, roughness 1 | 5,400 s | No planet collision; safe-approach reposition only | Implemented, ambient |
| `naris-moon` / `moon` | Limiar | `[-1900,-600,4800]` | Diameter 260; metadata radius 130 | Sphere, 32 segments; generated rocky mineral texture, matte | 5,400 s | Decorative | Implemented, ambient |
| `naris-moonlet` / `Náris moonlet` | Limiar | `[1850,-150,4450]` | Diameter 210; metadata radius 105 | Sphere, 20 segments; generated rocky mineral texture, matte | 4,200 s reverse | Decorative | Implemented, ambient |
| `khoros` / `Khoros` | Limiar | `[-2450,-300,5250]` | Diameter 1,080; metadata radius 540 | Sphere, 40 segments; generated desert mineral texture | 7,200 s | Decorative | Implemented, ambient |
| `aurelia` / `Aurelia` | Limiar | `[4300,-950,7900]` | Diameter 1,360; metadata radius 680 | Sphere, 44 segments; generated alien texture | 4,500 s | Decorative | Implemented, ambient |
| `aurelia-moon` / `Aurelia moon` | Limiar | `[5050,-770,7900]` | Diameter 300; metadata radius 150 | Sphere, 24 segments; generated matte rocky texture | 3,600 s | Decorative | Implemented, ambient |
| `vesta` / `Vesta outer planet` | Limiar | `[-3600,1250,7600]` | Diameter 840; metadata radius 420 | Sphere, 36 segments; generated rocky texture | 9,000 s | Decorative | Implemented, ambient |

All listed planetary textures are generated at load by `surfaceTexture()` in `SpaceEnvironment.ts`, even where matching PNG/SVG assets also exist in `public/images/space/planets`. The current gameplay material path is the generated texture path shown by Render Lab diagnostics.

## 3. Regional worlds and moons

Each non-Limiar region creates one regional world, one atmosphere and one moon:

| Region | World | Approximate diameter | Profile | Moon diameter | Materials |
|---|---|---:|---|---:|---|
| Pilares | `<Pilares Cósmicos> world` | 1,600 | Alien | 260 | Generated surface, atmosphere and rocky mineral moon |
| Forja | `<Forja Estelar> world` | 2,300 | Desert | 340 | Generated surface, atmosphere and rocky mineral moon |
| Abismo | `<Abismo Profundo> world` | 2,300 | Desert | 340 | Generated surface, atmosphere and rocky mineral moon |

These are environmental objects with no gameplay collision or orbit simulation.

## 4. Deep-space elements

| Element | ID/name | Geometry/material | Quantity | Animation/interaction | State |
|---|---|---|---:|---|---|
| Panorama | `deep space panorama` | Background material + `EquiRectangularCubeTexture` from `deep-space-panorama.png` | 1 | Follows camera orientation; no gameplay collision | Implemented |
| Starfield | `starfield` | One sphere mesh with 2,100 thin-instance matrices; emissive starlight material | 2,100 instances | Sky root follows player translation; no collision | Implemented |
| Regional stars | `regional stars <region>` | One sphere/thin-instance mesh per non-Limiar region, 180 matrices each | 540 regional instances | Enabled/faded by region distance | Implemented |
| Solar star | `Náris star` | Sphere diameter 240, emissive material | 1 | Static position; solar light is separate | Implemented |
| Solar corona | `Náris star corona` | Sphere diameter 440, translucent emissive material | 1 | Small pulse | Implemented |
| Solar boundaries | `solar exclusion ring *` | Three torus rings, diameter 3,600 | 3 | Alpha varies with distance | Implemented; visual/debug-like landmark |

## 5. Cosmic phenomena catalog

| ID | Region | Kind | Position | Scale | Geometry | Interaction | State |
|---|---|---|---:|---:|---|---|---|
| `pilares-wanderer-comet` | Pilares | Comet | `[1250,650,6100]` | 1 | Emissive sphere head + cylinder tail | Decorative | Implemented |
| `pilares-veil-remnant` | Pilares | Supernova remnant | `[-1800,100,7200]` | 1.5 | Torus shell + sphere core | Decorative | Implemented placeholder stylization |
| `forja-distant-spiral` | Forja | Distant galaxy | `[2800,900,9400]` | 1.4 | Three torus bands | Decorative | Implemented stylized placeholder |
| `forja-helios-system` | Forja | Stellar system | `[-1700,400,10600]` | 1 | Emissive star + three small spheres | Decorative | Implemented stylized placeholder |
| `abyss-drifting-comet` | Abismo | Comet | `[1800,-600,13700]` | 1.3 | Emissive sphere head + cylinder tail | Decorative | Implemented |

There is no separate galaxy, supernova, comet or stellar-system simulation. These catalog entries are visual meshes created by `createCosmicPhenomenon()`.

## 6. Asteroids and meteorites

| Element | Quantity | Geometry | Material families | Collision/interaction |
|---|---:|---|---|---|
| Regular asteroids | 65 | UV spheres, diameter based on radius 4–36, 24 segments, deterministic vertex deformation | 6 shared matte materials: basalt, slate, mineral, copper rock, dark rock, iron | `AsteroidTarget`; health, projectile targets, player collision, recycling beyond 3,400 units |
| Meteorite pool | 96 | Clones of one deformed 16-segment source | Reuses six rock materials | Spawned from destroyed asteroids, active for 9–14 seconds, no new mesh allocation per spawn |
| Asteroid geometry lab | Same instances | Debug rotation/scale/wireframe | Same gameplay assets | Debug only |

Asteroid geometry is visual and collision radius is stored in `AsteroidTarget`. The visual and collision models are related but not a mesh-accurate physics system.

## 7. Stations and structures

### Monumental relay station

Mesh root: `Náris monumental relay station`. World position `[-1050,620,3100]`, parented under `planetarySpace`. The current Station Lab reports 47 modules and approximately 20,478 vertices. Components include command hub, industrial spine, habitation rings, trusses, maintenance modules, radiators, antenna/communication tower, segmented solar panels, navigation lights and localized amber/cyan/white materials.

- Collision: no station collision system is registered in `SpaceEnvironment.collide()`.
- Gameplay interaction: none; environmental landmark only.
- Animation: selected rings/tower rotate slowly; station root stays stable.
- Paper: represented through `PaperDrawings` landmark/proxy logic.
- State: implemented, ambient, shared with gameplay and Station Lab.

### Regional observatories and identity structures

Each non-Limiar region also gets a small orbital observatory made from cylinder, torus, box panels, beacons and antenna. V6.1.2 adds visual identity structures: Pilares dust pillars/halos, Forja gas-filament toruses and Abismo relay tower/beacon. They are registered as non-pickable regional visual meshes and have no collision.

## 8. Public assets

Measured source assets under `public/images`:

| Asset group | Contents | Approximate source size |
|---|---|---:|
| `menu/` | two logos, menu background PNG, paper background SVG | ~4.9 MB |
| `ships/` | Arthur Comet PNG, Gael Ray PNG | ~260 KB |
| `space/` | panorama PNG/SVG and three planet PNG/SVG pairs | ~3.4 MB |

The browser bundles copy these assets into `dist`; the GPU-resident size is not directly measured by the current diagnostics.

## 9. Classification summary

- Implemented: all four regions, seven persistent celestial bodies, one monumental station, 65 asteroids, 96 meteorite pool entries, panorama, starfield, five catalog phenomena and regional identity meshes.
- Partially implemented: galaxy/supernova/stellar-system visuals are stylized geometry, not simulations; region activation is not streaming; planetary rotation is not orbit physics.
- Placeholder visual: layered galaxy/remnant planes and stellar-system spheres remain stylized markers, not volumetric simulations.
- Decorative only: planets, moons, rings, atmospheres, station, observatories, phenomena and stars.
- Planned: sector streaming, larger catalog diversity, orbital physics, atmospheric entry, surface navigation and future megastructures.

## V6.1.3 regional expansion

| ID | Center | Profile | Neighbors | Signature |
|---|---:|---|---|---|
| `veu-aurora` | `[4300,650,7200]` | Aurora veil | Limiar, Pilares, Mar de Gelo | layered aurora arcs and cyan/violet world |
| `mar-de-gelo` | `[3900,-700,10500]` | Ice sea | Véu, Forja, Coração Rubro | cold mineral world and ice monoliths |
| `coracao-rubro` | `[-3900,700,11200]` | Crimson heart | Forja, Mar, Fronteira Perdida | red stellar core and orbital shells |
| `fronteira-perdida` | `[-900,-700,16600]` | Lost frontier | Abismo, Coração Rubro | sparse relay/deep-space identity |

The catalog now contains nine regional phenomena entries. They remain lightweight decorative geometry, not simulations, and are owned by their region for lifecycle disposal. The persistent planet catalog is unchanged; regional worlds are ambient bodies with no collision, orbital physics or mission interaction.

## V6.1.4.1 phenomenon audit

The active phenomenon catalog remains lightweight and region-owned. Comets now use compact nuclei plus three diffuse dust-tail layers; supernova remnants and distant galaxies use layered alpha-density planes instead of uniform natural toruses. Pilares and Véu de Aurora use irregular density curtains. Stars and compact cores remain emissive spherical markers by design and are not claimed to be volumetric stellar simulations. See `COSMIC-VISUAL-AUDIT-V6.1.4.1.md` for entity IDs, factories and remaining limitations.

## V6.1.4 visual identity refinement

Pilares Cósmicos no longer uses torus halos or opaque stretched spheres as its final landmark representation. Its landmark is a small, shared-material set of overlapping density-textured cloud lobes with alpha falloff, cavities and irregular offsets. Forja Estelar similarly uses diffuse density planes plus cloud knots rather than perfect circular gas tubes. These remain decorative, region-owned meshes and are not gameplay targets or collisions. The cosmic-phenomena catalog remains intentionally lightweight; full volumetric simulation is not claimed.

