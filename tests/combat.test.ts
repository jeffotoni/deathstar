import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3, NullEngine, Scene, TransformNode } from '@babylonjs/core';

Object.defineProperty(globalThis, 'location', { value: { search: '' }, configurable: true });
const { PlayerHealth } = await import('../src/player/PlayerHealth.ts');
const { segmentDistanceSquared, ProjectileManager, cosmicSplashDamage } = await import('../src/weapons/ProjectileManager.ts');
const { ProgressionManager } = await import('../src/progression/ProgressionManager.ts');
const { AssetManager } = await import('../src/core/AssetManager.ts');
const { CapitalShip } = await import('../src/boss/CapitalShip.ts');
const { PlayerShip, progressiveSteering } = await import('../src/player/PlayerShip.ts');
const { CONFIG } = await import('../src/config.ts');
const { Effects } = await import('../src/effects/Effects.ts');
const { Subsystem } = await import('../src/boss/CapitalShip.ts');
const { Enemy, EnemyManager, projectedModelHeightPixels } = await import('../src/enemies/EnemyManager.ts');
const { SOLAR_DANGER_RADIUS, solarHeatAtDistance, planetarySurfaceField, celestialSurfaceDistance, classifyOrbitalRegion, NARIS_SAFE_APPROACH_CLEARANCE, NARIS_ORBITAL_REGION_DISTANCE, NARIS_ORBITAL_APPROACH_DISTANCE, SPACE_REGION_DEFINITIONS, COSMIC_PHENOMENA_CATALOG } = await import('../src/world/SpaceEnvironment.ts');
const { REPAIR_PICKUP_DEFINITIONS, PickupManager, deterministicDropRoll, rollRepairDrop } = await import('../src/gameplay/pickups/RepairPickup.ts');

test('orbital navigation reports surface distance and stable Náris region bands', () => {
  const center = new Vector3(2700, 650, 4800);
  const radius = 1300;
  assert.equal(celestialSurfaceDistance(center.add(new Vector3(radius + 180, 0, 0)), center, radius), 180);
  assert.equal(classifyOrbitalRegion(NARIS_ORBITAL_APPROACH_DISTANCE + 1), 'deep-space');
  assert.equal(classifyOrbitalRegion(NARIS_ORBITAL_APPROACH_DISTANCE), 'planetary-approach');
  assert.equal(classifyOrbitalRegion(NARIS_ORBITAL_REGION_DISTANCE), 'orbital-region');
  assert.ok(NARIS_SAFE_APPROACH_CLEARANCE > 0, 'the safe approach clearance remains explicit');
});

test('expanding universe catalog stays deterministic and extensible', () => {
  assert.deepEqual(SPACE_REGION_DEFINITIONS.slice(0, 4).map(region => region.id), ['limiar', 'pilares-cosmicos', 'forja-estelar', 'abismo-profundo']);
  assert.equal(SPACE_REGION_DEFINITIONS.length, 8, 'V6.1.3 registers the four original and four expanded regions');
  assert.ok(SPACE_REGION_DEFINITIONS.every(region => region.activationRadius > 0 && region.preloadRadius > region.activationRadius && region.unloadRadius > region.preloadRadius && region.palette.length === 3));
  assert.ok(COSMIC_PHENOMENA_CATALOG.length >= 9, 'regional identities have deterministic phenomena entries');
  assert.ok(COSMIC_PHENOMENA_CATALOG.every(item => SPACE_REGION_DEFINITIONS.some(region => region.id === item.regionId)), 'phenomena reference declared regions');
  assert.ok(SPACE_REGION_DEFINITIONS.every(region => region.neighbors.length > 0), 'every region has a branch connection');
});

test('all four ships begin and hold the 42 m/s cruise speed on desktop and mobile', () => {
  const engine = new NullEngine(); const scene = new Scene(engine); const assets = new AssetManager(scene);
  try {
    for (const variant of ['lego', 'classic', 'joy', 'fran'] as const) {
      const player = new PlayerShip(assets, variant);
      assert.equal(player.speed, 42, `${variant} starts at 42 m/s`);
      assert.equal(player.throttle, 42, `${variant} throttle starts at 42 m/s`);
      const desktop = { mouseX: 0, mouseY: 0, joystickActive: false, mobileModeActive: false, down: () => false, consume: () => false };
      for (let frame = 0; frame < 30; frame++) player.update(1 / 60, desktop as never);
      assert.equal(player.speed, 42, `${variant} holds 42 m/s with neutral desktop input`);
      player.speed = 42;
      const mobile = { mouseX: 0, mouseY: 0, joystickActive: false, mobileModeActive: true, down: () => false, consume: () => false };
      for (let frame = 0; frame < 30; frame++) player.update(1 / 60, mobile as never);
      assert.equal(player.speed, 42, `${variant} holds 42 m/s at mobile cruise`);
    }
    assert.equal(CONFIG.player.minSpeed, 24, 'minimum speed permits the requested initial cruise');
  } finally { engine.dispose(); }
});

