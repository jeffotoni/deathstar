import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NullEngine, Scene, VertexBuffer } from '@babylonjs/core';
import { AssetManager } from '../src/core/AssetManager.ts';

test('Joy geometry remains finite, bounded and recyclable without accumulating materials', () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const assets = new AssetManager(scene);
  try {
    let materialCount = 0;
    for (let cycle = 0; cycle < 12; cycle++) {
      const root = assets.ship('player-joy');
      const meshes = root.getChildMeshes();
      assert.ok(meshes.length <= 10, 'static plating must remain batched');
      assert.equal(meshes.filter(mesh => mesh.name === 'thruster').length, 2);
      let triangles = 0;
      for (const mesh of meshes) {
        const positions = mesh.getVerticesData(VertexBuffer.PositionKind)!;
        const normals = mesh.getVerticesData(VertexBuffer.NormalKind)!;
        const indices = mesh.getIndices()!;
        assert.ok(positions.every(Number.isFinite));
        assert.ok(normals.every(Number.isFinite));
        assert.ok(indices.every(i => Number.isInteger(i) && i >= 0 && i < positions.length / 3));
        triangles += indices.length / 3;
      }
      assert.ok(triangles < 6000, 'keep the Joy model within its geometry budget');
      const bounds = root.getHierarchyBoundingVectors();
      assert.ok(bounds.min.x >= -4.1 && bounds.max.x <= 4.1);
      assert.ok(bounds.min.z >= -5 && bounds.max.z <= 3.5);
      if (cycle === 0) materialCount = scene.materials.length;
      assert.equal(scene.materials.length, materialCount);
      root.dispose(false, false);
      assert.equal(scene.meshes.length, 0);
      assert.equal(scene.geometries.length, 0);
    }
  } finally { engine.dispose(); }
});
