import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3, NullEngine, Scene, TransformNode } from '@babylonjs/core';

Object.defineProperty(globalThis, 'location', { value: { search: '' }, configurable: true });
const { PlayerHealth } = await import('../src/player/PlayerHealth.ts');
const { segmentDistanceSquared, ProjectileManager } = await import('../src/weapons/ProjectileManager.ts');
const { ProgressionManager } = await import('../src/progression/ProgressionManager.ts');
const { AssetManager } = await import('../src/core/AssetManager.ts');
const { CapitalShip } = await import('../src/boss/CapitalShip.ts');
const { PlayerShip, progressiveSteering } = await import('../src/player/PlayerShip.ts');
const { CONFIG } = await import('../src/config.ts');
const { Effects } = await import('../src/effects/Effects.ts');
const { Subsystem } = await import('../src/boss/CapitalShip.ts');
const { Enemy, EnemyManager } = await import('../src/enemies/EnemyManager.ts');
const { SOLAR_DANGER_RADIUS, solarHeatAtDistance } = await import('../src/world/SpaceEnvironment.ts');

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
    assert.ok(left.forward.x > 0.4 && right.forward.x < -0.4, 'left and right arrows must turn in opposite directions');
    assert.ok(up.forward.y < -0.4 && down.forward.y > 0.4, 'up and down arrows must pitch in opposite directions');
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
  mission.update(145); assert.equal(mission.stage, 2); assert.equal(mission.weaponLevel, 2);
  mission.update(95); assert.equal(mission.weaponLevel, 3);
  mission.update(135); assert.equal(mission.stage, 5); assert.deepEqual(stages, [2, 3, 5]);
  const fast = new ProgressionManager(); fast.fast = true; fast.update(10);
  assert.equal(fast.elapsed, 40); assert.equal(fast.nextSpawn, -3);
});

test('real projectile pool applies impact, splash, and enemy damage without tunneling', () => {
  const engine = new NullEngine(); const scene = new Scene(engine);
  const shots = new ProjectileManager(new AssetManager(scene));
  const target = new Subsystem(1, 'target', new TransformNode('target', scene), 0, 200);
  target.node.position.set(0, 0, 50); target.node.computeWorldMatrix(true); target.radius = 4;
  const splash = new Subsystem(2, 'splash', new TransformNode('splash', scene), 0, 200);
  splash.node.position.set(10, 0, 50); splash.node.computeWorldMatrix(true); splash.radius = 4;
  shots.fire(Vector3.Zero(), Vector3.Forward(), 'plasma', 100, 1000);
  shots.update(0.1, [target, splash], new Vector3(0, 500, 0));
  assert.equal(target.health, 100); assert.equal(splash.health, 140); assert.equal(shots.count, 0);
  let damage = 0; shots.onPlayerHit = value => damage += value;
  shots.fire(Vector3.Zero(), Vector3.Forward(), 'enemy', 12, 1000);
  shots.update(0.1, [], new Vector3(0, 0, 45)); assert.equal(damage, 12);
  engine.dispose();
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