test('shield visual keeps a transparent center and an independent Fresnel rim', () => {
  const engine = new NullEngine(); const scene = new Scene(engine); const assets = new AssetManager(scene);
  try {
    for (const variant of ['lego', 'classic', 'joy', 'fran'] as const) {
      const player = new PlayerShip(assets, variant);
      const balanced = player.shieldDebugSnapshot();
      assert.equal(balanced.alphaMode, 1, `${variant} adds light without darkening the scene`);
      assert.equal(balanced.transparencyMode, 2);
      assert.equal(balanced.colorWriteDisabled, false, `${variant} draws the actual surface`);
      assert.equal(balanced.outlineEnabled, false, `${variant} does not rely on a silhouette stroke`);
      assert.equal(balanced.backFaceCulling, true);
      assert.equal(balanced.depthWrite, false);
      assert.equal(balanced.centerAlpha, 0);
      assert.equal(balanced.edgeIntensity, .48);
      assert.equal(balanced.fresnelPower, 2.1);
      assert.equal(balanced.surfaceCount, 1);
      assert.equal(balanced.shellEnabled, false);
      const energy = player.health.shield;
      player.toggleShield();
      assert.equal(player.shieldDebugSnapshot().shellEnabled, true);
      player.shieldImpact();
      assert.ok(player.shieldDebugSnapshot().impactFlash > 0);
      assert.equal(player.health.shield, energy, 'visual impact does not apply damage');
      const bright = player.setShieldDebugPreset('SHIELD_BRIGHT');
      assert.ok(bright.fresnelPower < balanced.fresnelPower && bright.edgeIntensity > balanced.edgeIntensity);
      assert.equal(bright.centerAlpha, 0);
      const solid = player.setShieldDebugMode('solid');
      assert.equal(solid.debugMode, 'solid');
      assert.equal(solid.alphaMode, 2, 'solid diagnostic uses conventional blending');
      const restored = player.setShieldDebugMode('normal');
      assert.equal(restored.debugMode, 'normal', `${variant} restores the transparent production material`);
      assert.equal(restored.centerAlpha, bright.centerAlpha, `${variant} restores the selected Fresnel preset after diagnostics`);
      const material = scene.getMaterialByName(balanced.material);
      assert.ok(material);
      player.root.dispose();
      assert.ok(!scene.materials.includes(material), 'owned shield material is disposed on ship replacement');
      assert.equal(scene.meshes.filter(mesh => mesh.name === 'player shield bubble').length, 0);
    }
  } finally { engine.dispose(); }
});

test('repair health is bounded, partial and cannot revive a destroyed ship', () => {
  const health = new PlayerHealth();
  health.hull = 32;
  assert.equal(health.repair(REPAIR_PICKUP_DEFINITIONS.core.amount), 35);
  assert.equal(health.hull, 67);
  assert.equal(health.repair(REPAIR_PICKUP_DEFINITIONS.nanite.amount), 33);
  assert.equal(health.hull, CONFIG.player.hull);
  assert.equal(health.repair(10), 0, 'full integrity does not consume repair value');
  health.hull = 0;
  assert.equal(health.repair(50), 0, 'repair cannot revive a destroyed ship');
});

test('repair drops are deterministic and mutually exclusive by enemy class', () => {
  assert.equal(rollRepairDrop('scout', 0.239), 'cell');
  assert.equal(rollRepairDrop('scout', 0.24), undefined);
  assert.equal(rollRepairDrop('assault', 0.01), 'core');
  assert.equal(rollRepairDrop('assault', 0.10), 'cell');
  assert.equal(rollRepairDrop('elite', 0.01), 'nanite');
  assert.equal(rollRepairDrop('elite', 0.10), 'core');
  assert.equal(rollRepairDrop('elite', 0.25), 'core');
  assert.equal(rollRepairDrop('elite', 0.65), 'cell');
  assert.equal(rollRepairDrop('elite', 0.7), undefined);
  assert.equal(deterministicDropRoll(42), deterministicDropRoll(42));
  assert.ok(deterministicDropRoll(42) >= 0 && deterministicDropRoll(42) < 1);
});

test('repair pickup pool collects by swept proximity and respects its active cap', () => {
  const engine = new NullEngine(); const scene = new Scene(engine); const assets = new AssetManager(scene);
  try {
    const manager = new PickupManager(assets, 2);
    assert.equal(manager.spawn('cell', new Vector3(7, 0, 0)), true);
    assert.equal(manager.spawn('core', new Vector3(30, 0, 0)), true);
    assert.equal(manager.spawn('nanite', new Vector3(40, 0, 0)), false, 'active pickup cap is enforced');
    let restored = 0;
    manager.update(0.016, Vector3.Zero(), () => 0);
    manager.update(0.016, new Vector3(8, 0, 0), (_kind, amount) => { restored += amount; return amount; });
    assert.equal(restored, 15);
    assert.equal(manager.diagnostics.active, 1);
    manager.clear();
    assert.equal(manager.diagnostics.active, 0);
  } finally { engine.dispose(); }
});

