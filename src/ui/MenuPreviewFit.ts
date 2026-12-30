import { Quaternion, Vector3 } from '@babylonjs/core';

/** Menu-only yaw envelope: retain the thin vertical profile of a spacecraft. */
export function menuRotationEnvelope(points: readonly Vector3[]): Vector3[] {
  // Preserve each corner's height/radius relationship instead of combining
  // the widest wing and highest cockpit into an oversized cylinder.
  const result: Vector3[] = [];
  for (const pitch of [0.045, 0.07, 0.095]) for (const roll of [-0.195, -0.15, -0.105]) {
    const rotation = Quaternion.RotationYawPitchRoll(0, pitch, roll);
    for (const point of points) {
      result.push(point.applyRotationQuaternion(rotation).scaleInPlace(1.025));
    }
  }
  return result;
}

/** Solve perspective edge constraints, including an off-axis preview center. */
export function menuPreviewDepth(points: readonly Vector3[], right: Vector3, up: Vector3, forward: Vector3,
  slopeX: number, slopeY: number, halfWidth: number, halfHeight: number): number {
  let depth = 1;
  const planes = [
    right.subtract(forward.scale(slopeX)).scale(1 / halfWidth).subtract(forward),
    right.scale(-1).add(forward.scale(slopeX)).scale(1 / halfWidth).subtract(forward),
    up.subtract(forward.scale(slopeY)).scale(1 / halfHeight).subtract(forward),
    up.scale(-1).add(forward.scale(slopeY)).scale(1 / halfHeight).subtract(forward),
  ];
  for (const p of points) {
    // Exact support of a complete yaw circle, rather than sampled angles.
    const radius = Math.hypot(p.x, p.z);
    for (const n of planes) depth = Math.max(depth, radius * Math.hypot(n.x, n.z) + p.y * n.y);
    depth = Math.max(depth, 1 + radius * Math.hypot(forward.x, forward.z) - p.y * forward.y);
  }
  return depth;
}
