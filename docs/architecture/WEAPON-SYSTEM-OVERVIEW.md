# Stellar Abyss — Weapon System Overview V6.1.2

## 1. Ownership and flow

Weapons are split between `Game` (fire intent, unlock gating and cooldowns), `ProjectileManager` (pool, movement and collision), enemy AI (enemy fire intent) and `Effects`/`AudioManager` (feedback).

```mermaid
flowchart LR
  Input[Mouse / touch / RMB / R] --> Game[Game.fire]
  Game -->|kind, origin, aim, damage, speed| Pool[ProjectileManager pool]
  Pool --> Sweep[Swept segment collision]
  Sweep --> Enemy[Enemy / Boss subsystem]
  Sweep --> Asteroid[Asteroid obstacle]
  Sweep --> Player[Player hit callback]
  Enemy --> Effects[Impact/explosion/shield feedback]
  Asteroid --> Effects
  Player --> Health[PlayerHealth shield/hull]
```

## 2. Weapon kinds

`WeaponKind` has four values: `laser`, `plasma`, `burst` and `enemy`.

| Kind | Input | Unlock | Damage | Interval/life | Speed | Projectile origins per trigger | Area effect |
|---|---|---:|---:|---:|---:|---:|---|
| Laser | Primary mouse / touch fire | Stage 0 | 10 | 0.13 s / 5 s | 640 + 30% player speed | 10 configured hardpoints; 10 pooled projectiles | No |
| Plasma | Secondary mouse | Weapon level 2, stage ≥2 | 105 | 0.9 s / 3 s | 340 + 30% player speed | 1 center origin | 25-unit radius; nearby target damage ×0.6 |
| Burst | `R` | Weapon level 3, stage ≥3 | 240 | 8 s / 3 s | 430 + 30% player speed | 1 center origin | 75-unit radius; nearby target damage ×0.6 |
| Enemy laser | Enemy AI | Enemy state/cooldown | 8/12/14 by scout/assault/elite | AI cooldown / 5 s | 240 | 1 enemy position | Player hit only |

The primary system therefore has **four weapon types including enemy laser**, **two player laser projectiles per primary trigger**, and **two physical primary hardpoints**. Plasma and burst are one projectile each. The two visible laser emitters are hardcoded in `Game.fire()` with `emitterX` 3.15 for the LEGO variant and 2.75 for the classic variant.

## 3. Pooling

`ProjectileManager` preallocates `CONFIG.maxProjectiles = 220` sphere meshes. `fire()` selects the first inactive projectile; if the pool is full, the shot is dropped. Mesh material and scaling are changed per shot. `clear()` deactivates all entries without disposing the pool.

The pool is shared by player and enemy projectiles. The current code does not expose a per-kind pool occupancy metric.

## 4. Collision and damage

Projectile movement stores `previous` and current position. `segmentDistanceSquared()` checks the swept segment against targets, avoiding tunneling at high projectile speed. Player projectiles can hit enemies, boss subsystems and asteroids depending on kind. Enemy projectiles check the player. Plasma/burst apply secondary area damage to nearby targets.

Player damage is routed through `Game.damage()` and `PlayerHealth.hit()`. Shield-active damage is absorbed by shield first; disabled-shield damage goes directly to hull. Shield regeneration begins after a five-second delay at 10 units per second, capped at 120.

## 5. Hardpoint evolution impact

Current `Game.fire()` is not data-driven: emitter count, offsets and the laser-only two-origin loop are directly coded. It can support more hardpoints only by changing the loop or extracting a data structure; there is no configurable hardpoint contract today.

### Estimated shot/pool impact

The table assumes a primary laser cadence of 0.13 seconds and no pool saturation. Values are analytical estimates, not benchmark results.

| Primary hardpoints | Projectiles/second | Approx. active laser projectiles at 5 s life | Relative pressure vs current 2 |
|---:|---:|---:|---:|
| 2 | 15.4 | 77 | 1.0× |
| 4 | 30.8 | 154 | 2.0× |
| 6 | 46.2 | 231 | 3.0×; exceeds practical 220 shared pool before other weapons |
| 8 | 61.5 | 308 | 4.0×; requires a larger/separate pool |
| 10 | 76.9 | 385 | 5.0×; high draw/update pressure |
| 12 | 92.3 | 462 | 6.0×; unsuitable without beam batching or a redesign |

The shared pool also serves enemy lasers, plasma and burst. Six or more laser hardpoints would therefore cause pool contention during combat unless laser visuals are batched or the pool is partitioned.

### Recommended evolution

The lowest-risk path is a typed visual hardpoint list on the player variant:

```text
Hardpoint { localPosition: Vector3; weaponMask: WeaponKind[]; muzzleScale: number }
```