test('repair balance exposes the V6.1.4.3 values, lifetime and valid-resource locator', () => {
  assert.deepEqual(REPAIR_PICKUP_DEFINITIONS.cell, { amount: 15, lifetime: 120 });
  assert.deepEqual(REPAIR_PICKUP_DEFINITIONS.core, { amount: 35, lifetime: 120 });
  assert.deepEqual(REPAIR_PICKUP_DEFINITIONS.nanite, { amount: 60, lifetime: 120 });
  const engine = new NullEngine(); const scene = new Scene(engine); const assets = new AssetManager(scene);
  try {
    const manager = new PickupManager(assets, 2);
    manager.spawn('nanite', new Vector3(80, 0, 0));
    assert.equal(manager.nearestValid(Vector3.Zero(), 100, 100), undefined, 'full hull hides repair locator');
    const nearest = manager.nearestValid(Vector3.Zero(), 20, 100);
    assert.equal(nearest?.kind, 'nanite');
    assert.equal(nearest?.distance, 80);
    manager.update(119.9, Vector3.Zero(), () => 0, false);
    assert.equal(manager.diagnostics.active, 1);
    manager.update(0.2, Vector3.Zero(), () => 0, false);
    assert.equal(manager.diagnostics.active, 0, 'resources expire after active gameplay lifetime');
  } finally { engine.dispose(); }
});

test('enemy presentation profiles keep each silhouette readable at engagement range', () => {
  const fov = 0.92;
  for (const kind of ['scout', 'assault', 'elite'] as const) {
    const profile = CONFIG.enemies.presentation[kind];
    const apparentHeight = projectedModelHeightPixels(5.8 * profile.visualScale, profile.combatRange, 1080, fov);
    assert.ok(apparentHeight >= 30, `${kind} projects at least 30px at engagement range (${apparentHeight.toFixed(1)}px)`);
    assert.ok(profile.speed < 100, `${kind} keeps a readable sub-100 m/s approach speed`);
    assert.ok(profile.combatRange >= 260 && profile.combatRange <= 380, `${kind} engagement range stays inside the combat window`);
  }
  assert.ok(CONFIG.enemies.presentation.minPassDistance > 150, 'enemies receive a deliberate pass distance before repositioning');
  assert.ok(CONFIG.enemies.presentation.maxDistance > CONFIG.enemies.presentation.minPassDistance, 'combat volume has a bounded recovery distance');
  assert.notEqual(CONFIG.enemies.presentation.scout.visualScale, CONFIG.enemies.presentation.assault.visualScale, 'enemy classes keep distinct presentation scales');
  assert.notEqual(CONFIG.enemies.presentation.assault.speed, CONFIG.enemies.presentation.elite.speed, 'enemy classes keep distinct approach speeds');
});

test('enemy +Z nose faces its target, approaches, and can fire during attack', () => {
  const engine = new NullEngine(); const scene = new Scene(engine); const assets = new AssetManager(scene);
  try {
    const shots = new ProjectileManager(assets); const manager = new EnemyManager(assets, shots);
    const player = new PlayerShip(assets);
    assert.equal(player.shieldVisible, false, 'shield starts hidden');
    assert.equal(player.toggleShield(), true, 'V reveals the shield');
    assert.equal(player.toggleShield(), false, 'V hides the shield again');
    for (const facing of [Vector3.Forward(), new Vector3(0, 0, -1), Vector3.Up(), new Vector3(0, -1, 0), new Vector3(1, 0.4, -0.7).normalize()]) {
      const enemy = new Enemy('scout', assets, new Vector3(0, 0, 400), facing);
      enemy.root.computeWorldMatrix(true);
      assert.ok(Vector3.Dot(enemy.root.getDirection(Vector3.Forward()), facing) > 0.999, 'visual nose must match requested facing');
      enemy.root.dispose();
    }
    const enemy = new Enemy('scout', assets, new Vector3(0, 0, 400), new Vector3(0, 0, -1));
    enemy.age = 3; enemy.cooldown = 0; manager.enemies.push(enemy);
    const initialDistance = Vector3.Distance(enemy.position, player.position);
    manager.update(1 / 60, player);
    assert.equal(shots.count, 0, 'enemy telegraph must precede the shot');
    for (let i = 0; i < 60; i++) {
      enemy.root.computeWorldMatrix(true);
      manager.update(1 / 60, player);
    }
    assert.ok(Vector3.Distance(enemy.position, player.position) < initialDistance - 50, 'chase must close distance');
    assert.ok(shots.count > 0, 'aligned enemy must attack');
  } finally { engine.dispose(); }
});

test('rear enemies recover toward the combat volume without firing from behind', () => {
  const engine = new NullEngine(); const scene = new Scene(engine); const assets = new AssetManager(scene);
  try {
    const shots = new ProjectileManager(assets); const manager = new EnemyManager(assets, shots); const player = new PlayerShip(assets);
    const enemy = new Enemy('scout', assets, new Vector3(0, 0, -280), Vector3.Forward());
    enemy.age = 3; enemy.cooldown = 0; manager.enemies.push(enemy);
    const initialForwardDistance = Vector3.Dot(enemy.position.subtract(player.position), player.forward);
    for (let i = 0; i < 60; i++) manager.update(1 / 60, player);
    const finalForwardDistance = Vector3.Dot(enemy.position.subtract(player.position), player.forward);
    assert.ok(finalForwardDistance > initialForwardDistance, 'rear enemies must move back toward the readable combat volume');
    assert.equal(shots.count, 0, 'rear enemies must not fire while recovering');
  } finally { engine.dispose(); }
});

