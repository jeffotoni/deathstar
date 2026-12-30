import test from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Vector3 } from '@babylonjs/core';
import { menuPreviewDepth, menuRotationEnvelope } from '../src/ui/MenuPreviewFit';

test('desktop preview fits a full turn with off-axis perspective and menu oscillation', () => {
  const corners = [-5, 5].flatMap(x => [-1, 2].flatMap(y => [-7, 7].map(z => new Vector3(x, y, z))));
  const envelope = menuRotationEnvelope(corners);
  const forward = new Vector3(-7, -4.5, -20).normalize();
  const right = Vector3.Cross(Vector3.Up(), forward).normalize();
  const up = Vector3.Cross(forward, right).normalize();
  for (const height of [720, 768, 900, 1080]) {
    const hx = 520 / (height * 1.77) * 0.88 * 0.42 * 1.77;
    const hy = Math.min(340, height * 0.32) / height * 0.92 * 0.42;
    const sx = 0.28, sy = 0.12;
    const depth = menuPreviewDepth(envelope, right, up, forward, sx, sy, hx, hy);
    for (let degree = 0; degree <= 360; degree++) {
      const q = Quaternion.RotationYawPitchRoll(degree * Math.PI / 180, 0.07 + Math.sin(degree) * 0.025, -0.15 + Math.cos(degree) * 0.045);
      for (const point of corners) {
        const p = point.applyRotationQuaternion(q);
        const z = depth + Vector3.Dot(p, forward);
        assert(z > 0);
        assert(Math.abs((sx * depth + Vector3.Dot(p, right)) / z - sx) <= hx);
        assert(Math.abs((sy * depth + Vector3.Dot(p, up)) / z - sy) <= hy);
      }
    }
  }
});
