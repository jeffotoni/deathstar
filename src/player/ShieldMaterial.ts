import { Color3, Constants, Material, Matrix, Scene, ShaderMaterial } from '@babylonjs/core';

export type ShieldVisualPreset = 'SHIELD_SOFT' | 'SHIELD_BALANCED' | 'SHIELD_BRIGHT';
export type ShieldVisualSettings = {
  centerAlpha: number; edgeIntensity: number; fresnelPower: number;
  fresnelBias: number; emissiveIntensity: number;
};
export const SHIELD_VISUAL_PRESETS: Record<ShieldVisualPreset, ShieldVisualSettings> = {
  SHIELD_SOFT: { centerAlpha: 0, edgeIntensity: .32, fresnelPower: 2.6, fresnelBias: 0, emissiveIntensity: .85 },
  SHIELD_BALANCED: { centerAlpha: 0, edgeIntensity: .48, fresnelPower: 2.1, fresnelBias: 0, emissiveIntensity: .95 },
  SHIELD_BRIGHT: { centerAlpha: 0, edgeIntensity: .6, fresnelPower: 1.8, fresnelBias: 0, emissiveIntensity: 1.05 },
};

const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
uniform mat4 world;
uniform mat4 worldViewProjection;
uniform mat4 normalWorld;
varying vec3 vPositionW;
varying vec3 vNormalW;
varying vec3 vLocal;
void main() {
  vPositionW = (world * vec4(position, 1.0)).xyz;
  vNormalW = (normalWorld * vec4(normal, 0.0)).xyz;
  vLocal = position;
  gl_Position = worldViewProjection * vec4(position, 1.0);
}`;
const fragmentSource = `
precision highp float;
varying vec3 vPositionW;
varying vec3 vNormalW;
varying vec3 vLocal;
uniform vec3 cameraPosition;
uniform vec3 pearlColor;
uniform float centerAlpha;
uniform float edgeIntensity;
uniform float fresnelPower;
uniform float fresnelBias;
uniform float emissiveIntensity;
uniform float elapsed;
uniform float impact;
uniform float solidDiagnostic;
void main() {
  float facing = clamp(abs(dot(normalize(vNormalW), normalize(cameraPosition - vPositionW))), 0.0, 1.0);
  float grazing = 1.0 - facing;
  float fresnel = pow(clamp(grazing + fresnelBias, 0.0, 1.0), fresnelPower);
  // Continuous low-amplitude surface modulation: no discarded pixels, grids or stipple.
  float wave = 0.97 + 0.03 * sin(vLocal.y * 2.4 + vLocal.z * 1.3 - elapsed * 1.2);
  // Fade at the outermost silhouette, instead of a hard outline-renderer stroke.
  float feather = smoothstep(0.0, 0.07, facing);
  float opacity = (centerAlpha + edgeIntensity * fresnel * wave) * feather;
  opacity = clamp(opacity * (1.0 + impact * 0.18), 0.0, 0.72);
  vec3 energy = pearlColor * emissiveIntensity;
  if (solidDiagnostic > 0.5) { opacity = 1.0; energy = pearlColor; }
  gl_FragColor = vec4(energy, opacity);
}`;

/** One existing ellipsoid, one transparent pass; no texture, outline or bloom dependency. */
export class ShieldMaterial extends ShaderMaterial {
  private readonly inverseWorld = Matrix.Identity();
  private readonly normalWorld = Matrix.Identity();
  constructor(scene: Scene) {
    super('player shield pearl field', scene, { vertexSource, fragmentSource }, {
      attributes: ['position', 'normal'],
      uniforms: ['world', 'worldViewProjection', 'normalWorld', 'cameraPosition', 'pearlColor',
        'centerAlpha', 'edgeIntensity', 'fresnelPower', 'fresnelBias', 'emissiveIntensity', 'elapsed', 'impact', 'solidDiagnostic'],
      needAlphaBlending: true,
    });
    // SRC_ALPHA, ONE: output adds light and cannot multiply/darken the ship behind it.
    this.alphaMode = Constants.ALPHA_ADD;
    this.transparencyMode = Material.MATERIAL_ALPHABLEND;
    this.backFaceCulling = true;
    this.disableDepthWrite = true;
    this.setColor3('pearlColor', Color3.FromHexString('#F4F7FA'));
    this.configure(SHIELD_VISUAL_PRESETS.SHIELD_BALANCED);
    this.animate(0, 0);
    this.setFloat('solidDiagnostic', 0);
    this.onBindObservable.add(mesh => {
      if (!mesh || !scene.activeCamera) return;
      // Inverse transpose is required for the shield's existing nonuniform scale.
      mesh.getWorldMatrix().invertToRef(this.inverseWorld);
      this.inverseWorld.transposeToRef(this.normalWorld);
      this.getEffect()?.setMatrix('normalWorld', this.normalWorld);
      this.getEffect()?.setVector3('cameraPosition', scene.activeCamera.globalPosition);
    });
  }
  configure(settings: ShieldVisualSettings) {
    this.setFloat('centerAlpha', Math.max(0, Math.min(.05, settings.centerAlpha)));
    this.setFloat('edgeIntensity', Math.max(0, Math.min(.72, settings.edgeIntensity)));
    this.setFloat('fresnelPower', Math.max(.5, settings.fresnelPower));
    this.setFloat('fresnelBias', Math.max(0, Math.min(.1, settings.fresnelBias)));
    this.setFloat('emissiveIntensity', Math.max(0, Math.min(1.2, settings.emissiveIntensity)));
  }
  animate(time: number, impact: number) {
    this.setFloat('elapsed', time);
    this.setFloat('impact', impact);
  }
  diagnostic(solid: boolean) {
    this.setFloat('solidDiagnostic', solid ? 1 : 0);
    this.alphaMode = solid ? Constants.ALPHA_COMBINE : Constants.ALPHA_ADD;
  }
}