test('arrow controls map to opposite horizontal and vertical directions', () => {
  const engine = new NullEngine(); const scene = new Scene(engine); const assets = new AssetManager(scene);
  try {
    const makeInput = (active: string) => ({ mouseX: 0, mouseY: 0, down: (code: string) => code === active, consume: () => false });
    const left = new PlayerShip(assets); const leftInput = makeInput('ArrowLeft');
    const right = new PlayerShip(assets); const rightInput = makeInput('ArrowRight');
    const up = new PlayerShip(assets); const upInput = makeInput('ArrowUp');
    const down = new PlayerShip(assets); const downInput = makeInput('ArrowDown');
    for (let i = 0; i < 30; i++) {
      left.update(1 / 60, leftInput as never); right.update(1 / 60, rightInput as never);
      up.update(1 / 60, upInput as never); down.update(1 / 60, downInput as never);
      left.root.computeWorldMatrix(true); right.root.computeWorldMatrix(true); up.root.computeWorldMatrix(true); down.root.computeWorldMatrix(true);
    }
    assert.ok(left.forward.x < -0.4 && right.forward.x > 0.4, 'left and right arrows must turn in the visible direction');
    assert.ok(up.forward.y > 0.4 && down.forward.y < -0.4, 'up and down arrows must pitch in the visible direction');
  } finally { engine.dispose(); }
});

test('flight steering uses a progressive fine-control curve and stabilizes when centered', () => {
  assert.equal(progressiveSteering(0), 0);
  assert.ok(Math.abs(progressiveSteering(0.18)) < 0.18, 'small input must be reduced near center');
  assert.ok(Math.abs(progressiveSteering(0.82)) < 0.82, 'medium input must retain progressive headroom');
  assert.equal(progressiveSteering(1), 1, 'full input must preserve rapid manoeuvres');
  assert.equal(progressiveSteering(-0.18), -progressiveSteering(0.18), 'the curve must be symmetric');

  const engine = new NullEngine(); const scene = new Scene(engine); const assets = new AssetManager(scene);
  try {
    const makeInput = (mouseX: number, mouseY = 0) => ({ mouseX, mouseY, joystickActive: false, mobileModeActive: false, down: () => false, consume: () => false });
    const fine = new PlayerShip(assets); const broad = new PlayerShip(assets);
    for (let i = 0; i < 12; i++) {
      fine.update(1 / 60, makeInput(0.18) as never);
      broad.update(1 / 60, makeInput(0.82) as never);
    }
    assert.ok(Math.abs(fine.forward.x) < Math.abs(broad.forward.x) * 0.35, 'near-center input must allow smaller yaw corrections');

    const settled = fine.forward.clone();
    for (let i = 0; i < 120; i++) fine.update(1 / 60, makeInput(0) as never);
    assert.ok(Vector3.Dot(settled, fine.forward) > 0.999, 'neutral input must settle without oscillation');
  } finally { engine.dispose(); }
});

test('flight steering remains stable for stationary and moving targets across frame rates', () => {
  const engine = new NullEngine(); const scene = new Scene(engine); const assets = new AssetManager(scene);
  try {
    const simulate = (dt: number) => {
      const player = new PlayerShip(assets);
      const input = { mouseX: 0.42, mouseY: -0.18, joystickActive: false, mobileModeActive: false, down: () => false, consume: () => false };
      for (let elapsed = 0; elapsed < 1; elapsed += dt) player.update(dt, input as never);
      return player.forward.clone();
    };
    const at60 = simulate(1 / 60); const at30 = simulate(1 / 30);
    assert.ok(Vector3.Dot(at60, at30) > 0.998, 'the same steering input must be frame-rate independent');

    const player = new PlayerShip(assets);
    const movingTarget = new Vector3(42, 0, 420);
    const input = { mouseX: 0, mouseY: 0, joystickActive: false, mobileModeActive: false, down: () => false, consume: () => false };
    for (let frame = 0; frame < 120; frame++) {
      movingTarget.x = Math.sin(frame * 0.035) * 42;
      const lateralError = movingTarget.x - player.position.x;
      input.mouseX = Math.max(-0.34, Math.min(0.34, lateralError / 120));
      player.update(1 / 60, input as never);
    }
    const movingDirection = movingTarget.subtract(player.position).normalize();
    assert.ok(Vector3.Dot(player.forward, movingDirection) > 0.9, 'manual fine corrections must keep a moving target in the natural flight cone');
    assert.ok(CONFIG.player.desktopYawSensitivity !== CONFIG.player.desktopPitchSensitivity);
    assert.ok(CONFIG.player.mobileYawSensitivity !== CONFIG.player.mobilePitchSensitivity);
  } finally { engine.dispose(); }
});

test('damage consumes shields first, spills into hull, and respects regeneration delay', () => {
  const health = new PlayerHealth();
  health.hit(140); assert.equal(health.shield, 0); assert.equal(health.hull, 80);
  health.update(4); assert.equal(health.shield, 0);
  health.update(2); assert.equal(health.shield, 20); assert.equal(health.hull, 80);
  health.hit(200); assert.equal(health.hull, 0);
});

