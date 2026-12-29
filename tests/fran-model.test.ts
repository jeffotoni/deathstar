import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NullEngine, Scene, VertexBuffer } from '@babylonjs/core';
import { AssetManager } from '../src/core/AssetManager.ts';

test('Fran has valid bounded geometry and releases rebuilt meshes while reusing materials', () => {
  const engine = new NullEngine(); const scene = new Scene(engine); const assets = new AssetManager(scene);
  try {
    let materialCount = 0;
    for (let cycle = 0; cycle < 12; cycle++) {
      const root = assets.ship('player-fran');
      const meshes = root.getChildMeshes();
      assert.ok(meshes.length <= 10, 'detailed plating must stay batched');
      assert.equal(meshes.filter(m => m.name === 'thruster').length, 2);
      let triangles = 0;
      for (const mesh of meshes) {
        const positions = mesh.getVerticesData(VertexBuffer.PositionKind)!;
        const normals = mesh.getVerticesData(VertexBuffer.NormalKind)!;
        const indices = mesh.getIndices()!;
        assert.ok(positions.every(Number.isFinite));
        assert.ok(normals.every(Number.isFinite));
        assert.ok(indices.every(i => Number.isInteger(i) && i >= 0 && i < positions.length / 3));
        for (let i = 0; i < indices.length; i += 3) {
          const a = indices[i]*3, b = indices[i+1]*3, c = indices[i+2]*3;
          const u=[0,1,2].map(k=>positions[b+k]-positions[a+k]);
          const v=[0,1,2].map(k=>positions[c+k]-positions[a+k]);
          const areaSquared=(u[1]*v[2]-u[2]*v[1])**2+(u[2]*v[0]-u[0]*v[2])**2+(u[0]*v[1]-u[1]*v[0])**2;
          assert.ok(areaSquared > 1e-16, `${mesh.name}: nondegenerate triangle`);
        }
        triangles += indices.length / 3;
      }
      assert.ok(triangles < 6500, 'bounded model triangle budget');
      const { min, max } = root.getHierarchyBoundingVectors();
      assert.ok(min.x >= -3.5 && max.x <= 3.5, 'preserve approximate original width');
      assert.ok(min.z >= -4 && max.z <= 3.83, 'preserve original nose and compact exhaust envelope');
      assert.ok(max.y <= 1.47, 'rear fins remain within original height');
      if (cycle === 0) materialCount = scene.materials.length;
      assert.equal(scene.materials.length, materialCount);
      root.dispose(false, false);
      assert.equal(scene.meshes.length, 0);
      assert.equal(scene.geometries.length, 0);
    }
  } finally { engine.dispose(); }
});
