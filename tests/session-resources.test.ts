import assert from 'node:assert/strict';
import test from 'node:test';
import { NullEngine, Scene, Vector3 } from '@babylonjs/core';
import { AssetManager } from '../src/core/AssetManager';
import { Effects } from '../src/effects/Effects';
import { ProjectileManager } from '../src/weapons/ProjectileManager';

test('diagnostic laser instancing shares geometry and preserves individual swept damage', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'location');
  Object.defineProperty(globalThis, 'location', { value: { search: '?perf&perfLaserInstances=1' }, configurable: true });
  const engine = new NullEngine(); const scene = new Scene(engine);
  try {
    const shots = new ProjectileManager(new AssetManager(scene));
    assert.equal(scene.meshes.filter(m => m.getClassName() === 'InstancedMesh').length, 640);
    const target = { id: 1, name: 'probe', radius: 2, health: 100, position: new Vector3(0, 0, 10), hit(damage: number) { this.health -= damage; } };
    shots.fire(Vector3.Zero(), Vector3.Forward(), 'laser', 10, 100);
    shots.update(.2, [target], new Vector3(100, 0, 0));
    assert.equal(target.health, 90); assert.equal(shots.count, 0);
    assert.ok(scene.geometries.length < 140);
  } finally {
    scene.dispose(); engine.dispose();
    if (previous) Object.defineProperty(globalThis, 'location', previous);
    else Reflect.deleteProperty(globalThis, 'location');
  }
});

test('asset cache never returns a material disposed during regional unload', () => {
  const engine = new NullEngine(); const scene = new Scene(engine); const assets = new AssetManager(scene);
  const before = assets.material('regional', '#ffffff'); before.dispose();
  const after = assets.material('regional', '#ffffff');
  assert.notEqual(after, before); assert.ok(scene.materials.includes(after));
  assert.equal(assets.material('regional', '#ffffff'), after);
  scene.dispose(); engine.dispose();
});

test('ten session resets clear active combat pools idempotently while preserving shared resources', () => {
  const engine = new NullEngine(); const scene = new Scene(engine);
  const assets = new AssetManager(scene); const effects = new Effects(assets); const shots = new ProjectileManager(assets);
  const counts = () => [scene.meshes.length, scene.materials.length, scene.textures.length, scene.geometries.length];
  const baseline = counts(); const origin = Vector3.Zero(); const direction = Vector3.Forward();
  try {
    for (let cycle = 0; cycle < 10; cycle++) {
      for (const kind of ['plasma', 'burst'] as const) {
        effects.cosmicDetonation(origin, kind, kind === 'plasma' ? 140 : 320);
        shots.fire(origin, direction, kind, 350, 100);
      }
      effects.explosion(origin); effects.shieldImpact(origin, direction);
      assert.ok(effects.activeVisualEffects > 0); assert.equal(shots.count, 2);
      effects.clear(); shots.clear(); effects.clear(); shots.clear();
      assert.equal(effects.activeVisualEffects, 0); assert.equal(shots.count, 0);
      assert.deepEqual(shots.activeByKind, { laser: 0, enemy: 0, plasma: 0, burst: 0 });
      assert.deepEqual(counts(), baseline);
      assert.equal(effects.debugSnapshot().cosmicBlasts.length, 0);
    }
  } finally { scene.dispose(); engine.dispose(); }
});

test('30 simulated minutes of overlapping cosmic effects keep live resource counts bounded (not GPU/thermal validation)', () => {
  const engine = new NullEngine(); const scene = new Scene(engine); const effects = new Effects(new AssetManager(scene));
  const baseline = [scene.meshes.length, scene.materials.length, scene.textures.length];
  const origin = Vector3.Zero();
  try {
    for (let frame = 0; frame < 1800 * 30; frame++) {
      if (frame % 11 === 0) effects.cosmicDetonation(origin, 'plasma', 140);
      if (frame % 30 === 0) { effects.cosmicDetonation(origin, 'burst', 320); effects.explosion(origin); }
      effects.update(1 / 30);
    }
    effects.clear();
    assert.deepEqual([scene.meshes.length, scene.materials.length, scene.textures.length], baseline);
    assert.equal(effects.activeVisualEffects, 0);
  } finally { scene.dispose(); engine.dispose(); }
});