test('disabled shield sends damage directly to the hull and does not regenerate', () => {
  const health = new PlayerHealth();
  health.hit(30, false);
  assert.equal(health.shield, 120);
  assert.equal(health.hull, 70);
  health.update(6, false);
  assert.equal(health.shield, 120);
});

test('swept collision catches targets crossed between frames', () => {
  assert.equal(segmentDistanceSquared(new Vector3(0, 0, 0), new Vector3(0, 0, 100), new Vector3(0, 3, 45)), 9);
  assert.equal(segmentDistanceSquared(Vector3.Zero(), Vector3.Zero(), new Vector3(4, 0, 0)), 16);
  assert.equal(segmentDistanceSquared(Vector3.Zero(), new Vector3(0, 0, 10), new Vector3(0, 0, 20)), 100);
});

test('mission unlocks weapons at correct stages and fast mode changes progression only', () => {
  const mission = new ProgressionManager(); const stages: number[] = [];
  mission.onStage = stage => stages.push(stage);
  assert.equal(mission.weaponLevel, 1);
  assert.equal(mission.weaponUnlockRemaining(2), 145);
  assert.equal(mission.weaponUnlockRemaining(3), 240);
  mission.update(145); assert.equal(mission.stage, 2); assert.equal(mission.weaponLevel, 2);
  assert.equal(mission.weaponUnlockRemaining(2), 0);
  assert.equal(mission.weaponUnlockRemaining(3), 95);
  mission.update(95); assert.equal(mission.weaponLevel, 3);
  assert.equal(mission.weaponUnlockRemaining(3), 0);
  mission.update(135); assert.equal(mission.stage, 5); assert.deepEqual(stages, [2, 3, 5]);
  const fast = new ProgressionManager(); fast.fast = true; fast.update(10);
  assert.equal(fast.elapsed, 40); assert.equal(fast.nextSpawn, -3);
});

test('weapon test mode unlocks every weapon immediately with bounded faster cooldowns', async () => {
  const { WEAPON_TEST_COOLDOWNS } = await import('../src/progression/ProgressionManager.ts');
  const normal = new ProgressionManager();
  const testMode = new ProgressionManager(true);
  assert.equal(normal.weaponLevel, 1, 'normal missions retain the original unlock progression');
  assert.equal(testMode.weaponLevel, 3, 'test mode exposes Plasma and Energy Rupture at mission start');
  assert.equal(testMode.weaponUnlockRemaining(2), 0);
  assert.equal(testMode.weaponUnlockRemaining(3), 0);
  assert.ok(WEAPON_TEST_COOLDOWNS.plasma > 0 && WEAPON_TEST_COOLDOWNS.plasma < CONFIG.weapons.plasmaInterval);
  assert.ok(WEAPON_TEST_COOLDOWNS.burst > 0 && WEAPON_TEST_COOLDOWNS.burst < CONFIG.weapons.burstInterval);
  assert.ok(WEAPON_TEST_COOLDOWNS.plasma >= 0.35 && WEAPON_TEST_COOLDOWNS.burst >= 1,
    'minimum intervals keep the shared heavy-projectile pool bounded');
});

test('real projectile pool applies impact, splash, and enemy damage without tunneling', () => {
  const engine = new NullEngine(); const scene = new Scene(engine);
  const shots = new ProjectileManager(new AssetManager(scene));
  const target = new Subsystem(1, 'target', new TransformNode('target', scene), 0, 200);
  target.node.position.set(0, 0, 50); target.node.computeWorldMatrix(true); target.radius = 4;
  const splash = new Subsystem(2, 'splash', new TransformNode('splash', scene), 0, 200);
  splash.node.position.set(70, 0, 50); splash.node.computeWorldMatrix(true); splash.radius = 4;
  shots.fire(Vector3.Zero(), Vector3.Forward(), 'plasma', 100, 1000);
  shots.update(0.1, [target, splash], new Vector3(0, 500, 0));
  shots.update(0.2, [target, splash], new Vector3(0, 500, 0));
  assert.equal(target.health, 100); assert.equal(splash.health, 60, 'secondary damage falls off from 280 at center to 140 at half the 140-unit radius'); assert.equal(shots.count, 0);
  let damage = 0; shots.onPlayerHit = value => damage += value;
  shots.fire(Vector3.Zero(), Vector3.Forward(), 'enemy', 12, 1000);
  shots.update(0.1, [], new Vector3(0, 0, 45)); assert.equal(damage, 12);
  engine.dispose();
});

