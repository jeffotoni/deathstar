import test from 'node:test';
import assert from 'node:assert/strict';
import { MeshBuilder, NullEngine, Scene, StandardMaterial, Texture, TransformNode } from '@babylonjs/core';
import { resolveGraphicsQuality, visualResources } from '../src/core/GraphicsQuality';
import { SpaceEnvironment, SPACE_REGION_DEFINITIONS } from '../src/world/SpaceEnvironment';
import type { SpaceRegionId } from '../src/world/universe/RegionDefinition';

// Exercise the real regional factories and ownership/disposal paths without
// creating the unrelated persistent world or requiring a browser canvas.
// Only pixel painting is replaced; every generated texture remains a real
// Babylon resource registered with the scene.
function regionHarness(scene: Scene) {
  const world = Object.create(SpaceEnvironment.prototype);
  Object.assign(world, {
    scene, visuals: visualResources(resolveGraphicsQuality('?quality=mobile-lite')),
    regionRoot: new TransformNode('regions', scene), planetarySpace: new TransformNode('planets', scene),
    regionResources: new Map(), regionVisuals: [], rotatingBodies: [], regionRotators: [],
    atmospheresEnabled: true, simpleAtmosphere: false,
    regionTexture: (name: string) => { const texture = new Texture(null, scene); texture.name = name; return texture; },
    surfaceTexture: (name: string) => { const texture = new Texture(null, scene); texture.name = name; return texture; },
  });
  return world as {
    ensureRegionLoaded(id: SpaceRegionId): void;
    disposeRegion(id: SpaceRegionId): void;
    createRegionalStars: (region: unknown, scene: Scene) => void;
  };
}

test('ten complete regional load/unload cycles release even unassigned materials and textures', () => {
  const engine = new NullEngine(), scene = new Scene(engine), world = regionHarness(scene);
  const counts = () => [scene.meshes.length, scene.transformNodes.length, scene.materials.length, scene.textures.length, scene.geometries.length];
  const baseline = counts();
  try {
    for (let cycle = 0; cycle < 10; cycle++) {
      for (const region of SPACE_REGION_DEFINITIONS.filter(region => region.id !== 'limiar')) world.ensureRegionLoaded(region.id);
      assert.ok(scene.textures.some(texture => texture.name === 'forja-helios-system density'));
      for (const region of SPACE_REGION_DEFINITIONS) { world.disposeRegion(region.id); world.disposeRegion(region.id); }
      assert.deepEqual(counts(), baseline, `regional resources retained after cycle ${cycle + 1}`);
    }
  } finally { scene.dispose(); engine.dispose(); }
});

test('regional unload preserves borrowed resources and resources with surviving consumers', () => {
  const engine = new NullEngine(), scene = new Scene(engine), world = regionHarness(scene);
  const shared = new StandardMaterial('borrowed', scene), borrowedTexture = new Texture(null, scene);
  shared.diffuseTexture = borrowedTexture;
  let retained: StandardMaterial | undefined, retainedTexture: Texture | undefined;
  let unusedOwner: StandardMaterial | undefined, externallyUsedTexture: Texture | undefined;
  world.createRegionalStars = () => {
    const regional = MeshBuilder.CreateBox('regional borrowed consumer', {}, scene); regional.material = shared;
    retained = new StandardMaterial('new shared material', scene);
    retainedTexture = new Texture(null, scene); retained.diffuseTexture = retainedTexture;
    MeshBuilder.CreateBox('regional owned consumer', {}, scene).material = retained;
    unusedOwner = new StandardMaterial('unassigned owner', scene);
    externallyUsedTexture = new Texture(null, scene); unusedOwner.diffuseTexture = externallyUsedTexture;
  };
  try {
    world.ensureRegionLoaded('pilares-cosmicos');
    const survivor = MeshBuilder.CreateBox('consumer outside region', {}, scene); survivor.material = retained!;
    const survivorMaterial = new StandardMaterial('second texture consumer', scene); survivorMaterial.diffuseTexture = externallyUsedTexture!;
    world.disposeRegion('pilares-cosmicos');
    assert.ok(scene.materials.includes(shared)); assert.ok(scene.textures.includes(borrowedTexture));
    assert.ok(scene.materials.includes(retained!)); assert.ok(scene.textures.includes(retainedTexture!));
    assert.ok(!scene.materials.includes(unusedOwner!)); assert.ok(scene.textures.includes(externallyUsedTexture!));
    assert.ok(!survivor.isDisposed());
  } finally { scene.dispose(); engine.dispose(); }
});
