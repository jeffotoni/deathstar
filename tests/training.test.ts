import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NullEngine, Scene, Vector3 } from '@babylonjs/core';

Object.defineProperty(globalThis, 'location', { value: { search: '' }, configurable: true });
const { AssetManager } = await import('../src/core/AssetManager.ts');
const { PlayerShip } = await import('../src/player/PlayerShip.ts');
const { ProjectileManager } = await import('../src/weapons/ProjectileManager.ts');
const { TrainingDrone } = await import('../src/training/TrainingDrone.ts');

test('training drone is a disposable non-mission target', () => {
  const engine = new NullEngine(); const scene = new Scene(engine); const assets = new AssetManager(scene);
  try {
    const player = new PlayerShip(assets); const drone = new TrainingDrone(assets, player);
    assert.equal(drone.id, -9001);
    assert.equal(drone.health, 1);
    assert.notEqual(drone.position, player.position);
    drone.hit(20);
    assert.equal(drone.health, 0);
    drone.dispose();
    assert.equal(drone.root.isDisposed(), true);
  } finally { engine.dispose(); }
});

test('projectile can calibrate the drone without adding a mission target', () => {
  const engine = new NullEngine(); const scene = new Scene(engine); const assets = new AssetManager(scene);
  try {
    const player = new PlayerShip(assets); const drone = new TrainingDrone(assets, player);
    drone.root.position.set(0, 0, 50); drone.root.computeWorldMatrix(true);
    const projectiles = new ProjectileManager(assets); let hit = false;
    projectiles.onHit = target => { hit = target === drone; };
    projectiles.fire(Vector3.Zero(), Vector3.Forward(), 'laser', 20, 1000);
    projectiles.update(.1, [], player.position, [], drone);
    assert.equal(hit, true);
    assert.equal(drone.health, 0);
    assert.equal(projectiles.count, 0);
    drone.dispose();
  } finally { engine.dispose(); }
});