test('cosmic weapons apply configured radial falloff to 5, 10, 20 and 30 targets without a target cap', () => {
  assert.equal(CONFIG.weapons.plasmaDamage, 350);
  assert.equal(CONFIG.weapons.plasmaSplashDamage, 280);
  assert.equal(CONFIG.weapons.plasmaRadius, 140);
  assert.equal(CONFIG.weapons.burstDamage, 700);
  assert.equal(CONFIG.weapons.burstSplashDamage, 560);
  assert.equal(CONFIG.weapons.burstRadius, 320);
  assert.equal(cosmicSplashDamage('plasma', 0), 280);
  assert.equal(cosmicSplashDamage('plasma', 140), 0);
  assert.equal(cosmicSplashDamage('burst', 320), 0);
  const engine = new NullEngine(); const scene = new Scene(engine); const shots = new ProjectileManager(new AssetManager(scene));
  try {
    for (const kind of ['plasma', 'burst'] as const) {
      const directDamage = kind === 'plasma' ? CONFIG.weapons.plasmaDamage : CONFIG.weapons.burstDamage;
      const splashDamage = kind === 'plasma' ? CONFIG.weapons.plasmaSplashDamage : CONFIG.weapons.burstSplashDamage;
      const radius = kind === 'plasma' ? CONFIG.weapons.plasmaRadius : CONFIG.weapons.burstRadius;
      for (const count of [5, 10, 20, 30]) {
        const targets = Array.from({ length: count }, (_, index) => ({
          id: index + 1, position: index === 0 ? new Vector3(0, 0, 1) : new Vector3(Math.cos(index) * radius * 0.2, Math.sin(index) * radius * 0.2, 1),
          radius: 0, health: 100, received: 0, name: 'formation target', hits: 0,
          hit(damage: number) { this.hits++; this.received += damage; this.health = Math.max(0, this.health - damage); },
        }));
        let detonations = 0; shots.onDetonation = () => detonations++;
        shots.fire(Vector3.Zero(), Vector3.Forward(), kind, directDamage, 100);
        shots.update(0.01, targets, new Vector3(0, 1000, 0));
        for (let frame = 0; frame < 80; frame++) shots.update(0.01, targets, new Vector3(0, 1000, 0));
        assert.equal(detonations, 1, `${kind} detonates once for the ${count}-target formation`);
        assert.equal(targets.filter(target => target.hits > 0).length, count, `${kind} affects every eligible target, with no 18/24-target truncation`);
        assert.equal(targets.filter(target => target.health <= 0).length, count, `${kind} can destroy the entire ${count}-enemy formation when HP fits its damage`);
        assert.equal(targets[0].received, directDamage, 'direct-hit target receives direct damage only, not a second splash hit');
        assert.ok(targets.slice(1).every(target => Math.abs(target.received - splashDamage * 0.8) < 0.001), 'secondary damage uses radial falloff for every other target');
      }
    }
  } finally { engine.dispose(); }
});

test('cosmic detonations keep targets outside the radius safe and deduplicate target IDs', () => {
  const engine = new NullEngine(); const scene = new Scene(engine); const shots = new ProjectileManager(new AssetManager(scene));
  try {
    const direct = { id: 1, position: new Vector3(0, 0, 1), radius: 0, health: 2000, name: 'direct', hits: 0, hit(damage: number) { this.hits++; this.health -= damage; } };
    const edge = { id: 2, position: new Vector3(139, 0, 1), radius: 0, health: 2000, name: 'edge', hits: 0, hit(damage: number) { this.hits++; this.health -= damage; } };
    const outside = { id: 3, position: new Vector3(141, 0, 1), radius: 0, health: 2000, name: 'outside', hits: 0, hit(damage: number) { this.hits++; this.health -= damage; } };
    shots.fire(Vector3.Zero(), Vector3.Forward(), 'plasma', CONFIG.weapons.plasmaDamage, 100);
    shots.update(0.01, [direct, edge, edge, outside], Vector3.Up());
    for (let frame = 0; frame < 60; frame++) shots.update(0.01, [direct, edge, edge, outside], Vector3.Up());
    assert.equal(direct.health, 1650);
    assert.equal(edge.hits, 1, 'duplicate entries cannot apply splash twice');
    assert.ok(edge.health < 2000 && edge.health > 1650, 'the edge target receives a small, positive falloff amount');
    assert.equal(outside.health, 2000, 'target beyond the exact visual/damage radius is untouched');
  } finally { engine.dispose(); }
});

test('secondary damage arrives in order with the expanding visual front', () => {
  const engine = new NullEngine(); const scene = new Scene(engine); const shots = new ProjectileManager(new AssetManager(scene));
  try {
    const makeTarget = (id: number, x: number) => ({
      id, position: new Vector3(x, 0, 1), radius: 0, health: 2000, name: `wave target ${id}`, hits: 0,
      hit(damage: number) { this.hits++; this.health -= damage; },
    });
    const direct = makeTarget(1, 0), near = makeTarget(2, 50), far = makeTarget(3, 120);
    shots.fire(Vector3.Zero(), Vector3.Forward(), 'plasma', CONFIG.weapons.plasmaDamage, 100);
    shots.update(0.01, [direct, near, far], Vector3.Up());
    shots.update(0.19, [direct, near, far], Vector3.Up());
    assert.equal(near.hits, 0, 'the wave has not reached the 50-unit target at 0.20 s');
    shots.update(0.03, [direct, near, far], Vector3.Up());
    assert.equal(near.hits, 1, 'the wave applies damage as it reaches the nearer target');
    assert.equal(far.hits, 0, 'the farther target remains untouched until the visible front reaches it');
    shots.update(0.3, [direct, near, far], Vector3.Up());
    assert.equal(far.hits, 1, 'the expanding wave reaches the farther target within the configured radius');
  } finally { engine.dispose(); }
});