Keep damage/cadence rules unchanged, share one pool per projectile class or use instanced beam visuals, and cap visible simultaneous tracers separately from hit-simulation projectiles. Do not increase hardpoints as a visual-only change without deciding whether each hardpoint represents a real damage source.

## 6. Weapon-related maturity

| Capability | State | Limitation |
|---|---|---|
| Laser/plasma/burst gameplay | Implemented | Hardcoded fire offsets |
| Enemy laser | Implemented | Same shared projectile pool |
| Swept collision | Implemented | Sphere/radius approximation |
| Area damage | Implemented | Fixed radii and ×0.6 multiplier |
| Configurable hardpoints | Implemented for 14 points | Extend list for future counts |
| Per-weapon pool budgets | Implemented | Reservations need profiling under full combat |
| Beam batching/instancing | Not implemented | One mesh per active projectile |
| Weapon telemetry | Partial | Count available; saturation not exposed |

## V6.1.3 quad-laser implementation

Arthur Comet and Gael Ray now expose four enabled laser hardpoints from `CONFIG.player.hardpoints`: inner-left, inner-right, outer-left and outer-right. `Game.fire()` converts each local tuple through the player's forward/right/up basis, so shots follow ship orientation and reticle direction. Laser damage is configured as 10 per projectile and `laserVolleyDamage` is 40, preserving the previous primary volley total.

`ProjectileManager` reserves pool slots by class: 180 laser, 70 enemy and 24 heavy (plasma/burst). This keeps four-laser continuous fire below its reserved five-second capacity while preventing enemy shots from being displaced by the player. Diagnostics expose active counts, peaks, dropped shots and capacities. Plasma Cannon and Energy Rupture rules remain unchanged.

The typed list is extensible to 6/8/10/12 hardpoints, but only four are exposed in V6.1.3. Higher counts require a new laser budget or batching decision rather than blindly increasing a global pool.

## V6.1.4 ten-hardpoint implementation

Both ship variants now expose ten enabled laser hardpoints: four forward/inner and outer points, four side-origin points, and two elevated rear-section points. Origins are transformed through the ship basis, while `Game.fire()` passes the same `player.forward` vector to every projectile; a side or rear origin therefore never creates a radial, diagonal or backward shot.

The experimental nominal volley is 10 × 10 = 100 damage. Cadence, speed, lifetime, enemy resistance and special weapons remain unchanged. The laser reservation is 480 slots: continuous fire requires `10 × ceil(5 / 0.13) = 390` active slots, leaving 90 slots of margin. Enemy and heavy reservations are independently 96 and 32. Diagnostics continue to expose active, peak and dropped counts per kind. This is a balance experiment pending owner playtest, not a final combat balance claim.

## V6.1.4.1 fourteen-hardpoint implementation

Both ship variants now expose fourteen enabled laser hardpoints. The ten V6.1.4 origins are preserved and four elevated origins (`upper-forward-left`, `upper-forward-right`, `upper-outboard-left`, `upper-outboard-right`) form a separate upper firing layer. Every origin is transformed from local coordinates through the ship basis, while projectile direction remains the common forward vector.

Laser damage remains 10 per projectile and the experimental nominal volley is `14 × 10 = 140`. Cadence, speed, lifetime, enemy resistance and special weapons are unchanged. Reserved pools are 640 laser, 96 enemy and 32 heavy projectiles. Continuous laser pressure is `14 × ceil(5 / 0.13) = 546`, leaving 94 documented laser slots of margin. Final balance remains subject to owner playtest.

## V6.1.4.2 visual separation

The four upper origins were moved farther above and laterally outward from the ten primary origins for both ship variants. Laser mesh width is reduced from `0.68` to `0.50` only to reduce optical bloom overlap in the first tens of meters. Projectile direction, collision radius, damage, cadence, speed, lifetime and pool capacities are unchanged. `Render Lab` now exposes local/world/screen hardpoint diagnostics and group labels.

## V6.1.4.3 control and hardpoint precision

The upper four origins were moved to a visibly separated vertical layer while the ten primary origins remain preserved. Arthur uses upper forward `(-1.65, 2.55, 1.85)/(1.65, 2.55, 1.85)` and upper outboard `(-3.05, 2.38, 1.25)/(3.05, 2.38, 1.25)`; Gael uses `(-1.40, 2.20, 1.60)/(1.40, 2.20, 1.60)` and `(-2.65, 2.08, 1.08)/(2.65, 2.08, 1.08)`. These are local 3D origins, not screen-space offsets, and every shot keeps the shared forward direction.

The laser pool remains 640 with 96 enemy and 32 heavy slots. The continuous-fire estimate is `14 × ceil(5 / 0.13) = 546`, leaving 94 slots of laser margin. No new pool growth was justified without a browser saturation measurement.

