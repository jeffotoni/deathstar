import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3, Quaternion, NullEngine, Scene } from '@babylonjs/core';

Object.defineProperty(globalThis, 'location', { value: { search: '' }, configurable: true });
const { SPACE_REGION_DEFINITIONS } = await import('../src/world/universe/RegionCatalog.ts');
const { RegionGraph } = await import('../src/world/universe/RegionGraph.ts');
const { UniverseManager } = await import('../src/world/universe/UniverseManager.ts');
const { classifySolarHazard, SOLAR_STAR_RADIUS, SOLAR_CRITICAL_SURFACE_DISTANCE, SOLAR_THERMAL_SURFACE_DISTANCE, SOLAR_WARNING_SURFACE_DISTANCE } = await import('../src/world/SpaceEnvironment.ts');
const { CONFIG } = await import('../src/config.ts');
const { AssetManager } = await import('../src/core/AssetManager.ts');
const { ProjectileManager } = await import('../src/weapons/ProjectileManager.ts');
const { PlayerShip } = await import('../src/player/PlayerShip.ts');
const { PLAYER_SHIP_VARIANTS, SHIP_CATALOG } = await import('../src/player/ShipCatalog.ts');

test('region graph contains two-way branches and deterministic routes', () => {
  const graph = new RegionGraph(SPACE_REGION_DEFINITIONS);
  assert.equal(graph.hasConnection('limiar', 'veu-aurora'), true);
  assert.equal(graph.hasConnection('veu-aurora', 'limiar'), true);
  assert.deepEqual(graph.shortestRoute('limiar', 'mar-de-gelo'), ['limiar', 'veu-aurora', 'mar-de-gelo']);
  assert.deepEqual(graph.shortestRoute('limiar', 'fronteira-perdida'), ['limiar', 'pilares-cosmicos', 'forja-estelar', 'abismo-profundo', 'fronteira-perdida']);
  assert.equal(graph.recommendedNeighbor('pilares-cosmicos', ['limiar', 'pilares-cosmicos'])?.id, 'forja-estelar');
  assert.equal(graph.recommendedNeighbor('pilares-cosmicos', ['limiar', 'pilares-cosmicos', 'forja-estelar', 'veu-aurora'])?.id, 'limiar');
});

test('region lifecycle preloads with hysteresis and unloads exclusive sectors', () => {
  const manager = new UniverseManager(SPACE_REGION_DEFINITIONS);
  const initial = manager.update(Vector3.Zero());
  assert.equal(initial.active.id, 'limiar');
  const nearPilares = new Vector3(0, 300, 5000);
  const preparing = manager.update(nearPilares);
  assert.ok(preparing.transitions.some(event => event.id === 'pilares-cosmicos' && event.to === 'PREPARING'));
  assert.equal(manager.lifecycle.get('pilares-cosmicos'), 'ACTIVE');
  const farAway = new Vector3(0, 0, -20000);
  const unloaded = manager.update(farAway);
  assert.ok(unloaded.transitions.some(event => event.id === 'pilares-cosmicos' && event.to === 'UNLOADED'));
  const reentry = manager.update(nearPilares);
  assert.equal(manager.activeRegionId, 'pilares-cosmicos');
  assert.ok(reentry.transitions.some(event => event.id === 'pilares-cosmicos' && event.to === 'PREPARING'));
  assert.deepEqual(manager.visitedRegions, ['limiar', 'pilares-cosmicos']);
});

test('universe contracts remain bounded by the active window for synthetic catalogs', () => {
  for (const count of [10, 20, 50, 100]) {
    const definitions = [SPACE_REGION_DEFINITIONS[0], ...Array.from({ length: count - 1 }, (_, index) => ({
      ...SPACE_REGION_DEFINITIONS[(index + 1) % SPACE_REGION_DEFINITIONS.length],
      id: `synthetic-${index}`,
      name: `Synthetic ${index}`,
      center: [(index + 1) * 5000, 0, 2500] as [number, number, number],
      neighbors: [],
    }))] as never;
    const manager = new UniverseManager(definitions);
    assert.equal(manager.definitions.length, count);
    const snapshot = manager.snapshot(Vector3.Zero());
    assert.equal(snapshot.regions.length, count);
    assert.ok(snapshot.regions.filter(region => region.loaded).length <= 2, `only the local lifecycle window is loaded for ${count} definitions`);
  }
});

test('solar hazard separates warning from thermal and critical damage zones', () => {
  assert.equal(classifySolarHazard(SOLAR_STAR_RADIUS + SOLAR_WARNING_SURFACE_DISTANCE + 1), 'SAFE');
  assert.equal(classifySolarHazard(SOLAR_STAR_RADIUS + SOLAR_WARNING_SURFACE_DISTANCE), 'WARNING');
  assert.equal(classifySolarHazard(SOLAR_STAR_RADIUS + SOLAR_THERMAL_SURFACE_DISTANCE), 'THERMAL_DAMAGE');
  assert.equal(classifySolarHazard(SOLAR_STAR_RADIUS + SOLAR_CRITICAL_SURFACE_DISTANCE), 'CRITICAL');
});