test('cosmic area damage is applied against each enemy class health without bypassing its resistance', () => {
  const engine = new NullEngine(); const scene = new Scene(engine); const assets = new AssetManager(scene); const shots = new ProjectileManager(assets);
  try {
    const direct = new Enemy('scout', assets, new Vector3(0, 0, 1), Vector3.Forward());
    const assault = new Enemy('assault', assets, new Vector3(70, 0, 1), Vector3.Forward());
    const elite = new Enemy('elite', assets, new Vector3(80, 0, 1), Vector3.Forward());
    assert.deepEqual([direct.maxHealth, assault.maxHealth, elite.maxHealth], [60, 150, 110]);
    shots.fire(Vector3.Zero(), Vector3.Forward(), 'plasma', CONFIG.weapons.plasmaDamage, 100);
    shots.update(0.01, [direct, assault, elite], Vector3.Up());
    for (let frame = 0; frame < 60; frame++) shots.update(0.01, [direct, assault, elite], Vector3.Up());
    assert.equal(direct.health, 0, 'direct Plasma damage destroys the scout');
    assert.ok(assault.health > 0 && assault.health < assault.maxHealth, 'radial falloff damages but does not automatically erase the heavier assault');
    assert.equal(elite.health, 0, 'the nearer elite takes enough secondary damage to be destroyed');
  } finally { engine.dispose(); }
});

test('plasma and rupture projectiles reach distant encounters before expiring', () => {
  const engine = new NullEngine(); const scene = new Scene(engine); const shots = new ProjectileManager(new AssetManager(scene));
  try {
    for (const [kind, speed, distance] of [['plasma', CONFIG.weapons.plasmaSpeed, 1500], ['burst', 430, 1650]] as const) {
      const target = { id: 1, position: new Vector3(0, 0, distance), radius: 5, health: 2000, name: 'distant target', hits: 0, hit(damage: number) { this.hits++; this.health -= damage; } };
      let detonations = 0; shots.onDetonation = () => detonations++;
      shots.fire(Vector3.Zero(), Vector3.Forward(), kind, kind === 'plasma' ? CONFIG.weapons.plasmaDamage : CONFIG.weapons.burstDamage, speed);
      for (let frame = 0; frame < 600 && shots.count > 0; frame++) shots.update(0.01, [target], Vector3.Up());
      assert.equal(target.hits, 1, `${kind} sweeps into and damages a target at ${distance} units`);
      assert.equal(detonations, 1, `${kind} produces one detonation at long range`);
    }
  } finally { engine.dispose(); }
});

test('energy rupture splash respects the active Obelisk phase target list', () => {
  const engine = new NullEngine(); const scene = new Scene(engine); const assets = new AssetManager(scene);
  try {
    const boss = new CapitalShip(assets, new PlayerShip(assets));
    const shots = new ProjectileManager(assets);
    const active = boss.targets;
    const inactive = boss.parts.find(part => part.phase === 1)!;
    const origin = active[0].position.subtract(Vector3.Forward().scale(10));
    const inactiveHealth = inactive.health;
    shots.fire(origin, Vector3.Forward(), 'burst', CONFIG.weapons.burstDamage, 100);
    shots.update(0.1, active, Vector3.Up());
    for (let frame = 0; frame < 60; frame++) shots.update(0.01, active, Vector3.Up());
    assert.equal(active[0].health, 0, 'the direct hit applies rupture damage to an active phase subsystem');
    assert.ok(active[1].health < active[1].maxHealth, 'the current phase neighbor can receive the area shockwave');
    assert.equal(inactive.health, inactiveHealth, 'the blast cannot bypass the existing boss phase gate');
    boss.dispose();
  } finally { engine.dispose(); }
});

test('pooled cosmic blast visuals expand to the same configured radius as their damage areas', () => {
  const engine = new NullEngine(); const scene = new Scene(engine); const effects = new Effects(new AssetManager(scene));
  try {
    effects.cosmicDetonation(new Vector3(12, 3, 9), 'plasma', CONFIG.weapons.plasmaRadius);
    effects.update(0.29);
    let visual = effects.debugSnapshot().cosmicBlasts[0];
    assert.equal(visual.kind, 'plasma');
    assert.equal(visual.radius, CONFIG.weapons.plasmaRadius);
    assert.ok(Math.abs(visual.shellScale[0] - CONFIG.weapons.plasmaRadius * 0.5) < 2, 'plasma shell expands to the 140-unit gameplay area');
    effects.update(0.4);
    effects.cosmicDetonation(Vector3.Zero(), 'burst', CONFIG.weapons.burstRadius);
    effects.update(0.38);
    visual = effects.debugSnapshot().cosmicBlasts.find(item => item.kind === 'burst')!;
    assert.equal(visual.radius, CONFIG.weapons.burstRadius);
    assert.ok(Math.abs(visual.shellScale[0] - CONFIG.weapons.burstRadius * 0.5) < 2, 'rupture field expands to the 320-unit gameplay area');
    assert.equal(visual.ringCount, 0, 'rupture uses a continuous spherical shader instead of solid torus rings');
    assert.equal(visual.shellEnabled, true);
    assert.equal(visual.propagationDuration, CONFIG.weapons.burstExpansionDuration);
  } finally { engine.dispose(); }
});

