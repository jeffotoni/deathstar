import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NullEngine, Scene, Vector3, GlowLayer } from '@babylonjs/core';
Object.defineProperty(globalThis, 'location', { value: { search: '' }, configurable: true });
const { AssetManager } = await import('../src/core/AssetManager.ts');
const { Effects } = await import('../src/effects/Effects.ts');
const { ProjectileManager } = await import('../src/weapons/ProjectileManager.ts');
const { CONFIG } = await import('../src/config.ts');
const { Enemy } = await import('../src/enemies/EnemyManager.ts');
const { ruptureFrontRadius, rupturePhase } = await import('../src/effects/RuptureMaterial.ts');

test('rupture visual phases never delay or extend the approved damage front', () => {
  assert.equal(rupturePhase(.02, .76), 'concentration');
  assert.equal(rupturePhase(.08, .76), 'rupture');
  assert.equal(rupturePhase(.38, .76), 'shockwave');
  assert.equal(rupturePhase(.9, .76), 'dissipation');
  assert.equal(ruptureFrontRadius(.38, 320, .76), 160);
  assert.equal(ruptureFrontRadius(1.1, 320, .76), 320);
  const engine = new NullEngine(); const scene = new Scene(engine); const assets = new AssetManager(scene);
  const effects = new Effects(assets); const shots = new ProjectileManager(assets);
  const targets = [0, 80, 160, 240, 321].map((x, i) => ({ id: i + 1, position: new Vector3(x, 0, 1), radius: 0, health: 2000, name: 'propagation probe', hits: 0,
    hit(amount: number) { this.health -= amount; this.hits++; } }));
  shots.onDetonation = (position, kind, radius) => effects.cosmicDetonation(position, kind, radius);
  try {
    shots.fire(Vector3.Zero(), Vector3.Forward(), 'burst', 700, 100);
    for (let i = 0; i < 100; i++) {
      shots.update(.01, targets, new Vector3(0, 1000, 0)); effects.update(.01);
      const blast = effects.debugSnapshot().cosmicBlasts[0];
      if (blast) for (let j = 1; j <= 3; j++) {
        assert.equal(targets[j].hits > 0, blast.shellScale[0] + 1e-6 >= j * 80, 'hit time agrees with rendered front');
      }
    }
    assert.equal(targets[0].health, 1300);
    assert.equal(targets[4].hits, 0);
    assert.equal(effects.debugSnapshot().cosmicBlasts[0].phase, 'dissipation');
    const health = targets.map(t => t.health);
    effects.update(.2);
    assert.equal(effects.debugSnapshot().cosmicBlasts.length, 0);
    assert.deepEqual(targets.map(t => t.health), health, 'residual visual has no damage path');
  } finally { engine.dispose(); }
});

test('rupture reuses its pool and restores plasma materials and glow after reuse', () => {
  const engine = new NullEngine(); const scene = new Scene(engine); const assets = new AssetManager(scene);
  new GlowLayer('test glow', scene);
  const effects = new Effects(assets);
  const counts = { meshes: scene.meshes.length, materials: scene.materials.length, textures: scene.textures.length };
  try {
    effects.cosmicDetonation(Vector3.Zero(), 'plasma', 140); effects.update(.6);
    for (let i = 0; i < 40; i++) {
      effects.cosmicDetonation(Vector3.Zero(), 'burst', 320); effects.update(.02);
      const blast = effects.debugSnapshot().cosmicBlasts[0];
      assert.equal(blast.phase, 'concentration'); assert.equal(blast.shellEnabled, true);
      assert.ok(scene.getMeshByName('pooled cosmic plasma shell')!.visibility > 0);
      effects.update(1.3);
    }
    effects.cosmicDetonation(Vector3.Zero(), 'plasma', 140); effects.update(.29);
    const plasma = effects.debugSnapshot().cosmicBlasts[0];
    assert.equal(plasma.material, 'cosmic plasma expansion');
    assert.equal(plasma.shellScale[0], 70);
    assert.equal(plasma.duration, CONFIG.weapons.plasmaExpansionDuration);
    assert.deepEqual({ meshes: scene.meshes.length, materials: scene.materials.length, textures: scene.textures.length }, counts);
    assert.equal(effects.debugSnapshot().shockwaves.length, 0, 'rupture never borrows ordinary explosion rings');
  } finally { engine.dispose(); }
});

test('overlapping ruptures keep independent clocks with shared geometry/materials', () => {
  const engine = new NullEngine(); const scene = new Scene(engine); const effects = new Effects(new AssetManager(scene));
  try {
    effects.cosmicDetonation(Vector3.Zero(), 'burst', 320); effects.update(.2);
    effects.cosmicDetonation(new Vector3(500, 0, 0), 'burst', 320); effects.update(.02);
    const blasts = effects.debugSnapshot().cosmicBlasts;
    assert.equal(blasts.length, 2);
    assert.equal(blasts[0].phase, 'shockwave'); assert.equal(blasts[1].phase, 'concentration');
    assert.ok(blasts[0].shellScale[0] > blasts[1].shellScale[0]);
    assert.equal(blasts[0].material, blasts[1].material);
  } finally { engine.dispose(); }
});

test('rupture preserves damage on real 5/10/20/30 enemy formations at near and distant ranges', t => {
  for (const distance of [80, 1500]) for (const count of [5, 10, 20, 30]) {
    const engine = new NullEngine(); const scene = new Scene(engine); const assets = new AssetManager(scene);
    const shots = new ProjectileManager(assets);
    const received = new Map<number, { hits: number; damage: number }>();
    const enemies = Array.from({ length: count }, (_, i) => {
      const position = i === 0 ? new Vector3(0, 0, distance) : new Vector3(Math.cos(i) * 64, Math.sin(i) * 64, distance + i % 3 * 15);
      const enemy = new Enemy((['scout', 'assault', 'elite'] as const)[i % 3], assets, position, Vector3.Forward());
      const hit = enemy.hit.bind(enemy);
      enemy.hit = damage => { const old = received.get(enemy.id) ?? { hits: 0, damage: 0 }; old.hits++; old.damage += damage; received.set(enemy.id, old); hit(damage); };
      return enemy;
    });
    const outside = new Enemy('assault', assets, new Vector3(321, 0, distance), Vector3.Forward());
    try {
      shots.fire(Vector3.Zero(), Vector3.Forward(), 'burst', 700, 430);
      for (let frame = 0; frame < 300; frame++) shots.update(1 / 60, [...enemies, enemies[1], outside], new Vector3(0, 1000, 0));
      assert.equal(received.size, count);
      assert.equal(enemies.filter(enemy => enemy.health === 0).length, count);
      assert.equal(received.get(enemies[0].id)!.damage, 700);
      assert.ok([...received.values()].every(value => value.hits === 1));
      assert.equal(outside.health, outside.maxHealth);
      t.diagnostic(JSON.stringify({ count, distance, hitTargets: received.size, kills: count, directDamage: received.get(enemies[0].id)!.damage,
        radialDamageMin: Math.min(...enemies.slice(1).map(enemy => received.get(enemy.id)!.damage)),
        radialDamageMax: Math.max(...enemies.slice(1).map(enemy => received.get(enemy.id)!.damage)), outsideDamage: 0 }));
    } finally { engine.dispose(); }
  }
});
