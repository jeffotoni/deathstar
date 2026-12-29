import { Constants, Material, Scene, ShaderMaterial } from '@babylonjs/core';

export const RUPTURE_RESIDUAL_SECONDS = .38;
export type RupturePhase = 'concentration' | 'rupture' | 'shockwave' | 'dissipation';
export function rupturePhase(elapsed: number, propagationDuration: number): RupturePhase {
  return elapsed < .055 ? 'concentration' : elapsed < .14 ? 'rupture' : elapsed < propagationDuration ? 'shockwave' : 'dissipation';
}
export function ruptureFrontRadius(elapsed: number, radius: number, propagationDuration: number) {
  return radius * Math.max(0, Math.min(1, elapsed / propagationDuration));
}
export type RuptureVisualState = { elapsed: number; propagationDuration: number; radius: number };

const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
uniform mat4 world;
uniform mat4 worldViewProjection;
varying vec3 vPositionW;
varying vec3 vNormalW;
varying vec3 vUnit;
void main() {
  vPositionW = (world * vec4(position, 1.0)).xyz;
  vNormalW = normalize(mat3(world) * normal);
  vUnit = normalize(position);
  gl_Position = worldViewProjection * vec4(position, 1.0);
}`;
const fragmentSource = `
precision highp float;
varying vec3 vPositionW;
varying vec3 vNormalW;
varying vec3 vUnit;
uniform vec3 cameraPosition;
uniform vec3 center;
uniform float elapsed;
uniform float propagationDuration;
uniform float frontRadius;
uniform float coreSurface;
uniform float detail;
void main() {
  vec3 n = normalize(vUnit);
  float facing = abs(dot(normalize(vNormalW), normalize(cameraPosition - vPositionW)));
  float fresnel = pow(1.0 - clamp(facing, 0.0, 1.0), 2.0);
  float flash = exp(-pow((elapsed - 0.075) * 26.0, 2.0));
  vec3 pearl = vec3(0.96, 0.97, 1.0);
  vec3 violet = vec3(0.48, 0.26, 0.85);
  vec3 gold = vec3(0.98, 0.71, 0.36);
  vec3 color;
  float alpha;
  if (coreSurface > 0.5) {
    float concentration = smoothstep(0.0, 0.055, elapsed);
    float fade = 1.0 - smoothstep(0.14, 0.29, elapsed);
    color = mix(vec3(0.34, 0.43, 0.96), pearl, 0.72 + flash * 0.28) * (1.0 + flash * 0.55);
    alpha = (0.23 + concentration * 0.16 + flash * 0.36) * fade;
    alpha *= 0.5 + 0.5 * pow(facing, 0.65);
  } else {
    float progress = clamp(elapsed / propagationDuration, 0.0, 1.0);
    float residual = 1.0 - smoothstep(propagationDuration, propagationDuration + 0.38, elapsed);
    // Continuous deformed energy seams on a real spherical front, never torus geometry.
    float warp = 0.14 * sin(n.x * 5.0 + n.z * 3.0 + elapsed * 2.4);
    float seam = exp(-pow((n.y + warp) * 17.0, 2.0));
    float wake = exp(-pow((n.y + warp + 0.13) * 9.0, 2.0));
    float secondary = 0.0;
    if (detail > 0.5) secondary = exp(-pow((n.x * 0.6 - n.z * 0.5 + 0.10 * sin(n.y * 8.0)) * 24.0, 2.0));
    color = mix(violet, gold, clamp(fresnel + seam * 0.55, 0.0, 1.0));
    color = mix(color, pearl, clamp(seam * 0.58 + secondary * 0.35 + flash * 0.45, 0.0, 0.8));
    color *= 1.25;
    alpha = (fresnel * 0.17 + seam * 0.52 + wake * 0.08 + secondary * 0.16);
    alpha *= smoothstep(0.0, 0.025, elapsed) * residual * (1.0 - progress * 0.22);
    alpha *= smoothstep(0.0, 0.18, facing);
    // A front crossing the chase camera must not become a full-screen flash.
    alpha *= smoothstep(0.96, 1.20, length(cameraPosition - center) / max(frontRadius, 0.01));
  }
  gl_FragColor = vec4(color, clamp(alpha, 0.0, 0.75));
}`;

/** Shared by every pooled rupture surface. Per-mesh state is bound without allocation. */
export class RuptureMaterial extends ShaderMaterial {
  constructor(scene: Scene, mobile: boolean) {
    super('energy rupture spacetime front', scene, { vertexSource, fragmentSource }, {
      attributes: ['position', 'normal'],
      uniforms: ['world', 'worldViewProjection', 'cameraPosition', 'center', 'elapsed', 'propagationDuration', 'frontRadius', 'coreSurface', 'detail'],
      needAlphaBlending: true,
    });
    this.alphaMode = Constants.ALPHA_ADD;
    this.transparencyMode = Material.MATERIAL_ALPHABLEND;
    this.backFaceCulling = true;
    this.disableDepthWrite = true;
    this.setFloat('detail', mobile ? 0 : 1);
    this.onBindObservable.add(mesh => {
      const state = mesh?.metadata?.ruptureState as RuptureVisualState | undefined;
      if (!mesh || !state || !scene.activeCamera) return;
      const effect = this.getEffect();
      effect?.setVector3('cameraPosition', scene.activeCamera.globalPosition);
      effect?.setVector3('center', mesh.getAbsolutePosition());
      effect?.setFloat('elapsed', state.elapsed);
      effect?.setFloat('propagationDuration', state.propagationDuration);
      effect?.setFloat('frontRadius', ruptureFrontRadius(state.elapsed, state.radius, state.propagationDuration));
      effect?.setFloat('coreSurface', mesh.metadata.ruptureCore ? 1 : 0);
    });
  }
}
