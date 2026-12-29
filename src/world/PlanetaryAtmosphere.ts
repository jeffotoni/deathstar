import { Color3, Constants, DirectionalLight, Material, Scene, ShaderMaterial, StandardMaterial, Vector2, Vector3 } from '@babylonjs/core';

export interface PlanetAtmosphereSettings {
  surfaceRadius: number;
  outerRadius: number;
  color: string;
  density: number;
  simple?: boolean;
}

const vertexSource = `
precision highp float;
attribute vec3 position;
uniform mat4 world;
uniform mat4 worldViewProjection;
varying vec3 vPositionW;
void main() {
  vPositionW = (world * vec4(position, 1.0)).xyz;
  gl_Position = worldViewProjection * vec4(position, 1.0);
}`;

const fragmentSource = `
precision highp float;
varying vec3 vPositionW;
uniform vec3 cameraPosition;
uniform vec3 planetCenter;
uniform vec2 radii;
uniform vec3 sunDirection;
uniform vec3 scatterColor;
uniform float strength;
uniform float simpleMode;
void main() {
  vec3 ray = normalize(vPositionW - cameraPosition);
  vec3 toCenter = planetCenter - cameraPosition;
  float closest = dot(toCenter, ray);
  float impact2 = max(0.0, dot(toCenter, toCenter) - closest * closest);
  float outerChord = sqrt(max(0.0, radii.y * radii.y - impact2));
  float start = max(0.0, closest - outerChord);
  float end = closest + outerChord;
  if (impact2 < radii.x * radii.x) {
    // The opaque surface ends the visible atmospheric path. No back shell.
    end = min(end, closest - sqrt(max(0.0, radii.x * radii.x - impact2)));
  }
  float stepLength = max(0.0, end - start) * 0.25;
  float thickness = max(0.001, radii.y - radii.x);
  float opticalDepth = 0.0;
  // Four fixed samples through a thin shell, no volumetric texture or long march.
  for (int i = 0; i < 4; i++) {
    if (simpleMode > 0.5 && (i == 1 || i == 3)) continue;
    vec3 relative = cameraPosition + ray * (start + (float(i) + 0.5) * stepLength) - planetCenter;
    float radius = length(relative);
    float altitude = clamp((radius - radii.x) / thickness, 0.0, 1.0);
    float daylight = smoothstep(-0.14, 0.22, dot(relative / max(radius, 0.001), sunDirection));
    opticalDepth += exp(-altitude * 4.0) * daylight * stepLength / thickness;
  }
  float scattering = 1.0 - exp(-opticalDepth * strength);
  // Path length goes to zero at the outer silhouette: no hard luminous ring.
  vec3 tint = mix(scatterColor, vec3(0.86, 0.94, 1.0), 0.16);
  gl_FragColor = vec4(tint, scattering);
}`;

/** Reuses the existing atmosphere geometry; alpha remains the regional fade input. */
export class PlanetAtmosphereMaterial extends ShaderMaterial {
  constructor(name: string, scene: Scene, readonly atmosphereSettings: PlanetAtmosphereSettings) {
    super(name, scene, { vertexSource, fragmentSource }, {
      attributes: ['position'],
      uniforms: ['world', 'worldViewProjection', 'cameraPosition', 'planetCenter', 'radii', 'sunDirection', 'scatterColor', 'strength', 'simpleMode'],
      needAlphaBlending: true,
    });
    this.alpha = atmosphereSettings.density;
    this.setFloat('simpleMode', atmosphereSettings.simple ? 1 : 0);
    this.alphaMode = Constants.ALPHA_ADD;
    this.transparencyMode = Material.MATERIAL_ALPHABLEND;
    this.backFaceCulling = true;
    this.disableDepthWrite = true;
    this.forceDepthWrite = false;
    this.setColor3('scatterColor', Color3.FromHexString(atmosphereSettings.color));
    const light = scene.lights.find(candidate => candidate instanceof DirectionalLight) as DirectionalLight | undefined;
    const direction = new Vector3(.8, .35, -.6).normalize();
    const radii = new Vector2(atmosphereSettings.surfaceRadius, atmosphereSettings.outerRadius);
    this.onBindObservable.add(mesh => {
      if (!mesh || !scene.activeCamera) return;
      if (light) direction.copyFrom(light.direction).negateInPlace().normalize();
      const scale = Math.max(Math.abs(mesh.absoluteScaling.x), Math.abs(mesh.absoluteScaling.y), Math.abs(mesh.absoluteScaling.z));
      // onBind runs after ShaderMaterial's cached uniform upload. Update the
      // active effect directly so camera motion and fade apply this frame.
      const effect = this.getEffect();
      effect?.setVector3('cameraPosition', scene.activeCamera.globalPosition);
      effect?.setVector3('planetCenter', mesh.getAbsolutePosition());
      effect?.setVector2('radii', radii.set(atmosphereSettings.surfaceRadius * scale, atmosphereSettings.outerRadius * scale));
      effect?.setVector3('sunDirection', direction);
      effect?.setFloat('strength', Math.max(0, this.alpha) * .75);
    });
  }
}

/** Respect the existing RGBA cloud map instead of drawing its dark full sphere. */
export function configurePlanetCloudMaterial(material: StandardMaterial) {
  if (material.diffuseTexture) material.diffuseTexture.hasAlpha = true;
  material.useAlphaFromDiffuseTexture = true;
  material.transparencyMode = Material.MATERIAL_ALPHABLEND;
  material.disableLighting = false;
  material.specularColor = Color3.Black();
  material.backFaceCulling = true;
  material.disableDepthWrite = true;
  material.forceDepthWrite = false;
}