test('lasers and plasma can destroy environment obstacles without changing player collision rules', () => {
  const engine = new NullEngine(); const scene = new Scene(engine); const assets = new AssetManager(scene);
  try {
    const shots = new ProjectileManager(assets); const asteroid = {
      id: 20000, position: new Vector3(0, 0, 50), radius: 12, health: 125, name: 'ASTEROID',
      hit(damage: number) { this.health = Math.max(0, this.health - damage); },
    };
    const initialHealth = asteroid.health;
    shots.fire(Vector3.Zero(), Vector3.Forward(), 'laser', 20, 1000);
    shots.update(0.1, [], new Vector3(0, 500, 0), [asteroid]);
    assert.equal(asteroid.health, initialHealth - 20, 'laser damages but does not necessarily destroy a large asteroid');
    shots.fire(Vector3.Zero(), Vector3.Forward(), 'plasma', 105, 1000);
    shots.update(0.1, [], new Vector3(0, 500, 0), [asteroid]);
    assert.equal(asteroid.health, 0, 'plasma can finish the asteroid');
  } finally { engine.dispose(); }
});

test('capital ship gates subsystems and completes only after destruction sequence', () => {
  const engine = new NullEngine(); const scene = new Scene(engine); const assets = new AssetManager(scene);
  const player = new PlayerShip(assets); const boss = new CapitalShip(assets, player);
  const shots = new ProjectileManager(assets); const effects = new Effects(assets);
  let destroyed = 0; const phases: number[] = []; let finaleBursts = 0; let finalExplosion = 0;
  boss.onSubsystemDestroyed = () => destroyed++;
  boss.onPhase = () => phases.push(boss.phase);
  boss.onFinale = (_position, _intensity, final) => { finaleBursts++; if (final) finalExplosion++; };
  assert.equal(boss.targets.length, 2); assert.ok(boss.targets.every(t => t.phase === 0));
  for (let phase = 0; phase < 4; phase++) {
    assert.equal(boss.phase, phase);
    for (const target of boss.targets) target.hit(1000);
    boss.update(1 / 60, player, shots, effects);
  }
  assert.equal(boss.phase, 4); assert.equal(boss.complete, false);
  assert.equal(destroyed, 7); assert.deepEqual(phases, [1, 2, 3, 4]);
  for (let i = 0; i < 430; i++) boss.update(1 / 60, player, shots, effects);
  assert.equal(boss.complete, true);
  assert.ok(finaleBursts > 1); assert.equal(finalExplosion, 1);
  engine.dispose();
});

test('solar heat stays safe at distance and reaches maximum inside the exclusion zone', () => {
  assert.equal(solarHeatAtDistance(SOLAR_DANGER_RADIUS + 1), 0);
  assert.ok(solarHeatAtDistance(SOLAR_DANGER_RADIUS - 500) > 0);
  assert.equal(solarHeatAtDistance(650), 1);
  assert.equal(solarHeatAtDistance(0), 1);
});

test('planetary surface fields remain deterministic and spatially coherent', () => {
  const samples = [
    planetarySurfaceField(-2.1, -0.4, 13),
    planetarySurfaceField(-0.7, 0.1, 41),
    planetarySurfaceField(1.6, 0.6, 73),
  ];
  assert.deepEqual(samples, [
    planetarySurfaceField(-2.1, -0.4, 13),
    planetarySurfaceField(-0.7, 0.1, 41),
    planetarySurfaceField(1.6, 0.6, 73),
  ]);
  assert.notEqual(samples[0], samples[1], 'different seeds must produce distinct geographic fields');
  assert.notEqual(samples[1], planetarySurfaceField(-0.7, 0.1, 73), 'the same coordinate with another seed must change');
});

test('combat effects reuse pooled fragments and directional impact sparks', () => {
  const engine = new NullEngine(); const scene = new Scene(engine); const assets = new AssetManager(scene); const effects = new Effects(assets);
  try {
    effects.explosion(new Vector3(0, 0, 40), 2);
    assert.ok(scene.meshes.some(mesh => mesh.name === 'pooled fragment' && mesh.isEnabled()), 'explosions activate pooled 3D fragments');
    const fragmentSnapshot = effects.debugSnapshot().fragments[0];
    assert.ok(fragmentSnapshot && fragmentSnapshot.vertices > 60, 'pooled fragments use the smooth replacement geometry rather than the former flat icosphere');
    assert.equal(fragmentSnapshot?.material, 'destruction fragments');
    effects.impact(new Vector3(0, 0, 40), new Vector3(0, 0, 1), 1);
    assert.ok(scene.meshes.some(mesh => mesh.name === 'pooled spark' && mesh.isEnabled()), 'impacts activate pooled directional sparks');
    effects.update(.25);
    assert.ok(scene.meshes.filter(mesh => mesh.name === 'pooled fragment').length <= 64, 'fragment pool remains bounded');
  } finally { engine.dispose(); }
});
