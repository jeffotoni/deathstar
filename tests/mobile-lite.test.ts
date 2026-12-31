import test from 'node:test';
import assert from 'node:assert/strict';
import { Mesh, NullEngine, Scene, Vector3 } from '@babylonjs/core';
import { AssetManager } from '../src/core/AssetManager';
import { ProjectileManager } from '../src/weapons/ProjectileManager';
import { resolveGraphicsQuality, visualResources } from '../src/core/GraphicsQuality';
import { CONFIG } from '../src/config';

function setup(quality: string) {
  const engine = new NullEngine(), scene = new Scene(engine);
  const assets = new AssetManager(scene, resolveGraphicsQuality(`?quality=${quality}`));
  return { engine, scene, assets, shots: new ProjectileManager(assets) };
}

test('Lite shares three projectile geometries without reducing any logical pool', () => {
  const { engine, scene, shots } = setup('mobile-lite');
  try {
    assert.equal(scene.geometries.length, 3);
    assert.deepEqual(shots.diagnostics.capacity, CONFIG.projectilePools);
    for (let i = 0; i < CONFIG.projectilePools.laser; i++) assert.equal(shots.fire(Vector3.Zero(), Vector3.Forward(), 'laser', 10, 100), true);
    assert.equal(shots.count, CONFIG.projectilePools.laser);
    assert.equal(shots.fire(Vector3.Zero(), Vector3.Forward(), 'laser', 10, 100), false);
    shots.clear(); assert.equal(shots.count, 0);
    assert.equal(scene.geometries.length, 3);
  } finally { scene.dispose(); engine.dispose(); }
});

test('swept collisions, direct/radial damage and pool reset are identical across presentations', () => {
  const run = (quality: string) => {
    const { engine, scene, shots } = setup(quality);
    const events: unknown[] = [];
    const target = { id: 9, name: 'probe', radius: 2, health: 2000, position: new Vector3(0, 0, 10), hit(damage: number) { this.health -= damage; events.push(damage); } };
    shots.onDetonation = (_position, kind, radius) => events.push([kind, radius]);
    try {
      for (let cycle = 0; cycle < 10; cycle++) {
        for (const [kind, damage] of [['laser', 10], ['plasma', 350], ['burst', 700]] as const) {
          target.health = 2000;
          assert.ok(shots.fire(Vector3.Zero(), Vector3.Forward(), kind, damage, 100));
          for (let i = 0; i < 60; i++) shots.update(1 / 30, [target, target], new Vector3(1000, 0, 0));
          events.push(target.health);
          shots.clear(); shots.clear();
          assert.equal(shots.count, 0);
        }
      }
      return events;
    } finally { scene.dispose(); engine.dispose(); }
  };
  assert.deepEqual(run('mobile-lite'), run('desktop-high'));
});

test('resource variants retain desktop originals and never specify gameplay values', () => {
  const desktop = visualResources(resolveGraphicsQuality('?quality=desktop-high'));
  const lite = visualResources(resolveGraphicsQuality('?quality=mobile-lite'));
  assert.equal(desktop.surfaceWidth, 1024); assert.equal(desktop.asteroidSegments, 24);
  assert.equal(desktop.planetSegments(64), 64); assert.equal(desktop.projectileInstances, false);
  assert.equal(lite.surfaceWidth * lite.surfaceHeight, desktop.surfaceWidth * desktop.surfaceHeight / 4);
  assert.equal(lite.planetSegments(20), 20); assert.equal(lite.planetSegments(64), 32);
  assert.equal(lite.projectileInstances, true);
  assert.equal(Object.isFrozen(lite), true);
});

import { Effects } from '../src/effects/Effects';

test('Lite billboard sparks keep 3D motion, share one texture and survive ten resets', () => {
  const { engine, scene, assets } = setup('mobile-lite');
  const effects = new Effects(assets);
  const counts = () => [scene.meshes.length, scene.materials.length, scene.textures.length, scene.geometries.length];
  const baseline = counts();
  try {
    const sparks = scene.meshes.filter(mesh => mesh.name === 'pooled spark' || mesh.name === 'pooled shield spark');
    assert.equal(sparks.length, 300);
    assert.ok(sparks.every(mesh => mesh.getTotalIndices() === 6));
    assert.ok(sparks.every(mesh => mesh.billboardMode === Mesh.BILLBOARDMODE_ALL));
    assert.equal(scene.textures.filter(texture => texture.name === 'Lite shared radial spark').length, 1);
    for (let cycle = 0; cycle < 10; cycle++) {
      effects.explosion(new Vector3(10, 20, 30));
      effects.shieldImpact(new Vector3(11, 20, 30), Vector3.Up());
      for (const mesh of sparks) mesh.computeWorldMatrix(true);
      const before = effects.debugSnapshot().sparks;
      effects.update(.05);
      for (const mesh of sparks) mesh.computeWorldMatrix(true);
      const after = effects.debugSnapshot().sparks;
      assert.ok(before.length > 0 && after.length > 0);
      assert.notDeepEqual(before[0].position, after[0].position);
      effects.clear(); effects.clear();
      assert.equal(effects.activeVisualEffects, 0);
      assert.deepEqual(counts(), baseline);
    }
  } finally { scene.dispose(); engine.dispose(); }
});

test('scene disposal releases Lite-exclusive sources and shared texture once', () => {
  const { engine, scene, assets } = setup('mobile-lite');
  const effects = new Effects(assets);
  effects.explosion(Vector3.Zero());
  const texture = scene.textures.find(texture => texture.name === 'Lite shared radial spark');
  assert.ok(texture);
  let disposed = 0; texture.onDisposeObservable.add(() => disposed++);
  effects.clear(); assert.equal(disposed, 0);
  scene.dispose(); scene.dispose();
  assert.equal(disposed, 1);
  assert.equal(scene.meshes.length, 0);
  assert.equal(scene.textures.length, 0);
  engine.dispose();
});


test('enemy instances keep player-hit damage and release semantics', () => {
  const results = [];
  for (const quality of ['desktop-high', 'mobile-lite']) {
    const { engine, scene, shots } = setup(quality);
    const hits: number[] = [];
    shots.onPlayerHit = damage => hits.push(damage);
    try {
      shots.fire(Vector3.Zero(), Vector3.Forward(), 'enemy', 17, 100);
      shots.update(.2, [], new Vector3(0, 0, 10));
      assert.deepEqual(hits, [17]); assert.equal(shots.count, 0);
      assert.equal(shots.activeByKind.enemy, 0);
      results.push(hits);
    } finally { scene.dispose(); engine.dispose(); }
  }
  assert.deepEqual(results[0], results[1]);
});