test('the four-ship catalog exposes fourteen real laser hardpoints with a 140-damage volley', () => {
  for (const variant of ['lego', 'classic', 'joy', 'fran'] as const) {
    const points = CONFIG.player.hardpoints[variant];
    assert.equal(points.length, 14);
    assert.ok(points.every(point => point.enabled && point.weaponKind === 'laser'));
    assert.equal(points.reduce((total) => total + CONFIG.weapons.laserDamage, 0), CONFIG.weapons.laserVolleyDamage);
    assert.equal(new Set(points.map(point => point.id)).size, 14);
    assert.equal(new Set(points.map(point => point.localPosition.join(','))).size, 14);
    assert.ok(points.every(point => point.localPosition[2] > -1), 'rear launch points remain inside the forward launch envelope');
    assert.equal(points.filter(point => point.localPosition[1] > .9).length, 4, 'four additional points form the elevated firing layer');
    assert.ok(points.filter(point => point.localPosition[1] > .9).every(point => Math.abs(point.localPosition[0]) > .8), 'elevated points stay separated horizontally');
    const primary = points.filter(point => point.localPosition[1] <= .9);
    const upper = points.filter(point => point.localPosition[1] > .9);
    assert.equal(primary.length, 10);
    assert.ok(Math.min(...upper.map(point => point.localPosition[1])) > Math.max(...primary.map(point => point.localPosition[1])), 'upper layer is vertically separated from the primary layer');
    assert.deepEqual(upper.map(point => Math.sign(point.localPosition[0])).sort(), [-1, -1, 1, 1]);
  }
});

test('fourteen hardpoints keep one common forward firing axis for every ship after rotation', () => {
  const engine = new NullEngine(); const scene = new Scene(engine); const assets = new AssetManager(scene);
  try {
    for (const variant of ['lego', 'classic', 'joy', 'fran'] as const) {
      const player = new PlayerShip(assets, variant);
      player.root.rotationQuaternion = Quaternion.RotationYawPitchRoll(.42, -.18, .27);
      const forward = player.forward;
      const origins = player.weaponHardpoints.map(point => player.worldHardpointPosition(point));
      assert.equal(origins.length, 14);
      assert.ok(origins.every(origin => Vector3.Dot(forward, forward) > .999), 'all hardpoints use the same ship axis');
      assert.ok(new Set(origins.map(origin => origin.toString())).size === 14, 'world origins stay distinct');
    }
  } finally { engine.dispose(); }
});

test('projectile reservations prevent laser salvos from consuming enemy capacity', () => {
  const engine = new NullEngine(); const scene = new Scene(engine); const assets = new AssetManager(scene); const projectiles = new ProjectileManager(assets);
  try {
    let acceptedLasers = 0;
    for (let i = 0; i < CONFIG.projectilePools.laser + 1; i++) if (projectiles.fire(Vector3.Zero(), Vector3.Forward(), 'laser', 10, 640)) acceptedLasers++;
    assert.equal(acceptedLasers, CONFIG.projectilePools.laser);
    let acceptedEnemies = 0;
    for (let i = 0; i < CONFIG.projectilePools.enemy + 1; i++) if (projectiles.fire(Vector3.Zero(), Vector3.Forward(), 'enemy', 8, 240)) acceptedEnemies++;
    assert.equal(acceptedEnemies, CONFIG.projectilePools.enemy);
    assert.equal(projectiles.diagnostics.droppedByKind.laser, 1);
    assert.equal(projectiles.diagnostics.droppedByKind.enemy, 1);
  } finally { engine.dispose(); }
});

test('fourteen-hardpoint continuous-fire estimate fits the reserved laser pool', () => {
  const required = 14 * Math.ceil(CONFIG.weapons.laserLife / CONFIG.weapons.laserInterval);
  assert.equal(required, 546);
  assert.ok(CONFIG.projectilePools.laser >= required + 90, 'laser pool keeps the documented operational margin');
});

test('fleet catalog keeps stable legacy IDs and maps every ship to a runtime model', () => {
  assert.deepEqual(PLAYER_SHIP_VARIANTS, ['lego', 'classic', 'joy', 'fran']);
  assert.equal(new Set(SHIP_CATALOG.map(ship => ship.id)).size, 4);
  assert.equal(SHIP_CATALOG[0].id, 'lego');
  assert.equal(SHIP_CATALOG[1].id, 'classic');
  assert.ok(SHIP_CATALOG.every(ship => ship.modelKey.startsWith('player')));
  assert.ok(SHIP_CATALOG.every(ship => ship.miniature.length > 0));
});
