# 3D Core Consolidation — V6.1.4.10

## Decision

The active game no longer carries a runtime style switch. All menu, pause, HUD and gameplay presentation uses the approved Original 3D pipeline. This reduces state branching and removes Paper-only render work from the production bundle.

## Preserved contracts

- Stable ship IDs: `lego` (Arthur), `classic` (Gael), `joy`, `fran`.
- Shared `PlayerShip`, hardpoint, projectile, shield and collision systems.
- One Babylon scene, one canvas, existing WebGL2/WebGPU selection and debug labs.
- Existing locale source of truth and immediate EN-US/PT-BR updates.
- Existing `veu-menu-settings` ship and invert-Y values.

## Preference migration

`HUD.loadMenuSettings()` still reads the historical record shape for compatibility, ignores `visualStyle`, and immediately rewrites a legacy record as version 3 with only `ship` and `invertYAxis`. A historical `draft` value therefore cannot activate a second renderer or change gameplay state.

## Removed dependency graph

```mermaid
flowchart LR
  HUD[HUD] -->|3D ship catalog| Ships[ShipCatalog / PlayerShip]
  Game[Game] --> Ships
  Game --> World[SpaceEnvironment]
  HUD --> I18N[EN-US / PT-BR]
  Legacy[Paper renderer, drawings, paper CSS/assets] -. removed .-> HUD
  Legacy -. removed .-> Game
  Legacy -. removed .-> World
```

## Recovery

The pre-change archive is `backups/STELLAR-ABYSS-V6.1.4.9-pre-3d-core-consolidation.tar.gz`. It was extracted and verified by file list and hash comparison before source removal. The archive is intentionally local and untracked; no remote operation was used.

## Limitations

Browser visual validation was not part of the completed local checks in this pass. The existing Babylon shader 404 debt and black-triangle debt remain separately documented. This change does not claim artistic approval; it only consolidates the active architecture and reports reproducible build/test results.
