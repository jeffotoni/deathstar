import { Color3, Color4, Constants, DynamicTexture, FreeCamera, Matrix, Mesh, MeshBuilder, Quaternion, Scene, StandardMaterial, Texture, TransformNode, Vector3, VertexBuffer, VertexData } from '@babylonjs/core';
import { BackgroundMaterial } from '@babylonjs/core/Materials/Background/backgroundMaterial';
import { EquiRectangularCubeTexture } from '@babylonjs/core/Materials/Textures/equiRectangularCubeTexture';
import { AssetManager } from '../core/AssetManager';
import { BUILD_ID } from '../config';
import type { Target } from '../weapons/ProjectileManager';
import { COSMIC_PHENOMENA_CATALOG, SPACE_REGION_DEFINITIONS, type CosmicPhenomenonDefinition } from './universe/RegionCatalog';
import type { RegionDefinition, SpaceRegionId } from './universe/RegionDefinition';
import { UniverseManager } from './universe/UniverseManager';
import { PlanetAtmosphereMaterial, configurePlanetCloudMaterial } from './PlanetaryAtmosphere';
type SpaceRegionDefinition = RegionDefinition;

export const SOLAR_DANGER_RADIUS = 1800;
export const SOLAR_STAR_RADIUS = 120;
export const SOLAR_WARNING_SURFACE_DISTANCE = 4200;
export const SOLAR_THERMAL_SURFACE_DISTANCE = 1400;
export const SOLAR_CRITICAL_SURFACE_DISTANCE = 350;
const SOLAR_BOUNDARY_VISIBLE_DISTANCE = 5200;
const NARIS_VISUAL_RADIUS = 1300;
/** Arcade navigation bands. These are environmental telemetry, not gameplay physics. */
export const NARIS_ORBITAL_APPROACH_DISTANCE = 9000;
export const NARIS_ORBITAL_REGION_DISTANCE = 3500;
export const NARIS_SAFE_APPROACH_CLEARANCE = 180;

export type PlanetSurfaceProfile = 'habitable' | 'desert' | 'alien' | 'rocky';
type SpaceLayer = 'all' | 'deep' | 'planetary' | 'combat';
export type PlanetLabMode = 'distant' | 'intermediate' | 'horizon';
export type OrbitalRegion = 'deep-space' | 'planetary-approach' | 'orbital-region';
export type SolarHazardZone = 'SAFE' | 'WARNING' | 'THERMAL_DAMAGE' | 'CRITICAL';
export { COSMIC_PHENOMENA_CATALOG, SPACE_REGION_DEFINITIONS } from './universe/RegionCatalog';
export type { CosmicPhenomenonDefinition, CosmicPhenomenonKind } from './universe/RegionCatalog';
export type { RegionDefinition, SpaceRegionId } from './universe/RegionDefinition';

export interface OrbitalNavigationSnapshot {
  destination: string;
  spaceRegionId: SpaceRegionId;
  spaceRegionName: string;
  region: OrbitalRegion;
  surfaceDistance: number;
  altitude: number;
  centerDistance: number;
  visualRadius: number;
  safeApproachDistance: number;
  approachBandDistance: number;
  orbitalBandDistance: number;
  regionNeighborId: SpaceRegionId;
  regionNeighborName: string;
  regionNeighborDistance: number;
  regionNeighborDirection: 'ahead' | 'behind' | 'port' | 'starboard' | 'above' | 'below';
}

export function celestialSurfaceDistance(position: Vector3, center: Vector3, radius: number) {
  return Math.max(0, Vector3.Distance(position, center) - Math.max(0, radius));
}

export function classifyOrbitalRegion(surfaceDistance: number, approachDistance = NARIS_ORBITAL_APPROACH_DISTANCE, orbitalDistance = NARIS_ORBITAL_REGION_DISTANCE): OrbitalRegion {
  if (surfaceDistance <= orbitalDistance) return 'orbital-region';
  if (surfaceDistance <= approachDistance) return 'planetary-approach';
  return 'deep-space';
}

export function solarSurfaceDistanceFromCenterDistance(centerDistance: number, starRadius = SOLAR_STAR_RADIUS) {
  return Math.max(0, centerDistance - starRadius);
}

export function classifySolarHazard(centerDistance: number): SolarHazardZone {
  const surfaceDistance = solarSurfaceDistanceFromCenterDistance(centerDistance);
  if (surfaceDistance <= SOLAR_CRITICAL_SURFACE_DISTANCE) return 'CRITICAL';
  if (surfaceDistance <= SOLAR_THERMAL_SURFACE_DISTANCE) return 'THERMAL_DAMAGE';
  if (surfaceDistance <= SOLAR_WARNING_SURFACE_DISTANCE) return 'WARNING';
  return 'SAFE';
}

export interface CelestialBodyDefinition {
  readonly id: string;
  readonly name: string;
  readonly kind: 'planet' | 'moon' | 'moonlet';
  readonly seed: number;
  readonly position: readonly [number, number, number];
  readonly radius: number;
  readonly profile: PlanetSurfaceProfile;
  readonly rotationPeriodSeconds: number;
  readonly rotationDirection: 1 | -1;
}

interface PlanetVisualEntry {
  mesh: Mesh;
  atmosphere?: Mesh;
  clouds?: Mesh;
  rings: Mesh[];
}

interface StationLabState {
  position: Vector3;
  rotation: Vector3;
  scaling: Vector3;
  enabled: boolean;
  hiddenMeshes: { mesh: Mesh; enabled: boolean }[];
  materials: Map<StandardMaterial, boolean>;
  distance: number;
  animationsEnabled: boolean;
}

interface RegionVisualEntry {
  mesh: Mesh;
  regionId: SpaceRegionId;
  fade: boolean;
  baseAlpha: number;
}

function rotationSpeed(periodSeconds: number, direction: 1 | -1 = 1) {
  return direction * Math.PI * 2 / periodSeconds;
}

/** Deterministic low-frequency field shared by procedural planetary surfaces. */
export function planetarySurfaceField(longitude: number, latitude: number, seed: number) {
  return (
    Math.sin(longitude * 1.35 + seed * 0.071) * 0.48 +
    Math.sin(longitude * 2.9 + latitude * 4.1 + seed * 0.013) * 0.25 +
    Math.cos(latitude * 5.1 - longitude * 1.7 + seed * 0.019) * 0.18 +
    Math.sin(longitude * 6.4 + latitude * 8.0 + seed * 0.031) * 0.10 +
    Math.cos(longitude * 9.7 - latitude * 4.2 + seed * 0.047) * 0.06
  );
}

function sphericalField(x: number, y: number, z: number, seed: number, scale: number) {
  return (
    Math.sin((x * 1.71 + y * .83 - z * 1.19) * scale + seed * .071) * .48
    + Math.sin((x * .67 - y * 1.93 + z * .41) * scale * 1.91 + seed * .013) * .27
    + Math.cos((x * 1.18 + y * .29 + z * 1.77) * scale * 2.73 - seed * .019) * .16
    + Math.sin((x * 2.41 - y * .61 - z * .92) * scale * 4.37 + seed * .031) * .09
  );
}

function smoothstep(edge0: number, edge1: number, value: number) {
  const t = Math.max(0, Math.min(1, (value - edge0) / Math.max(.0001, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function seededRandom(seed: number) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 0x100000000;
  };
}

function hexRgb(hex: string): [number, number, number] {
  const value = hex.replace('#', '');
  return [parseInt(value.slice(0, 2), 16), parseInt(value.slice(2, 4), 16), parseInt(value.slice(4, 6), 16)];
}

/** Applies a deterministic, low-cost rock deformation while preserving the logical radius. */
function organicAsteroidShape(mesh: Mesh, seed: number, variant = 0) {
  const positions = mesh.getVerticesData(VertexBuffer.PositionKind);
  const indices = mesh.getIndices();
  if (!positions || !indices) return;
  const profiles = [
    [4.7, 3.8, 5.4, .11], // basaltic
    [3.1, 6.2, 4.2, .16], // elongated
    [7.4, 2.6, 8.1, .13], // fractured
    [5.6, 5.2, 3.5, .19], // depressed
    [2.8, 8.4, 6.7, .14], // copper mineral
    [6.8, 4.1, 9.2, .17], // dark rock
  ][variant % 6];
  const axes = [
    [1.10, .88, 1.00], [1.32, .76, .91], [.86, 1.15, .94],
    [1.18, .92, .76], [.98, .84, 1.24], [.90, 1.04, 1.12],
  ][variant % 6];
  const deformed = positions.slice();
  const colors = new Array<number>((deformed.length / 3) * 4);
  for (let i = 0; i < deformed.length; i += 3) {
    const x = positions[i], y = positions[i + 1], z = positions[i + 2];
    const length = Math.max(0.001, Math.hypot(x, y, z));
    const nx = x / length, ny = y / length, nz = z / length;
    const ridge = 1 + profiles[3] * Math.sin(nx * profiles[0] + seed * .013) * Math.cos(ny * profiles[1] - seed * .009);
    const relief = .08 * Math.sin((nx + nz) * (profiles[2] + 1) + seed * .021) + .045 * Math.cos((ny - nz) * 7.1 + seed * .017);
    const crater = Math.max(0, Math.sin((nx - ny + nz) * (profiles[1] + 2) + seed * .011));
    const notch = 1 - .12 * crater ** 4;
    const scale = Math.max(.62, (0.88 + relief) * ridge * notch);
    deformed[i] = x * scale * axes[0] * (1 + .04 * Math.sin(seed * .03));
    deformed[i + 1] = y * scale * axes[1] * (1 - .035 * Math.cos(seed * .023));
    deformed[i + 2] = z * scale * axes[2] * (1 + .05 * Math.sin(seed * .019));
    const tint = .84 + .16 * ((Math.sin(nx * 5.7 + ny * 3.1 + seed * .007) + 1) * .5);
    const colorIndex = (i / 3) * 4;
    colors[colorIndex] = tint;
    colors[colorIndex + 1] = tint * (.91 + .07 * Math.cos(nz * 4.2 + seed * .01));
    colors[colorIndex + 2] = tint * (.87 + .09 * Math.sin((nx - nz) * 3.8 + seed * .014));
    colors[colorIndex + 3] = 1;
  }
  const normals = new Array<number>(deformed.length).fill(0);
  VertexData.ComputeNormals(deformed, indices, normals);
  mesh.updateVerticesData(VertexBuffer.PositionKind, deformed, false, false);
  mesh.updateVerticesData(VertexBuffer.NormalKind, normals, false, false);
  mesh.setVerticesData(VertexBuffer.ColorKind, colors, false, 4);
}

export function solarHeatAtDistance(distance: number) {
  return Math.max(0, Math.min(1, (SOLAR_DANGER_RADIUS - distance) / (SOLAR_DANGER_RADIUS - 650)));
}

function solarThermalHeatAtDistance(distance: number) {
  const surfaceDistance = solarSurfaceDistanceFromCenterDistance(distance);
  if (surfaceDistance > SOLAR_THERMAL_SURFACE_DISTANCE) return 0;
  if (surfaceDistance <= SOLAR_CRITICAL_SURFACE_DISTANCE) return .72 + .28 * (1 - surfaceDistance / SOLAR_CRITICAL_SURFACE_DISTANCE);
  return .72 * (SOLAR_THERMAL_SURFACE_DISTANCE - surfaceDistance) / (SOLAR_THERMAL_SURFACE_DISTANCE - SOLAR_CRITICAL_SURFACE_DISTANCE);
}

class AsteroidTarget implements Target {
  health: number;
  maxHealth: number;
  readonly velocity = Vector3.Zero();
  fragmentTime = 0;
  readonly name = 'ASTEROID';
  constructor(public readonly id: number, public readonly mesh: Mesh, public radius: number, public readonly isMeteorite = false, private readonly onDestroyed?: (asteroid: AsteroidTarget) => void) {
    this.maxHealth = Math.max(isMeteorite ? 18 : 55, Math.round(radius * (isMeteorite ? 3.4 : 5.8)));
    this.health = this.maxHealth;
  }
  get position() { return this.mesh.position; }
  hit(damage: number) {
    this.health = Math.max(0, this.health - damage);
    if (this.health === 0) { this.mesh.setEnabled(false); this.onDestroyed?.(this); }
  }
  activate(position: Vector3, radius: number, velocity: Vector3, duration: number) {
    this.radius = radius; this.maxHealth = Math.max(18, Math.round(radius * 3.4)); this.health = this.maxHealth; this.fragmentTime = duration;
    this.position.copyFrom(position); this.velocity.copyFrom(velocity); this.mesh.scaling.setAll(radius); this.mesh.setEnabled(true);
  }
}

export class SpaceEnvironment {
  readonly menuBackgroundMode: 'css' | 'babylon';
  private sky: TransformNode;
  private asteroids: AsteroidTarget[] = [];
  private meteoritePool: AsteroidTarget[] = [];
  private star: Mesh;
  private corona: Mesh;
  private solarBoundary: Mesh[] = [];
  private solarBoundaryMaterial: StandardMaterial;
  private menuBackdrop?: Mesh;
  private menuCamera?: FreeCamera;
  private menuPresentation = false;
  private readonly simpleAtmosphere: boolean;
  private readonly visuals: AssetManager['visuals'];
  private menuArtworkMeshes: Mesh[] = [];
  private menuArtworkMeshStates = new Map<Mesh, boolean>();
  private planetarySpace: TransformNode;
  private ambientRoots: TransformNode[] = [];
  private rotatingBodies: { mesh: Mesh; speed: number }[] = [];
  private celestialBodies: CelestialBodyDefinition[] = [];
  private readonly environmentRandom = seededRandom(0x5a17c0de);
  private readonly debugLayer: SpaceLayer;
  private readonly atmospheresEnabled: boolean;
  private starTime = 0;
  private narisPlanet!: Mesh;
  private narisAtmosphere!: Mesh;
  private narisClouds!: Mesh;
  private narisRings: Mesh[] = [];
  private planetVisuals = new Map<string, PlanetVisualEntry>();
  private stationRoot!: TransformNode;
  private stationMeshes: Mesh[] = [];
  private stationRotatingMeshes: { mesh: Mesh; speed: number }[] = [];
  private regionRoot!: TransformNode;
  private regionVisuals: RegionVisualEntry[] = [];
  private universeManager!: UniverseManager;
  private regionResources = new Map<SpaceRegionId, { meshes: Mesh[]; roots: TransformNode[]; materials: (StandardMaterial | PlanetAtmosphereMaterial)[]; textures: Texture[] }>();
  private regionRotators: { root: TransformNode; speed: number }[] = [];
  private stationLabState?: StationLabState;
  private planetLabState?: {
    entries: { mesh: Mesh; position: Vector3; rotation: Vector3; scaling: Vector3; enabled: boolean }[];
    hiddenMeshes: { mesh: Mesh; enabled: boolean }[];
    materials: Map<StandardMaterial | PlanetAtmosphereMaterial, boolean>;
    origin: Vector3;
    direction: Vector3;
    distance: number;
  };
  private asteroidLabState?: {
    entries: { asteroid: AsteroidTarget; position: Vector3; rotation: Vector3; scaling: Vector3; enabled: boolean }[];
    materialWireframes: Map<StandardMaterial, boolean>;
  };
  private celestialLabState?: {
    entries: { visual: PlanetVisualEntry; position: Vector3; rotation: Vector3; scaling: Vector3; enabled: boolean }[];
    hiddenMeshes: { mesh: Mesh; enabled: boolean }[];
    materials: Map<StandardMaterial | PlanetAtmosphereMaterial, boolean>;
    selected: string;
    origin: Vector3;
    direction: Vector3;
    distance: number;
  };
  readonly solarPosition = new Vector3(-1800, 1200, 14000);
  constructor(private scene: Scene, assets: AssetManager) {
    const query = new URLSearchParams(location.search);
    const graphicsQuality = assets.quality;
    this.visuals = assets.visuals;
    this.simpleAtmosphere = (query.has('perf') && query.get('perfAtmosphere') === 'simple') || graphicsQuality.simpleAtmosphere;
    this.menuBackgroundMode = query.get('menuBackground')?.toLowerCase() === 'babylon' ? 'babylon' : 'css';
    const requestedLayer = query.get('spaceLayer')?.toLowerCase();
    this.debugLayer = requestedLayer === 'deep' || requestedLayer === 'planetary' || requestedLayer === 'combat' ? requestedLayer : 'all';
    this.atmospheresEnabled = query.get('spaceAtmosphere')?.toLowerCase() !== 'off';
    scene.clearColor = new Color4(0.015, 0.024, 0.048, this.menuBackgroundMode === 'css' ? 0 : 1);
    this.sky = new TransformNode('distant sky', scene);
    this.planetarySpace = new TransformNode('planetary space', scene);
    const star = MeshBuilder.CreateSphere('starfield', { diameter: 1, segments: 3 }, scene);
    star.parent = this.sky; star.material = assets.material('starlight', '#d5e5fa', 1); star.isPickable = false;
    const matrices = new Float32Array(2100 * 16);
    for (let i = 0; i < 2100; i++) {
      const dir = new Vector3(this.environmentRandom() - 0.5, this.environmentRandom() - 0.5, this.environmentRandom() - 0.5).normalize();
      const size = this.environmentRandom() < 0.035 ? 5.5 : 1.6 + this.environmentRandom() * 1.8;
      Matrix.Compose(new Vector3(size, size, size), Quaternion.Identity(), dir.scale(6500 + this.environmentRandom() * 1000)).copyToArray(matrices, i * 16);
    }
    const starfieldMaterial = assets.material('starlight', '#d5e5fa', 1);
    starfieldMaterial.disableLighting = true; starfieldMaterial.diffuseColor = Color3.Black(); starfieldMaterial.emissiveColor = Color3.FromHexString('#d5e5fa').scale(1.35);
    star.material = starfieldMaterial; star.thinInstanceSetBuffer('matrix', matrices); star.alwaysSelectAsActiveMesh = true;
    this.deepSpacePanorama();
    this.star = MeshBuilder.CreateSphere('Náris star', { diameter: 240, segments: 24 }, scene);
    this.star.position.copyFrom(this.solarPosition); this.star.isPickable = false;
    const starMaterial = assets.material('Náris star light', '#fff0a8', 8);
    starMaterial.disableLighting = true; starMaterial.diffuseColor = Color3.Black(); starMaterial.specularColor = Color3.Black(); this.star.material = starMaterial;
    this.corona = MeshBuilder.CreateSphere('Náris star corona', { diameter: 440, segments: 16 }, scene);
    this.corona.position.copyFrom(this.solarPosition); this.corona.isPickable = false;
    const coronaMaterial = assets.material('Náris star corona', '#ffb34d', 2);
    coronaMaterial.disableLighting = true; coronaMaterial.diffuseColor = Color3.Black(); coronaMaterial.specularColor = Color3.Black(); coronaMaterial.alpha = 0.055; coronaMaterial.alphaMode = Constants.ALPHA_ADD; coronaMaterial.backFaceCulling = false; this.corona.material = coronaMaterial;
    const boundaryMaterial = this.solarBoundaryMaterial = assets.material('Náris solar exclusion boundary', '#ffbf67', 2);
    boundaryMaterial.disableLighting = true; boundaryMaterial.diffuseColor = Color3.Black(); boundaryMaterial.specularColor = Color3.Black(); boundaryMaterial.alpha = 0.11; boundaryMaterial.alphaMode = Constants.ALPHA_ADD; boundaryMaterial.backFaceCulling = false; boundaryMaterial.forceDepthWrite = false;
    for (const [name, rotation] of [
      ['horizontal', Vector3.Zero()],
      ['vertical', new Vector3(Math.PI / 2, 0, 0)],
      ['cross', new Vector3(0, 0, Math.PI / 2)],
    ] as [string, Vector3][]) {
      const ring = MeshBuilder.CreateTorus(`solar exclusion ring ${name}`, { diameter: SOLAR_DANGER_RADIUS * 2, thickness: 7, tessellation: 128 }, scene);
      ring.position.copyFrom(this.solarPosition); ring.rotation.copyFrom(rotation); ring.isPickable = false; ring.material = boundaryMaterial;
      this.solarBoundary.push(ring);
    }
    // Náris is the V6.0.8 visual pilot: the larger radius is an environmental
    // presentation change only. It has no collision target or gameplay radius.
    const planet = MeshBuilder.CreateSphere('Náris', { diameter: 2600, segments: this.visuals.planetSegments(64) }, scene);
    planet.parent = this.planetarySpace;
    // Landmarks stay in world space so the pilot can pass them and leave them behind.
    planet.position.set(2700, 650, 4800);
    const planetTexture = this.surfaceTexture('Náris habitable organic surface', '#286c9c', ['#5aaeaf', '#91b99d', '#638e79'], 13, 'habitable', scene);
    const planetMat = new StandardMaterial('Náris habitable surface material', scene); planetMat.diffuseTexture = planetTexture; planetMat.emissiveTexture = planetTexture; planetTexture.wrapU = Texture.WRAP_ADDRESSMODE; planetTexture.wrapV = Texture.CLAMP_ADDRESSMODE; planetMat.specularColor = Color3.Black(); planetMat.ambientColor = Color3.FromHexString('#315b6e'); planetMat.emissiveColor = new Color3(0.11, 0.12, 0.13); planetMat.roughness = 1; planet.material = planetMat;
    planet.rotation.set(-0.02, 1.92, -0.4);
    const ring = this.createPlanetRing('planet rings inner', planet.position, 3200, 34, '#3e8d99', .16, new Vector3(.38, 0, -.43), scene);
    const ringMiddle = this.createPlanetRing('planet rings middle', planet.position, 3780, 22, '#b1a16c', .11, new Vector3(.38, 0, -.43), scene);
    const ringOuter = this.createPlanetRing('planet rings outer', planet.position, 4300, 12, '#6d8794', .08, new Vector3(.38, 0, -.43), scene);
    const planetAtmosphere = this.createAtmosphere('Náris atmosphere', planet.position, 2640, '#55d6ef', .11, scene, 1300);
    const planetClouds = this.createCloudLayer('Náris cloud systems', planet.position, 2630, 131, scene);
    this.narisPlanet = planet; this.narisAtmosphere = planetAtmosphere; this.narisClouds = planetClouds; this.narisRings = [ring, ringMiddle, ringOuter];
    const moon = MeshBuilder.CreateSphere('moon', { diameter: 260, segments: 32 }, scene);
    moon.parent = this.planetarySpace;
    moon.position.set(-1900, -600, 4800);
    const moonTexture = this.surfaceTexture('Náris moon mineral albedo', '#626a74', ['#353c46', '#8f8473', '#4d5964'], 17, 'rocky', scene);
    const moonMaterial = new StandardMaterial('moon rock matte material', scene);
    moonMaterial.diffuseTexture = moonTexture; moonMaterial.specularColor = Color3.Black(); moonMaterial.emissiveColor = new Color3(.002, .0025, .003); moonMaterial.roughness = 1;
    moon.material = moonMaterial;
    const moonlet = MeshBuilder.CreateSphere('Náris moonlet', { diameter: 210, segments: 20 }, scene);
    moonlet.parent = this.planetarySpace;
    moonlet.position.set(1850, -150, 4450);
    const moonletMaterial = new StandardMaterial('moonlet matte mineral material', scene);
    moonletMaterial.diffuseTexture = this.surfaceTexture('Náris moonlet mineral albedo', '#6c625e', ['#343b43', '#9b826e', '#56636b'], 23, 'rocky', scene);
    moonletMaterial.specularColor = Color3.Black(); moonletMaterial.emissiveColor = new Color3(.0015, .0015, .0018); moonletMaterial.roughness = 1; moonlet.material = moonletMaterial;
    const desert = MeshBuilder.CreateSphere('Khoros', { diameter: 1080, segments: this.visuals.planetSegments(40) }, scene);
    desert.parent = this.planetarySpace;
    desert.position.set(-2450, -300, 5250);
    const desertTexture = this.surfaceTexture('Khoros mineral desert surface', '#b86d48', ['#c79459', '#d9bb88', '#74645c'], 41, 'desert', scene);
    const desertMaterial = new StandardMaterial('Khoros desert surface material', scene); desertMaterial.diffuseTexture = desertTexture; desertTexture.wrapU = Texture.WRAP_ADDRESSMODE; desertTexture.wrapV = Texture.CLAMP_ADDRESSMODE; desertMaterial.specularColor = Color3.Black(); desertMaterial.emissiveColor = new Color3(0.008, 0.003, 0.001); desert.material = desertMaterial;
    const desertAtmosphere = this.createAtmosphere('Khoros atmosphere', desert.position, 1110, '#e18b52', .10, scene, 540);
    const aurelia = MeshBuilder.CreateSphere('Aurelia', { diameter: 1360, segments: this.visuals.planetSegments(44) }, scene);
    aurelia.parent = this.planetarySpace;
    aurelia.position.set(4300, -950, 7900);
    const aureliaTexture = this.surfaceTexture('Aurelia ocean surface', '#254e82', ['#4d9fb1', '#7565a3', '#d29b58'], 73, 'alien', scene);
    const aureliaMaterial = new StandardMaterial('Aurelia ocean surface material', scene); aureliaMaterial.diffuseTexture = aureliaTexture; aureliaTexture.wrapU = Texture.WRAP_ADDRESSMODE; aureliaTexture.wrapV = Texture.CLAMP_ADDRESSMODE; aureliaMaterial.specularColor = Color3.Black(); aureliaMaterial.emissiveColor = new Color3(0.009, 0.014, 0.026); aurelia.material = aureliaMaterial;
    const aureliaRing = this.createPlanetRing('Aurelia orbital rings', aurelia.position, 1850, 28, '#a18bd1', .13, new Vector3(.42, -.18, .28), scene);
    const aureliaRing2 = this.createPlanetRing('Aurelia orbital rings inner', aurelia.position, 1570, 16, '#5d8cc7', .10, new Vector3(.42, -.18, .28), scene);
    const aureliaAtmosphere = this.createAtmosphere('Aurelia atmosphere', aurelia.position, 1380, '#b86be8', .10, scene, 680);
    const aureliaMoon = MeshBuilder.CreateSphere('Aurelia moon', { diameter: 300, segments: 24 }, scene);
    aureliaMoon.parent = this.planetarySpace;
    aureliaMoon.position.set(5050, -770, 7900);
    const aureliaMoonMaterial = new StandardMaterial('Aurelia moon matte rock material', scene);
    aureliaMoonMaterial.diffuseTexture = this.surfaceTexture('Aurelia moon mineral albedo', '#4d5266', ['#303746', '#8a7380', '#5d6879'], 79, 'rocky', scene);
    aureliaMoonMaterial.specularColor = Color3.Black(); aureliaMoonMaterial.emissiveColor = new Color3(.0015, .0015, .002); aureliaMoonMaterial.roughness = 1; aureliaMoon.material = aureliaMoonMaterial;
    this.celestialBodies.push(
      { id: 'naris', name: 'Náris', kind: 'planet', seed: 13, position: [2700, 650, 4800], radius: NARIS_VISUAL_RADIUS, profile: 'habitable', rotationPeriodSeconds: 5400, rotationDirection: 1 },
      { id: 'naris-moon', name: 'Moon', kind: 'moon', seed: 17, position: [-1900, -600, 4800], radius: 130, profile: 'rocky', rotationPeriodSeconds: 5400, rotationDirection: 1 },
      { id: 'naris-moonlet', name: 'Náris moonlet', kind: 'moonlet', seed: 23, position: [1850, -150, 4450], radius: 105, profile: 'rocky', rotationPeriodSeconds: 4200, rotationDirection: -1 },
      { id: 'khoros', name: 'Khoros', kind: 'planet', seed: 41, position: [-2450, -300, 5250], radius: 540, profile: 'desert', rotationPeriodSeconds: 7200, rotationDirection: 1 },
      { id: 'aurelia', name: 'Aurelia', kind: 'planet', seed: 73, position: [4300, -950, 7900], radius: 680, profile: 'alien', rotationPeriodSeconds: 4500, rotationDirection: 1 },
      { id: 'aurelia-moon', name: 'Aurelia moon', kind: 'moon', seed: 79, position: [5050, -770, 7900], radius: 150, profile: 'rocky', rotationPeriodSeconds: 3600, rotationDirection: 1 },
    );
    this.rotatingBodies.push(
      { mesh: planet, speed: rotationSpeed(5400) }, { mesh: planetClouds, speed: rotationSpeed(5100, -1) }, { mesh: moon, speed: rotationSpeed(5400) }, { mesh: moonlet, speed: rotationSpeed(4200, -1) },
      { mesh: desert, speed: rotationSpeed(7200) }, { mesh: aurelia, speed: rotationSpeed(4500) },
      { mesh: aureliaRing, speed: rotationSpeed(4500) * .35 }, { mesh: aureliaRing2, speed: -rotationSpeed(4500) * .18 }, { mesh: aureliaMoon, speed: rotationSpeed(3600) },
    );
    const rockMaterials = [
      assets.material('asteroid basalt', '#3e4652'),
      assets.material('asteroid slate', '#59616b', 0.02),
      assets.material('asteroid mineral', '#6c5960', 0.025),
      assets.material('asteroid copper rock', '#76584c', 0.02),
      assets.material('asteroid dark rock', '#29323d'),
      assets.material('asteroid iron', '#68715f', 0.018),
    ];
    for (const material of rockMaterials) {
      material.specularColor = Color3.Black();
      material.ambientColor = Color3.FromHexString('#3d4d5d');
      material.emissiveColor = material.diffuseColor.scale(0.055);
    }
    for (let i = 0; i < 65; i++) {
      const radius = 4 + this.environmentRandom() ** 2 * 32;
      // Use a smooth UV sphere as the visual base instead of an icosphere.
      // The former left a recognizable triangular lattice even after normal
      // smoothing; deterministic deformation below supplies the low-poly
      // character without imposing large icosahedron faces.
      const mesh = MeshBuilder.CreateSphere('asteroid', { diameter: radius * 2, segments: this.visuals.asteroidSegments, updatable: true }, scene);
      organicAsteroidShape(mesh, 0x4a11 + i * 97, i % 6);
      mesh.position.set((this.environmentRandom() - 0.5) * 2200, (this.environmentRandom() - 0.5) * 1300, 200 + this.environmentRandom() * 2400);
      mesh.rotation.set(this.environmentRandom() * 6, this.environmentRandom() * 6, this.environmentRandom() * 6);
      mesh.scaling.set(0.8 + this.environmentRandom() * 0.5, 0.7 + this.environmentRandom() * 0.5, 0.8 + this.environmentRandom() * 0.4);
      mesh.material = rockMaterials[i % rockMaterials.length]; mesh.isPickable = false; this.asteroids.push(new AsteroidTarget(20000 + i, mesh, radius, false, asteroid => this.spawnMeteorites(asteroid)));
    }
    const meteoriteSource = MeshBuilder.CreateSphere('meteorite source', { diameter: 2, segments: this.visuals.meteoriteSegments, updatable: true }, scene);
    organicAsteroidShape(meteoriteSource, 0x7201, 2);
    meteoriteSource.material = rockMaterials[0]; meteoriteSource.setEnabled(false);
    for (let i = 0; i < 96; i++) {
      const mesh = meteoriteSource.clone('meteorite');
      if (!mesh) continue;
      mesh.material = rockMaterials[i % rockMaterials.length]; mesh.isPickable = false; mesh.setEnabled(false);
      const meteorite = new AsteroidTarget(21000 + i, mesh, 1, true);
      this.asteroids.push(meteorite); this.meteoritePool.push(meteorite);
    }
    meteoriteSource.dispose();
    // Low-poly landmarks add scale and parallax without entering collision or
    // target lists. They share materials and remain lightweight ambient meshes.
    const outerPlanet = MeshBuilder.CreateSphere('Vesta outer planet', { diameter: 840, segments: this.visuals.planetSegments(36) }, scene);
    outerPlanet.parent = this.planetarySpace;
    outerPlanet.position.set(-3600, 1250, 7600);
    const outerMaterial = new StandardMaterial('outer planet basalt material', scene);
    outerMaterial.diffuseTexture = this.surfaceTexture('Vesta organic rocky surface', '#5d626b', ['#343b43', '#b39a7a', '#766d6a'], 101, 'rocky', scene);
    outerMaterial.diffuseTexture.wrapU = Texture.WRAP_ADDRESSMODE; outerMaterial.diffuseTexture.wrapV = Texture.CLAMP_ADDRESSMODE;
    outerMaterial.specularColor = Color3.Black(); outerPlanet.material = outerMaterial;
    const outerRing = this.createPlanetRing('Vesta orbital ring', outerPlanet.position, 1050, 22, '#b48a55', .09, new Vector3(.55, .18, -.3), scene);
    const outerAtmosphere = this.createAtmosphere('Vesta atmosphere', outerPlanet.position, 850, '#e3a16b', .055, scene, 420);
    this.celestialBodies.push({ id: 'vesta', name: 'Vesta', kind: 'planet', seed: 101, position: [-3600, 1250, 7600], radius: 420, profile: 'rocky', rotationPeriodSeconds: 9000, rotationDirection: 1 });
    this.rotatingBodies.push({ mesh: outerPlanet, speed: rotationSpeed(9000) });
    this.planetVisuals.set('Náris', { mesh: planet, atmosphere: planetAtmosphere, clouds: planetClouds, rings: [ring, ringMiddle, ringOuter] });
    this.planetVisuals.set('moon', { mesh: moon, rings: [] });
    this.planetVisuals.set('Náris moonlet', { mesh: moonlet, rings: [] });
    this.planetVisuals.set('Khoros', { mesh: desert, atmosphere: desertAtmosphere, rings: [] });
    this.planetVisuals.set('Aurelia', { mesh: aurelia, atmosphere: aureliaAtmosphere, rings: [aureliaRing, aureliaRing2] });
    this.planetVisuals.set('Aurelia moon', { mesh: aureliaMoon, rings: [] });
    this.planetVisuals.set('Vesta outer planet', { mesh: outerPlanet, atmosphere: outerAtmosphere, rings: [outerRing] });
    const station = this.createMonumentalStation(assets, scene);
    this.stationRoot = station.root;
    this.stationMeshes = station.meshes;
    this.stationRotatingMeshes = station.rotating;
    this.regionRoot = new TransformNode('expanding deep space regions', scene);
    this.createExpandingRegions();
    this.menuArtworkMeshes = [this.star, this.corona, ...this.solarBoundary, planet, ring, ringMiddle, ringOuter, planetAtmosphere, planetClouds, moon, moonlet, desert, desertAtmosphere, aurelia, aureliaRing, aureliaRing2, aureliaAtmosphere, aureliaMoon, outerPlanet, outerRing, outerAtmosphere, ...this.stationMeshes, ...this.asteroids.map(asteroid => asteroid.mesh), ...this.regionVisuals.map(entry => entry.mesh)];
    for (const mesh of this.menuArtworkMeshes) this.menuArtworkMeshStates.set(mesh, mesh.isEnabled());
    this.applyDebugLayers();
    if (typeof window !== 'undefined') Object.assign(window, {
      __STELLAR_ABYSS_SPACE_DIAGNOSTICS__: {
        build: BUILD_ID,
        layer: this.debugLayer,
        atmospheres: this.atmospheresEnabled,
        panorama: 'local-equirectangular -> EquiRectangularCubeTexture',
        asteroidVariants: 6,
        asteroidCount: this.asteroids.length,
        celestialBodies: this.celestialBodies.map(body => body.id),
        rotationPeriods: Object.fromEntries(this.celestialBodies.map(body => [body.id, body.rotationPeriodSeconds])),
        station: { name: this.stationRoot.name, modules: this.stationMeshes.length },
      },
    });
  }
  /**
   * The relay remains one shared gameplay landmark. Its visual is deliberately
   * assembled from reusable modules so the same structure is used in Original,
   * Station Lab without adding a second scene or collision system.
   */
  private regionDefinition(id: SpaceRegionId) {
    return SPACE_REGION_DEFINITIONS.find(region => region.id === id)!;
  }
  private registerRegionMesh(mesh: Mesh, regionId: SpaceRegionId, fade = false) {
    if (!mesh.parent) mesh.parent = this.regionRoot;
    mesh.isPickable = false;
    const material = mesh.material instanceof StandardMaterial || mesh.material instanceof PlanetAtmosphereMaterial ? mesh.material : undefined;
    this.regionVisuals.push({ mesh, regionId, fade, baseAlpha: material?.alpha ?? 1 });
    return mesh;
  }
  private ensureRegionLoaded(regionId: SpaceRegionId, scene = this.scene) {
    if (regionId === 'limiar' || this.regionResources.has(regionId)) return;
    const region = this.regionDefinition(regionId);
    const beforeMeshes = new Set(scene.meshes);
    const beforeNodes = new Set(scene.transformNodes);
    const beforeMaterials = new Set(scene.materials);
    const beforeTextures = new Set(scene.textures);
    this.createNebulaRegion(region, scene);
    this.createRegionalStars(region, scene);
    this.createRegionalWorlds(region, scene);
    this.createRegionalStructure(region, scene);
    for (const phenomenon of COSMIC_PHENOMENA_CATALOG.filter(item => item.regionId === regionId)) this.createCosmicPhenomenon(phenomenon, scene);
    const meshes = scene.meshes.filter((mesh): mesh is Mesh => mesh instanceof Mesh && !beforeMeshes.has(mesh));
    const roots = scene.transformNodes.filter(node => !beforeNodes.has(node));
    // Own everything created by these synchronous factories, including optional
    // materials/textures with no mesh consumer. Borrowed resources stay outside
    // this region's ownership; unload still checks for surviving consumers.
    const materials = scene.materials.filter((material): material is StandardMaterial | PlanetAtmosphereMaterial => !beforeMaterials.has(material) && (material instanceof StandardMaterial || material instanceof PlanetAtmosphereMaterial));
    const textures = scene.textures.filter((texture): texture is Texture => !beforeTextures.has(texture) && texture instanceof Texture);
    this.regionResources.set(regionId, { meshes, roots, materials, textures });
  }
  private disposeRegion(regionId: SpaceRegionId) {
    const resources = this.regionResources.get(regionId);
    if (!resources) return;
    const meshSet = new Set(resources.meshes);
    this.regionVisuals = this.regionVisuals.filter(entry => !meshSet.has(entry.mesh));
    this.rotatingBodies = this.rotatingBodies.filter(entry => !meshSet.has(entry.mesh));
    const rootSet = new Set(resources.roots);
    this.regionRotators = this.regionRotators.filter(entry => !rootSet.has(entry.root));
    for (const mesh of resources.meshes) if (!mesh.isDisposed()) mesh.dispose(false, false);
    for (const root of resources.roots) if (!root.isDisposed()) root.dispose(false, false);
    for (const material of resources.materials) {
      const stillUsed = this.scene.meshes.some(mesh => mesh.material === material);
      // Textures can be shared by another material; release them only after
      // checking all remaining consumers below.
      if (!stillUsed) material.dispose(false, false);
    }
    for (const texture of resources.textures) {
      const stillUsed = this.scene.materials.some(material => material.getActiveTextures().includes(texture));
      if (!stillUsed) texture.dispose();
    }
    this.regionResources.delete(regionId);
  }
  private regionTexture(name: string, seed: number, palette: readonly [string, string, string], size = 384) {
    const texture = new DynamicTexture(name, { width: size, height: size }, this.scene, false);
    texture.hasAlpha = true;
    const ctx = texture.getContext();
    const pixels = ctx.getImageData(0, 0, size, size);
    const colors = palette.map(hexRgb);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const nx = x / size * 2 - 1, ny = y / size * 2 - 1;
      const radius = Math.hypot(nx, ny);
      const field = Math.sin(nx * 7.1 + seed * .01) * .28 + Math.cos(ny * 5.3 - seed * .017) * .22 + Math.sin((nx + ny) * 12.7 + seed * .023) * .12;
      const density = Math.max(0, 1 - radius) * Math.max(0, .62 + field);
      const mix = Math.max(0, Math.min(1, .5 + field));
      const a = colors[0], b = colors[1], c = colors[2];
      const blend = (u: number, v: number, amount: number) => u + (v - u) * amount;
      const color = [blend(blend(a[0], b[0], mix), c[0], density * .35), blend(blend(a[1], b[1], mix), c[1], density * .35), blend(blend(a[2], b[2], mix), c[2], density * .35)];
      const index = (y * size + x) * 4;
      pixels.data[index] = color[0]; pixels.data[index + 1] = color[1]; pixels.data[index + 2] = color[2]; pixels.data[index + 3] = Math.round(Math.max(0, Math.min(1, density * .72)) * 255);
    }
    ctx.putImageData(pixels, 0, 0); texture.update(); texture.updateSamplingMode(Texture.TRILINEAR_SAMPLINGMODE);
    return texture;
  }
  private createNebulaRegion(region: SpaceRegionDefinition, scene: Scene) {
    const texture = this.regionTexture(`nebula ${region.id}`, region.seed, region.palette, 384);
    const material = new StandardMaterial(`nebula ${region.id} material`, scene);
    material.diffuseTexture = texture; material.opacityTexture = texture; material.emissiveTexture = texture; material.useAlphaFromDiffuseTexture = true; material.disableLighting = true; material.diffuseColor = Color3.White(); material.emissiveColor = Color3.White().scale(.28); material.alpha = .38; material.alphaMode = Constants.ALPHA_COMBINE; material.backFaceCulling = false; material.disableDepthWrite = true; material.forceDepthWrite = false;
    const center = Vector3.FromArray(region.center);
    const orientations = [new Vector3(.12, -.25, .08), new Vector3(-.6, .5, .2), new Vector3(1.1, .15, -.3)];
    const sizes = [5200, 3800, 3000];
    for (let index = 0; index < orientations.length; index++) {
      const cloud = MeshBuilder.CreatePlane(`nebula ${region.id} filament ${index}`, { size: 2 }, scene);
      cloud.position.copyFrom(center.add(new Vector3((index - 1) * 1800, (index % 2 ? 1 : -1) * 900, index * 650 - 500)));
      cloud.rotation.copyFrom(orientations[index]); cloud.scaling.set(sizes[index], sizes[index] * (.55 + index * .16), 1); cloud.material = material;
      this.registerRegionMesh(cloud, region.id, true);
    }
  }
  private createRegionalStars(region: SpaceRegionDefinition, scene: Scene) {
    const star = MeshBuilder.CreateSphere(`regional stars ${region.id}`, { diameter: 1, segments: 3 }, scene);
    const material = new StandardMaterial(`regional stars ${region.id} material`, scene);
    material.disableLighting = true; material.diffuseColor = Color3.Black(); material.emissiveColor = Color3.FromHexString(region.palette[1]).scale(1.8); material.alpha = .9; star.material = material;
    const random = seededRandom(region.seed); const matrices = new Float32Array(180 * 16); const center = Vector3.FromArray(region.center);
    for (let index = 0; index < 180; index++) {
      const offset = new Vector3((random() - .5) * 10000, (random() - .5) * 6000, (random() - .5) * 9000);
      const size = random() < .025 ? 5 : 1 + random() * 2.2;
      Matrix.Compose(new Vector3(size, size, size), Quaternion.Identity(), center.add(offset)).copyToArray(matrices, index * 16);
    }
    star.thinInstanceSetBuffer('matrix', matrices); star.alwaysSelectAsActiveMesh = true; this.registerRegionMesh(star, region.id, true);
  }
  private createRegionalWorlds(region: SpaceRegionDefinition, scene: Scene) {
    const center = Vector3.FromArray(region.center);
    const isPillars = region.id === 'pilares-cosmicos';
    const isIce = region.id === 'mar-de-gelo';
    const isCrimson = region.id === 'coracao-rubro';
    const diameter = isPillars ? 1600 : isIce ? 1750 : isCrimson ? 1900 : 2100;
    const offset = isPillars ? new Vector3(1450, 850, 850) : isIce ? new Vector3(-1200, 850, 600) : isCrimson ? new Vector3(1350, -450, 900) : new Vector3(-2100, -500, 900);
    const planet = MeshBuilder.CreateSphere(`${region.name} world`, { diameter, segments: this.visuals.planetSegments(40) }, scene);
    planet.position.copyFrom(center.add(offset));
    const profile: PlanetSurfaceProfile = isPillars || region.id === 'veu-aurora' ? 'alien' : isIce ? 'rocky' : isCrimson || region.id === 'fronteira-perdida' ? 'rocky' : 'desert';
    const base = isIce ? '#6b87a2' : isCrimson ? '#713b43' : region.id === 'veu-aurora' ? '#3d557e' : region.id === 'fronteira-perdida' ? '#3f536a' : isPillars ? '#384b8d' : '#9c4a55';
    const accents: [string, string, string] = isIce ? ['#a9d9e8', '#d9eef0', '#809ac7'] : isCrimson ? ['#a9554a', '#db8a54', '#6f3044'] : region.id === 'veu-aurora' ? ['#64d2c5', '#b67bd0', '#527fb2'] : region.id === 'fronteira-perdida' ? ['#7897b0', '#a48ac4', '#546377'] : isPillars ? ['#8b65bd', '#56b6ba', '#d48a58'] : ['#d17a56', '#d6b46a', '#5b4159'];
    const texture = this.surfaceTexture(`${region.name} world surface`, base, accents, region.seed, profile, scene);
    const material = new StandardMaterial(`${region.name} world material`, scene); material.diffuseTexture = texture; material.specularColor = Color3.Black(); material.emissiveColor = new Color3(.012, .008, .02); material.roughness = 1; planet.material = material;
    this.registerRegionMesh(planet, region.id); this.rotatingBodies.push({ mesh: planet, speed: rotationSpeed(isPillars ? 6400 : 7200) });
    const atmosphere = this.createAtmosphere(`${region.name} world atmosphere`, planet.position, diameter + 40, isIce ? '#a9e8ff' : isCrimson ? '#ef8f66' : isPillars ? '#9d7be8' : '#e09b64', .07, scene, diameter / 2);
    this.registerRegionMesh(atmosphere, region.id, true);
    const moon = MeshBuilder.CreateSphere(`${region.name} moon`, { diameter: isPillars ? 260 : isIce ? 320 : 340, segments: 20 }, scene);
    moon.position.copyFrom(planet.position.add(new Vector3(isPillars ? 2100 : isIce ? 2400 : -2500, isPillars ? -500 : 700, 300)));
    const moonMaterial = new StandardMaterial(`${region.name} moon material`, scene); moonMaterial.diffuseTexture = this.surfaceTexture(`${region.name} moon mineral surface`, isIce ? '#7d8fa2' : '#5e6573', isIce ? ['#cfdae0', '#6f8da4', '#435469'] : ['#343c4a', '#9a806e', '#536b72'], region.seed + 8, 'rocky', scene); moonMaterial.specularColor = Color3.Black(); moonMaterial.roughness = 1; moon.material = moonMaterial;
    this.registerRegionMesh(moon, region.id); this.rotatingBodies.push({ mesh: moon, speed: rotationSpeed(isPillars ? 5000 : 5800, -1) });
  }
  private createRegionalStructure(region: SpaceRegionDefinition, scene: Scene) {
    const root = new TransformNode(`${region.name} orbital observatory`, scene); root.parent = this.regionRoot; root.position.copyFrom(Vector3.FromArray(region.center).add(new Vector3(-1100, 500, 700)));
    const alloy = new StandardMaterial(`${region.name} observatory alloy`, scene); alloy.diffuseColor = Color3.FromHexString('#66788b'); alloy.specularColor = Color3.Black(); alloy.roughness = .8;
    const cyan = new StandardMaterial(`${region.name} observatory cyan`, scene); cyan.disableLighting = true; cyan.diffuseColor = Color3.Black(); cyan.emissiveColor = Color3.FromHexString(region.palette[1]).scale(1.2);
    const core = MeshBuilder.CreateCylinder(`${region.name} observatory core`, { diameter: 360, height: 180, tessellation: 24 }, scene); core.parent = root; core.material = alloy;
    const ring = MeshBuilder.CreateTorus(`${region.name} observatory ring`, { diameter: 620, thickness: 18, tessellation: 48 }, scene); ring.parent = root; ring.rotation.x = Math.PI / 2; ring.material = cyan;
    for (const side of [-1, 1]) {
      const panel = MeshBuilder.CreateBox(`${region.name} observatory solar panel`, { width: 520, height: 12, depth: 150 }, scene); panel.parent = root; panel.position.set(side * 430, 0, 0); panel.material = alloy;
      const light = MeshBuilder.CreateBox(`${region.name} observatory beacon`, { width: 20, height: 20, depth: 20 }, scene); light.parent = root; light.position.set(side * 430, 25, 0); light.material = cyan;
    }
    const antenna = MeshBuilder.CreateCylinder(`${region.name} observatory antenna`, { diameter: 18, height: 430, tessellation: 12 }, scene); antenna.parent = root; antenna.position.y = 260; antenna.material = alloy;
    const meshes = root.getChildMeshes().filter((mesh): mesh is Mesh => mesh instanceof Mesh);
    for (const mesh of meshes) this.registerRegionMesh(mesh, region.id, mesh.material === cyan);
    this.regionRotators.push({ root, speed: .018 });
    this.createRegionalIdentity(region, scene);
  }
  /** Adds a small number of reusable silhouettes so each region reads as a
   * place, rather than as the same panorama with a different tint. */
  private createRegionalIdentity(region: SpaceRegionDefinition, scene: Scene) {
    const center = Vector3.FromArray(region.center);
    const root = new TransformNode(`${region.name} identity landmark`, scene);
    root.parent = this.regionRoot;
    root.position.copyFrom(center);
    const primary = new StandardMaterial(`${region.name} identity primary`, scene);
    primary.diffuseColor = Color3.FromHexString(region.id === 'pilares-cosmicos' ? '#8f6c68' : region.id === 'forja-estelar' ? '#6e476e' : region.id === 'veu-aurora' ? '#507e8f' : region.id === 'mar-de-gelo' ? '#7c9ca9' : region.id === 'coracao-rubro' ? '#87443e' : '#33445f');
    primary.specularColor = Color3.Black(); primary.roughness = 1;
    const accent = new StandardMaterial(`${region.name} identity accent`, scene);
    accent.disableLighting = true; accent.diffuseColor = Color3.Black();
    accent.emissiveColor = Color3.FromHexString(region.id === 'pilares-cosmicos' ? '#d08a55' : region.id === 'forja-estelar' ? '#d05a9d' : region.id === 'veu-aurora' ? '#62d3c9' : region.id === 'mar-de-gelo' ? '#83d8e5' : region.id === 'coracao-rubro' ? '#e06b4e' : '#7c4aa5').scale(.8);
    accent.alpha = .72; accent.alphaMode = Constants.ALPHA_COMBINE; accent.disableDepthWrite = true;
    const meshes: Mesh[] = [];
    if (region.id === 'pilares-cosmicos') {
      // Dust pillars are layered density fields, not solid rocks. The radial
      // alpha in the texture dissolves each cloud into deep space and the
      // overlapping lobes create cavities and irregular silhouettes.
      const dustTexture = this.regionTexture(`${region.name} dust density`, region.seed + 41, ['#5b315c', '#ce8059', '#4d86ad'], 384);
      const dust = new StandardMaterial(`${region.name} dust volume`, scene);
      dust.diffuseTexture = dustTexture; dust.opacityTexture = dustTexture; dust.emissiveTexture = dustTexture;
      dust.useAlphaFromDiffuseTexture = true; dust.disableLighting = true; dust.diffuseColor = Color3.White(); dust.emissiveColor = Color3.White().scale(.22);
      dust.alpha = .34; dust.alphaMode = Constants.ALPHA_COMBINE; dust.backFaceCulling = false; dust.disableDepthWrite = true;
      const cloudShapes = [
        [-1450, -260, 380, 900, 1900], [-520, 80, 650, 780, 1520], [520, -180, 920, 1050, 2100], [1500, 210, 1180, 700, 1700],
      ] as const;
      for (const [index, [x, y, z, sx, sy]] of cloudShapes.entries()) {
        // Crossing alpha-density curtains create a volumetric read without a
        // closed ellipsoid silhouette or a visible rectangular plate.
        for (let layer = 0; layer < 2; layer++) {
          const curtain = MeshBuilder.CreatePlane(`${region.name} dust curtain ${index + 1}.${layer + 1}`, { size: 2 }, scene);
          curtain.parent = root; curtain.position.set(x + layer * 180, y, z + layer * 150);
          curtain.rotation.set(.22 * layer, -.18 * index, (index - layer) * .2);
          curtain.scaling.set(sx * (1 + layer * .18), sy * (.38 + layer * .08), 1);
          curtain.material = dust; meshes.push(curtain);
        }
      }
    } else if (region.id === 'forja-estelar') {
      const filamentTexture = this.regionTexture(`${region.name} gas filament density`, region.seed + 57, ['#351c52', '#d35c9b', '#65c8d0'], 384);
      const filamentMaterial = new StandardMaterial(`${region.name} gas cloud volume`, scene);
      filamentMaterial.diffuseTexture = filamentTexture; filamentMaterial.opacityTexture = filamentTexture; filamentMaterial.emissiveTexture = filamentTexture;
      filamentMaterial.useAlphaFromDiffuseTexture = true; filamentMaterial.disableLighting = true; filamentMaterial.diffuseColor = Color3.White(); filamentMaterial.emissiveColor = Color3.White().scale(.25);
      filamentMaterial.alpha = .32; filamentMaterial.alphaMode = Constants.ALPHA_COMBINE; filamentMaterial.backFaceCulling = false; filamentMaterial.disableDepthWrite = true;
      for (let index = 0; index < 3; index++) {
        const filament = MeshBuilder.CreatePlane(`${region.name} gas filament cloud ${index + 1}`, { size: 2 }, scene);
        filament.parent = root; filament.position.set((index - 1) * 820, index * 360 - 500, index * 280); filament.rotation.set(.28 + index * .24, -.52 + index * .2, .16); filament.scaling.set(1800 - index * 260, 620 + index * 120, 1); filament.material = filamentMaterial; meshes.push(filament);
        const knot = MeshBuilder.CreateSphere(`${region.name} gas knot ${index + 1}`, { diameter: 1, segments: 20 }, scene);
        knot.parent = root; knot.position.set((index - 1) * 700, index * 300 - 380, index * 420); knot.scaling.set(900, 360, 520); knot.material = filamentMaterial; meshes.push(knot);
      }
    } else if (region.id === 'veu-aurora') {
      const auroraTexture = this.regionTexture(`${region.name} curtain density`, region.seed + 71, ['#153f62', '#62d3c9', '#b86bd1'], 384);
      const auroraMaterial = new StandardMaterial(`${region.name} curtain material`, scene);
      auroraMaterial.diffuseTexture = auroraTexture; auroraMaterial.opacityTexture = auroraTexture; auroraMaterial.emissiveTexture = auroraTexture;
      auroraMaterial.useAlphaFromDiffuseTexture = true; auroraMaterial.disableLighting = true; auroraMaterial.diffuseColor = Color3.White(); auroraMaterial.emissiveColor = Color3.White().scale(.25);
      auroraMaterial.alpha = .3; auroraMaterial.alphaMode = Constants.ALPHA_COMBINE; auroraMaterial.backFaceCulling = false; auroraMaterial.disableDepthWrite = true;
      for (let index = 0; index < 4; index++) {
        const veil = MeshBuilder.CreatePlane(`${region.name} aurora curtain ${index + 1}`, { size: 2 }, scene);
        veil.parent = root; veil.position.set(index * 420 - 630, index * 240 - 420, index * 180); veil.rotation.set(.24 + index * .16, -.3 + index * .12, (index - 1.5) * .18); veil.scaling.set(1200 + index * 260, 460 + index * 90, 1); veil.material = auroraMaterial; meshes.push(veil);
      }
    } else if (region.id === 'mar-de-gelo') {
      for (let index = 0; index < 4; index++) {
        const shard = MeshBuilder.CreateCylinder(`${region.name} ice monolith ${index + 1}`, { diameterTop: 140 + index * 25, diameterBottom: 300 + index * 70, height: 780 + index * 160, tessellation: 6 }, scene);
        shard.parent = root; shard.position.set((index - 1.5) * 420, -180 + index * 90, 250 + index * 130); shard.rotation.z = (index - 1.5) * .1; shard.material = primary; meshes.push(shard);
      }
    } else if (region.id === 'coracao-rubro') {
      const core = MeshBuilder.CreateSphere(`${region.name} red stellar core`, { diameter: 420, segments: 20 }, scene);
      core.parent = root; core.position.set(0, 180, 280); core.material = accent; meshes.push(core);
      const ribbonTexture = this.regionTexture(`${region.name} emission ribbon density`, region.seed + 83, ['#461d35', '#e06b4e', '#d39a55'], 384);
      const ribbonMaterial = new StandardMaterial(`${region.name} emission ribbon material`, scene);
      ribbonMaterial.diffuseTexture = ribbonTexture; ribbonMaterial.opacityTexture = ribbonTexture; ribbonMaterial.emissiveTexture = ribbonTexture;
      ribbonMaterial.useAlphaFromDiffuseTexture = true; ribbonMaterial.disableLighting = true; ribbonMaterial.diffuseColor = Color3.White(); ribbonMaterial.emissiveColor = Color3.White().scale(.2); ribbonMaterial.alpha = .3; ribbonMaterial.alphaMode = Constants.ALPHA_COMBINE; ribbonMaterial.backFaceCulling = false; ribbonMaterial.disableDepthWrite = true;
      for (let index = 0; index < 3; index++) {
        const ribbon = MeshBuilder.CreatePlane(`${region.name} emission ribbon ${index + 1}`, { size: 2 }, scene);
        ribbon.parent = root; ribbon.position.set((index - 1) * 320, index * 120, 280 + index * 180); ribbon.rotation.set(.28 + index * .17, .2, -.3 + index * .13); ribbon.scaling.set(900 + index * 300, 260 + index * 80, 1); ribbon.material = ribbonMaterial; meshes.push(ribbon);
      }
    } else {
      const tower = MeshBuilder.CreateBox(`${region.name} abandoned relay tower`, { width: 180, height: 980, depth: 180 }, scene);
      tower.parent = root; tower.position.set(-900, 120, 300); tower.rotation.z = -.12; tower.material = primary; meshes.push(tower);
      const beacon = MeshBuilder.CreateTorus(`${region.name} deep beacon`, { diameter: 620, thickness: 22, tessellation: 64 }, scene);
      beacon.parent = root; beacon.position.set(-900, 520, 300); beacon.rotation.x = Math.PI / 2; beacon.material = accent; meshes.push(beacon);
    }
    for (const mesh of meshes) this.registerRegionMesh(mesh, region.id, mesh.material === accent);
    this.regionRotators.push({ root, speed: region.id === 'forja-estelar' ? -.012 : .006 });
  }
  private createCosmicPhenomenon(definition: CosmicPhenomenonDefinition, scene: Scene) {
    const position = Vector3.FromArray(definition.position); const region = this.regionDefinition(definition.regionId); const accent = new StandardMaterial(`${definition.id} material`, scene); accent.disableLighting = true; accent.diffuseColor = Color3.Black(); accent.emissiveColor = Color3.FromHexString(region.palette[1]).scale(.82); accent.alpha = .48; accent.alphaMode = Constants.ALPHA_COMBINE; accent.backFaceCulling = false; accent.disableDepthWrite = true;
    const densityTexture = this.regionTexture(`${definition.id} density`, region.seed + definition.id.length * 13, region.palette, 256);
    const diffuse = new StandardMaterial(`${definition.id} diffuse material`, scene);
    diffuse.diffuseTexture = densityTexture; diffuse.opacityTexture = densityTexture; diffuse.emissiveTexture = densityTexture; diffuse.useAlphaFromDiffuseTexture = true;
    diffuse.disableLighting = true; diffuse.diffuseColor = Color3.White(); diffuse.emissiveColor = Color3.White().scale(.2); diffuse.alpha = .3; diffuse.alphaMode = Constants.ALPHA_COMBINE; diffuse.backFaceCulling = false; diffuse.disableDepthWrite = true;
    if (definition.kind === 'comet') {
      const head = MeshBuilder.CreateSphere(`${definition.id} nucleus`, { diameter: 110 * definition.scale, segments: 16 }, scene); head.position.copyFrom(position); head.material = accent; this.registerRegionMesh(head, definition.regionId, true);
      for (let index = 0; index < 3; index++) {
        const tail = MeshBuilder.CreatePlane(`${definition.id} dust tail ${index + 1}`, { size: 2 }, scene);
        tail.position.copyFrom(position.add(new Vector3((index - 1) * 90 * definition.scale, 0, -(260 + index * 170) * definition.scale))); tail.rotation.set(.12 * index, (index - 1) * .18, .06 * index); tail.scaling.set((280 + index * 100) * definition.scale, (760 + index * 170) * definition.scale, 1); tail.material = diffuse; this.registerRegionMesh(tail, definition.regionId, true);
      }
    } else if (definition.kind === 'supernova-remnant') {
      for (let index = 0; index < 3; index++) {
        const shell = MeshBuilder.CreatePlane(`${definition.id} diffuse shell ${index + 1}`, { size: 2 }, scene); shell.position.copyFrom(position.add(new Vector3((index - 1) * 120 * definition.scale, index * 90 * definition.scale, 0))); shell.rotation.set(.35 + index * .18, .25 - index * .14, -.3 + index * .12); shell.scaling.set((780 + index * 180) * definition.scale, (460 + index * 120) * definition.scale, 1); shell.material = diffuse; this.registerRegionMesh(shell, definition.regionId, true);
      }
      const core = MeshBuilder.CreateSphere(`${definition.id} remnant core`, { diameter: 130 * definition.scale, segments: 16 }, scene); core.position.copyFrom(position); core.material = accent; this.registerRegionMesh(core, definition.regionId, true);
    } else if (definition.kind === 'distant-galaxy') {
      for (let index = 0; index < 3; index++) {
        const galaxy = MeshBuilder.CreatePlane(`${definition.id} spiral dust layer ${index + 1}`, { size: 2 }, scene);
        galaxy.position.copyFrom(position); galaxy.rotation.set(.3 + index * .08, -.4, .2 + index * .05); galaxy.scaling.set((700 - index * 150) * definition.scale, (260 - index * 40) * definition.scale, 1); galaxy.material = diffuse; this.registerRegionMesh(galaxy, definition.regionId, true);
      }
    } else {
      const star = MeshBuilder.CreateSphere(`${definition.id} star`, { diameter: 260 * definition.scale, segments: 20 }, scene); star.position.copyFrom(position); star.material = accent; this.registerRegionMesh(star, definition.regionId, true);
      for (let index = 0; index < 3; index++) {
        const body = MeshBuilder.CreateSphere(`${definition.id} planet ${index + 1}`, { diameter: (70 + index * 25) * definition.scale, segments: 16 }, scene); body.position.copyFrom(position.add(new Vector3(Math.cos(index * 2.1) * (420 + index * 90), Math.sin(index * 2.1) * 160, Math.sin(index * 2.1) * (420 + index * 90)))); body.material = accent; this.registerRegionMesh(body, definition.regionId, true);
      }
    }
  }
  private createExpandingRegions() {
    this.universeManager = new UniverseManager(SPACE_REGION_DEFINITIONS);
    // Limiar is the persistent initial region. Other regions are definitions
    // until the lifecycle enters their preload window during actual flight.
    this.universeManager.update(Vector3.Zero());
  }
  private createMonumentalStation(assets: AssetManager, scene: Scene) {
    const root = new TransformNode('Náris monumental relay station', scene);
    root.parent = this.planetarySpace;
    root.position.set(-1050, 620, 3100);

    const alloy = assets.material('relay station monumental alloy', '#536879', 0.035);
    const dark = assets.material('relay station graphite structure', '#182938', 0.015);
    const silver = assets.material('relay station satin titanium', '#a8bac2', 0.04);
    const copper = assets.material('relay station aged copper', '#9b6048', 0.06);
    const solar = assets.material('relay station segmented solar panels', '#16394b', 0.04);
    const cyan = assets.material('relay station cyan systems', '#3d9fb3', 0.48);
    const amber = assets.material('relay station habitation windows', '#ffb84d', 1.15);
    const white = assets.material('relay station navigation lights', '#e5eff8', 1.55);
    const meshes: Mesh[] = [];
    const rotating: { mesh: Mesh; speed: number }[] = [];
    const add = <T extends Mesh>(mesh: T, material: StandardMaterial, position?: [number, number, number]) => {
      mesh.parent = root;
      if (position) mesh.position.set(position[0], position[1], position[2]);
      mesh.material = material;
      mesh.isPickable = false;
      meshes.push(mesh);
      return mesh;
    };
    const box = (name: string, size: [number, number, number], position: [number, number, number], material: StandardMaterial) => add(MeshBuilder.CreateBox(name, { width: size[0], height: size[1], depth: size[2] }, scene), material, position);
    const cylinder = (name: string, height: number, diameter: number, position: [number, number, number], material: StandardMaterial, tessellation = 16) => add(MeshBuilder.CreateCylinder(name, { height, diameter, tessellation }, scene), material, position);
    const torus = (name: string, diameter: number, thickness: number, position: [number, number, number], material: StandardMaterial) => add(MeshBuilder.CreateTorus(name, { diameter, thickness, tessellation: 64 }, scene), material, position);

    // A longitudinal industrial spine gives the structure a readable silhouette.
    const stationCore = cylinder('relay station core', 420, 150, [0, 0, 0], alloy, 24);
    stationCore.rotation.z = Math.PI / 2;
    add(MeshBuilder.CreateIcoSphere('relay station command hub', { radius: 96, subdivisions: 2, flat: false }, scene), silver, [0, 0, 0]);
    const stationSpine = cylinder('relay station communication spine', 720, 34, [0, 0, 0], dark, 16);
    stationSpine.rotation.x = Math.PI / 2;
    box('relay station core armor upper', [380, 34, 132], [0, 74, 0], silver);
    box('relay station core armor lower', [380, 26, 118], [0, -70, 0], dark);
    box('relay station command deck', [180, 112, 180], [0, 0, 0], cyan);

    // Two segmented habitation rings are the station's most recognizable form.
    const ringA = torus('relay station docking ring', 620, 28, [-245, 0, 0], alloy);
    ringA.rotation.z = Math.PI / 2;
    const ringB = torus('relay station habitation ring aft', 500, 20, [245, 0, 0], silver);
    ringB.rotation.z = Math.PI / 2;
    const ringAInner = torus('relay station habitation ring inner', 548, 11, [-245, 0, 0], amber);
    ringAInner.rotation.z = Math.PI / 2;
    const ringBInner = torus('relay station habitation ring aft inner', 434, 9, [245, 0, 0], cyan);
    ringBInner.rotation.z = Math.PI / 2;
    rotating.push({ mesh: ringA, speed: rotationSpeed(240) }, { mesh: ringAInner, speed: rotationSpeed(240) }, { mesh: ringB, speed: rotationSpeed(310, -1) }, { mesh: ringBInner, speed: rotationSpeed(310, -1) });

    // Trusses and maintenance arms connect the rings to the central modules.
    for (const side of [-1, 1]) {
      box(`relay station longitudinal truss ${side}`, [350, 20, 24], [side * 245, 0, 0], dark);
      box(`relay station docking arm ${side}`, [170, 30, 42], [side * 112, 0, 0], alloy);
      box(`relay station habitation module ${side}`, [120, 76, 120], [side * 245, 0, 0], alloy);
      box(`relay station maintenance module ${side}`, [82, 50, 88], [side * 245, 145, 0], copper);
      box(`relay station radiator ${side}`, [18, 176, 250], [side * 245, -145, 0], silver);
      cylinder(`relay station communication tower ${side}`, 190, 18, [side * 245, 0, 0], dark, 12).rotation.z = Math.PI / 2;
    }

    // Solar arrays are visibly segmented instead of emissive flat plates.
    for (const z of [-1, 1]) {
      const panel = box(z < 0 ? 'relay station solar panel' : 'relay station solar panel 2', [110, 12, 300], [0, 0, z * 625], solar);
      for (const x of [-42, 0, 42]) box(`relay station solar cell ${z} ${x}`, [34, 5, 282], [x, 9, z * 625], cyan);
      box(`relay station solar rail ${z} -1`, [8, 34, 330], [-57, 0, z * 625], alloy);
      box(`relay station solar rail ${z} 1`, [8, 34, 330], [57, 0, z * 625], alloy);
      void panel;
    }

    // Towers, antennas, windows and signal lights provide scale cues without
    // adding dynamic lights or gameplay targets.
    const stationTower = cylinder('relay station comm tower', 250, 22, [0, 185, 0], dark, 16);
    cylinder('relay station antenna mast', 150, 8, [0, 335, 0], copper, 12);
    box('relay station antenna crossbar', [150, 8, 12], [0, 365, 0], silver);
    for (const x of [-120, -60, 60, 120]) {
      const window = MeshBuilder.CreateSphere(`relay station window light ${x}`, { diameter: 12, segments: 8 }, scene);
      add(window, amber, [x, 66, 78]);
      const windowBack = window.clone(`relay station window light aft ${x}`);
      if (windowBack) { windowBack.position.z = -78; meshes.push(windowBack); }
    }
    for (const x of [-285, 285]) {
      const beacon = MeshBuilder.CreateSphere(`relay station navigation light ${x}`, { diameter: 18, segments: 8 }, scene);
      add(beacon, white, [x, 0, 0]);
    }
    stationTower.rotation.z = 0;
    rotating.push({ mesh: stationTower, speed: rotationSpeed(90) });
    return { root, meshes, rotating };
  }
  setMenuPresentation(active: boolean, camera: FreeCamera) {
    this.menuCamera = camera;
    if (this.menuBackgroundMode === 'css' && typeof document !== 'undefined') {
      const assetPath = `${import.meta.env.BASE_URL}images/menu/stellar-menu-background.png`;
      const url = new URL(assetPath, document.baseURI).href;
      document.body.style.setProperty('--cinematic-menu-artwork', `url("${url}")`);
      document.body.classList.toggle('cinematic-menu-background', active);
    }
    this.scene.clearColor.a = active && this.menuBackgroundMode === 'css' ? 0 : 1;
    if (this.menuBackgroundMode === 'babylon' && !this.menuBackdrop) {
      this.menuBackdrop = MeshBuilder.CreatePlane('cinematic menu artwork', { size: 1, sideOrientation: Mesh.DOUBLESIDE }, this.scene);
      this.menuBackdrop.parent = camera;
      this.menuBackdrop.position.set(0, 0, 90);
      this.menuBackdrop.isPickable = false;
      const material = new BackgroundMaterial('cinematic menu artwork material', this.scene);
      const assetPath = `${import.meta.env.BASE_URL}images/menu/stellar-menu-background.png`;
      const url = typeof document === 'undefined' ? assetPath : new URL(assetPath, document.baseURI).href;
      material.diffuseTexture = new Texture(url, this.scene, false, true, Texture.TRILINEAR_SAMPLINGMODE);
      material.diffuseTexture.level = 1;
      material.primaryColor = Color3.White();
      material.backFaceCulling = false;
      this.menuBackdrop.material = material;
      this.menuBackdrop.setEnabled(false);
    }
    if (this.menuPresentation !== active) {
      this.menuPresentation = active;
      this.sky.setEnabled(!active && (this.debugLayer === 'all' || this.debugLayer === 'deep'));
      for (const mesh of this.menuArtworkMeshes) {
        if (mesh.isDisposed()) continue;
        mesh.setEnabled(active ? false : this.menuArtworkMeshStates.get(mesh) ?? true);
      }
      this.menuBackdrop?.setEnabled(active);
    }
    this.applyDebugLayers(active);
    if (active && this.menuBackgroundMode === 'babylon') this.fitMenuBackdrop();
  }
  private fitMenuBackdrop(backdrop = this.menuBackdrop) {
    if (!backdrop || !this.menuCamera) return;
    const distance = backdrop.position.z;
    const viewHeight = distance * 2 * Math.tan(this.menuCamera.fov * 0.5);
    const aspect = this.scene.getEngine().getRenderWidth() / Math.max(1, this.scene.getEngine().getRenderHeight());
    const viewWidth = viewHeight * aspect;
    const artworkAspect = 1672 / 941;
    if (aspect >= artworkAspect) backdrop.scaling.set(viewWidth, viewWidth / artworkAspect, 1);
    else backdrop.scaling.set(viewHeight * artworkAspect, viewHeight, 1);
  }
  private createCloudLayer(name: string, position: Vector3, diameter: number, seed: number, scene: Scene) {
    const clouds = MeshBuilder.CreateSphere(name, { diameter, segments: this.visuals.planetSegments(40) }, scene);
    clouds.parent = this.planetarySpace; clouds.position.copyFrom(position); clouds.isPickable = false;
    const { surfaceWidth: width, surfaceHeight: height } = this.visuals;
    const texture = new DynamicTexture(`${name} albedo`, { width, height }, scene, false);
    const ctx = texture.getContext() as CanvasRenderingContext2D;
    const pixels = ctx.createImageData(width, height);
    for (let y = 0; y < height; y++) {
      const latitude = y / (height - 1) * 2 - 1;
      for (let x = 0; x < width; x++) {
        const longitude = x / (width - 1) * Math.PI * 2 - Math.PI;
        const cosLatitude = Math.cos(latitude * Math.PI * .5);
        const sx = cosLatitude * Math.cos(longitude);
        const sy = Math.sin(latitude * Math.PI * .5);
        const sz = cosLatitude * Math.sin(longitude);
        const broad = sphericalField(sx, sy, sz, seed, 1.7);
        const detail = sphericalField(sx, sy, sz, seed + 17, 4.8);
        const coverage = smoothstep(.17, .42, broad * .68 + detail * .32);
        const index = (y * width + x) * 4;
        pixels.data[index] = 224; pixels.data[index + 1] = 242; pixels.data[index + 2] = 246;
        pixels.data[index + 3] = Math.round(coverage * 92);
      }
    }
    ctx.putImageData(pixels, 0, 0); texture.update(); texture.updateSamplingMode(Texture.TRILINEAR_SAMPLINGMODE);
    const material = new StandardMaterial(`${name} material`, scene);
    material.diffuseTexture = texture; material.useAlphaFromDiffuseTexture = true; material.diffuseColor = Color3.White();
    material.alpha = .72; material.alphaMode = Constants.ALPHA_COMBINE;
    configurePlanetCloudMaterial(material);
    clouds.material = material; return clouds;
  }
  private createPlanetRing(name: string, position: Vector3, diameter: number, thickness: number, color: string, alpha: number, rotation: Vector3, scene: Scene) {
    const ring = MeshBuilder.CreateTorus(name, { diameter, thickness, tessellation: 96 }, scene);
    ring.parent = this.planetarySpace; ring.position.copyFrom(position); ring.rotation.copyFrom(rotation); ring.scaling.y = .055;
    const material = new StandardMaterial(`${name} material`, scene);
    material.diffuseColor = Color3.FromHexString(color); material.emissiveColor = material.diffuseColor.scale(.045);
    material.specularColor = Color3.Black(); material.alpha = alpha; material.alphaMode = Constants.ALPHA_COMBINE; material.forceDepthWrite = false; material.disableDepthWrite = true;
    ring.material = material; ring.isPickable = false;
    return ring;
  }
  private createAtmosphere(name: string, position: Vector3, diameter: number, color: string, alpha: number, scene: Scene, surfaceRadius: number) {
    const atmosphere = MeshBuilder.CreateSphere(name, { diameter, segments: this.visuals.planetSegments(40) }, scene);
    atmosphere.parent = this.planetarySpace; atmosphere.position.copyFrom(position); atmosphere.isPickable = false;
    atmosphere.material = new PlanetAtmosphereMaterial(`${name} material`, scene, { surfaceRadius, outerRadius: diameter / 2, color, density: alpha, simple: this.simpleAtmosphere });
    atmosphere.setEnabled(this.atmospheresEnabled);
    return atmosphere;
  }
  private applyDebugLayers(menuActive = this.menuPresentation) {
    const deepEnabled = this.debugLayer === 'all' || this.debugLayer === 'deep';
    const planetaryEnabled = this.debugLayer === 'all' || this.debugLayer === 'planetary';
    this.sky.setEnabled(!menuActive && deepEnabled);
    this.planetarySpace.setEnabled(!menuActive && planetaryEnabled);
  }
  private deepSpacePanorama() {
    // Convert the local 2:1 artwork once to a cubemap. Sampling the six cube
    // faces removes the equirectangular U seam that was visible on the sphere
    // even when the source image's edge pixels were identical.
    const dome = MeshBuilder.CreateBox('deep space panorama', { size: 30000 }, this.scene);
    dome.parent = this.sky;
    dome.isPickable = false;
    dome.infiniteDistance = false;
    const assetPath = `${import.meta.env.BASE_URL}images/space/deep-space-panorama.png`;
    const url = typeof document === 'undefined' ? assetPath : new URL(assetPath, document.baseURI).href;
    const texture = new EquiRectangularCubeTexture(url, this.scene, 512, false, true, undefined, undefined, true);
    texture.coordinatesMode = Texture.SKYBOX_MODE;
    const material = new BackgroundMaterial('deep space panorama material', this.scene);
    material.reflectionTexture = texture;
    material.primaryColor = Color3.White();
    material.backFaceCulling = false;
    material.forceDepthWrite = false;
    dome.material = material;
  }
  private surfaceTexture(name: string, base: string, accents: string[], seed: number, profile: PlanetSurfaceProfile, scene: Scene) {
    const { surfaceWidth: width, surfaceHeight: height } = this.visuals;
    const texture = new DynamicTexture(name, { width, height }, scene, false);
    const ctx = texture.getContext() as CanvasRenderingContext2D;
    const baseRgb = hexRgb(base); const accentRgb = accents.map(hexRgb);
    const pixels = ctx.createImageData(width, height);
    const mix = (a: [number, number, number], b: [number, number, number], amount: number): [number, number, number] => [
      a[0] + (b[0] - a[0]) * amount, a[1] + (b[1] - a[1]) * amount, a[2] + (b[2] - a[2]) * amount,
    ];
    for (let y = 0; y < height; y++) {
      const latitude = y / (height - 1) * 2 - 1;
      const latitudeAngle = latitude * Math.PI * .5;
      const cosLatitude = Math.cos(latitudeAngle);
      for (let x = 0; x < width; x++) {
        const longitude = x / (width - 1) * Math.PI * 2 - Math.PI;
        const sx = cosLatitude * Math.cos(longitude);
        const sy = Math.sin(latitudeAngle);
        const sz = cosLatitude * Math.sin(longitude);
        const macro = sphericalField(sx, sy, sz, seed, 1.15);
        const regional = sphericalField(sx, sy, sz, seed + 19, 2.35);
        const detail = sphericalField(sx, sy, sz, seed + 47, 5.8);
        const micro = sphericalField(sx, sy, sz, seed + 83, 12.5);
        let color = baseRgb;
        if (profile === 'habitable') {
          const continental = macro * .62 + regional * .28 + detail * .10;
          const landAmount = smoothstep(-.08, .14, continental);
          const oceanDepth = smoothstep(-.55, .18, -continental);
          const ocean = mix(baseRgb, accentRgb[0], .12 + oceanDepth * .30);
          const landBase = mix(accentRgb[1], accentRgb[2], smoothstep(-.25, .5, regional) * .72);
          const mountain = smoothstep(.24, .75, detail) * .24;
          const landColor = mix(landBase, accentRgb[2], mountain);
          const coast = (1 - smoothstep(.02, .11, Math.abs(continental - .08))) * landAmount;
          color = mix(ocean, landColor, landAmount);
          color = mix(color, accentRgb[0], coast * .16);
          if (Math.abs(latitude) > .84) color = mix(color, accentRgb[0], .18);
        } else if (profile === 'desert') {
          const strata = Math.sin((macro + regional * .45) * 5.2 + seed * .03) * .5 + .5;
          const mineral = Math.max(0, Math.min(1, .45 + macro * .22 + regional * .2 + strata * .18));
          const warmRock = mix(accentRgb[0], accentRgb[2], smoothstep(.22, .72, regional));
          const sand = mix(accentRgb[1], warmRock, mineral);
          const canyon = smoothstep(.52, .9, Math.abs(detail + regional * .35));
          color = mix(baseRgb, sand, .42 + mineral * .22);
          color = mix(color, accentRgb[2], canyon * .18);
        } else if (profile === 'alien') {
          const mineral = smoothstep(-.05, .62, macro * .58 + regional * .3 + detail * .12);
          const alien = mix(accentRgb[0], accentRgb[1], smoothstep(-.4, .5, regional));
          color = mix(baseRgb, mix(alien, accentRgb[2], smoothstep(.3, .78, detail) * .6), mineral);
        } else {
          const relief = Math.abs(macro * .58 + regional * .30 + detail * .12);
          const mineral = smoothstep(.18, .72, relief);
          const rock = mix(accentRgb[0], accentRgb[1], smoothstep(-.45, .45, regional));
          color = mix(baseRgb, mix(rock, accentRgb[2], mineral * .48), .32 + mineral * .22);
        }
        const surfaceVariation = 1 + micro * .055 + detail * .025;
        // Lighting is handled by Babylon's directional and hemispheric lights.
        // Baking a camera-independent terminator here created false dark disks.
        const index = (y * width + x) * 4;
        pixels.data[index] = Math.min(255, Math.max(0, color[0] * surfaceVariation));
        pixels.data[index + 1] = Math.min(255, Math.max(0, color[1] * surfaceVariation));
        pixels.data[index + 2] = Math.min(255, Math.max(0, color[2] * surfaceVariation));
        pixels.data[index + 3] = 255;
      }
    }
    ctx.putImageData(pixels, 0, 0);
    texture.update();
    texture.updateSamplingMode(Texture.TRILINEAR_SAMPLINGMODE);
    return texture;
  }
  update(dt: number, position: Vector3) {
    if (this.menuPresentation) this.fitMenuBackdrop();
    this.starTime += dt;
    const pulse = 1 + Math.sin(this.starTime * 2.4) * 0.025;
    this.corona.scaling.setAll(pulse);
    const solarDistance = Vector3.Distance(position, this.solarPosition);
    const boundaryVisibility = Math.max(0, Math.min(1, (SOLAR_BOUNDARY_VISIBLE_DISTANCE - solarDistance) / (SOLAR_BOUNDARY_VISIBLE_DISTANCE - SOLAR_DANGER_RADIUS)));
    this.solarBoundaryMaterial.alpha = boundaryVisibility * (0.045 + (Math.sin(this.starTime * 1.8) * 0.5 + 0.5) * 0.025);
    this.sky.position.copyFrom(position);
    for (const root of this.ambientRoots) {
      root.rotation.y += dt * 0.045;
      root.rotation.x = Math.sin(this.starTime * 0.13) * 0.04;
    }
    for (const body of this.rotatingBodies) body.mesh.rotation.y += dt * body.speed;
    for (const rotator of this.regionRotators) rotator.root.rotation.y += dt * rotator.speed;
    this.updateRegionActivation(position);
    if (!this.stationLabState || this.stationLabState.animationsEnabled) {
      for (const body of this.stationRotatingMeshes) body.mesh.rotation.y += dt * body.speed;
    }
    for (const rock of this.asteroids) {
      if (rock.health <= 0) continue;
      rock.mesh.rotation.y += dt * 0.018;
      if (rock.isMeteorite) {
        rock.fragmentTime -= dt;
        rock.position.addInPlace(rock.velocity.scale(dt)); rock.velocity.scaleInPlace(Math.exp(-dt * 0.22));
        if (rock.fragmentTime <= 0) { rock.health = 0; rock.mesh.setEnabled(false); }
        continue;
      }
      if (Vector3.DistanceSquared(rock.mesh.position, position) > 3400 ** 2) {
        const dir = new Vector3(Math.random() - 0.5, (Math.random() - 0.5) * 0.6, Math.random() - 0.5).normalize();
        rock.mesh.position.copyFrom(position.add(dir.scale(1700 + Math.random() * 600)));
      }
    }
  }
  private resolveSpaceRegion(position: Vector3): SpaceRegionDefinition {
    return this.universeManager.resolve(position);
  }
  private updateRegionActivation(position: Vector3) {
    const update = this.universeManager.update(position);
    for (const transition of update.transitions) {
      if (transition.to === 'PREPARING') this.ensureRegionLoaded(transition.id);
      if (transition.to === 'UNLOADED') this.disposeRegion(transition.id);
    }
    for (const entry of this.regionVisuals) {
      const definition = this.regionDefinition(entry.regionId);
      const distance = Vector3.Distance(position, Vector3.FromArray(definition.center));
      const visible = this.universeManager.lifecycle.get(entry.regionId) !== 'UNLOADED';
      entry.mesh.setEnabled(visible);
      if (entry.fade && (entry.mesh.material instanceof StandardMaterial || entry.mesh.material instanceof PlanetAtmosphereMaterial)) {
        const fade = Math.max(.08, Math.min(1, 1 - Math.max(0, distance - definition.activationRadius) / Math.max(1, definition.unloadRadius - definition.activationRadius)));
        entry.mesh.material.alpha = entry.baseAlpha * fade;
      }
    }
  }
  getSpaceRegion(position: Vector3) {
    const region = this.resolveSpaceRegion(position);
    return { id: region.id, name: region.name, seed: region.seed, visited: this.universeManager.visitedRegions.includes(region.id), visitedRegions: this.universeManager.visitedRegions };
  }
  debugRegionSnapshot(position: Vector3) {
    const lifecycle = this.universeManager.snapshot(position);
    return {
      active: this.getSpaceRegion(position),
      lifecycle: lifecycle.regions,
      graph: SPACE_REGION_DEFINITIONS.map(region => ({ id: region.id, neighbors: [...region.neighbors] })),
      regions: SPACE_REGION_DEFINITIONS.map(region => ({ id: region.id, name: region.name, seed: region.seed, center: [...region.center], activationRadius: region.activationRadius, preloadRadius: region.preloadRadius, unloadRadius: region.unloadRadius, visualMeshes: this.regionVisuals.filter(entry => entry.regionId === region.id).length, loaded: this.regionResources.has(region.id) })),
      phenomena: COSMIC_PHENOMENA_CATALOG.map(item => ({ ...item, position: [...item.position] })),
    };
  }
  get runtimeResources() {
    return { activeRegion: this.universeManager.activeRegionId,
      loaded: [...this.regionResources.keys()],
      regionalMeshes: [...this.regionResources.values()].reduce((n, r) => n + r.meshes.length, 0) };
  }
  /** Returns navigation telemetry for the persistent Náris body. */
  getOrbitalNavigation(position: Vector3, forward?: Vector3, right?: Vector3, up?: Vector3): OrbitalNavigationSnapshot {
    const body = this.celestialBodies.find(candidate => candidate.id === 'naris');
    this.narisPlanet.computeWorldMatrix(true);
    const center = this.narisPlanet.getAbsolutePosition();
    const radius = body?.radius ?? NARIS_VISUAL_RADIUS;
    const centerDistance = Vector3.Distance(position, center);
    const surfaceDistance = celestialSurfaceDistance(position, center, radius);
    const region = this.resolveSpaceRegion(position);
    // Recommend unexplored connected space first. The previous first-neighbor
    // rule sent the player from Pilares back to Limiar forever after discovery.
    const neighbor = this.universeManager.graph.recommendedNeighbor(region.id, this.universeManager.visitedRegions) ?? this.regionDefinition('limiar');
    const neighborCenter = Vector3.FromArray(neighbor.center);
    const toNeighbor = neighborCenter.subtract(position).normalize();
    const direction = forward && right && up
      ? (Math.abs(Vector3.Dot(toNeighbor, forward)) >= Math.abs(Vector3.Dot(toNeighbor, right)) && Math.abs(Vector3.Dot(toNeighbor, forward)) >= Math.abs(Vector3.Dot(toNeighbor, up))
        ? (Vector3.Dot(toNeighbor, forward) >= 0 ? 'ahead' : 'behind')
        : Math.abs(Vector3.Dot(toNeighbor, right)) >= Math.abs(Vector3.Dot(toNeighbor, up))
          ? (Vector3.Dot(toNeighbor, right) >= 0 ? 'starboard' : 'port')
          : (Vector3.Dot(toNeighbor, up) >= 0 ? 'above' : 'below'))
      : 'ahead';
    return {
      destination: body?.name ?? 'Náris',
      spaceRegionId: region.id,
      spaceRegionName: region.name,
      region: classifyOrbitalRegion(surfaceDistance),
      surfaceDistance,
      altitude: surfaceDistance,
      centerDistance,
      visualRadius: radius,
      safeApproachDistance: NARIS_SAFE_APPROACH_CLEARANCE,
      approachBandDistance: NARIS_ORBITAL_APPROACH_DISTANCE,
      orbitalBandDistance: NARIS_ORBITAL_REGION_DISTANCE,
      regionNeighborId: neighbor.id,
      regionNeighborName: neighbor.name,
      regionNeighborDistance: Vector3.Distance(position, neighborCenter),
      regionNeighborDirection: direction,
    };
  }
  /** Keeps the arcade flight path outside the visual surface without changing speed or physics. */
  enforceSafeApproach(position: Vector3) {
    const center = this.narisPlanet.getAbsolutePosition();
    const minimumCenterDistance = NARIS_VISUAL_RADIUS + NARIS_SAFE_APPROACH_CLEARANCE;
    const offset = position.subtract(center);
    const distance = offset.length();
    if (distance >= minimumCenterDistance || distance < 0.0001) return false;
    position.copyFrom(center.add(offset.scale(minimumCenterDistance / distance)));
    return true;
  }
  collide(position: Vector3): Vector3 | null {
    for (const rock of this.asteroids) if (rock.health > 0 && Vector3.DistanceSquared(position, rock.mesh.position) < (rock.radius + 2) ** 2) return position.subtract(rock.mesh.position).normalize();
    return null;
  }
  get targets(): Target[] { return this.asteroids; }
  setDebugCategoryEnabled(_category: 'asteroids', enabled: boolean) {
    for (const asteroid of this.asteroids) asteroid.mesh.setEnabled(enabled && asteroid.health > 0);
  }
  debugStationLab(active: boolean, origin: Vector3, direction: Vector3, distance = 2200, wireframe = false) {
    if (!active) {
      if (!this.stationLabState) return this.stationLabSnapshot();
      this.stationRoot.position.copyFrom(this.stationLabState.position);
      this.stationRoot.rotation.copyFrom(this.stationLabState.rotation);
      this.stationRoot.scaling.copyFrom(this.stationLabState.scaling);
      this.stationRoot.setEnabled(this.stationLabState.enabled);
      for (const entry of this.stationLabState.hiddenMeshes) entry.mesh.setEnabled(entry.enabled);
      for (const [material, value] of this.stationLabState.materials) material.wireframe = value;
      this.stationLabState = undefined;
      return this.stationLabSnapshot();
    }
    if (!this.stationLabState) {
      const hiddenMeshes = this.scene.meshes
        .filter((mesh): mesh is Mesh => mesh instanceof Mesh && !this.stationMeshes.includes(mesh))
        .map(mesh => ({ mesh, enabled: mesh.isEnabled() }));
      const materials = new Map<StandardMaterial, boolean>();
      for (const mesh of this.stationMeshes) if (mesh.material instanceof StandardMaterial) materials.set(mesh.material, mesh.material.wireframe);
      this.stationLabState = {
        position: this.stationRoot.position.clone(),
        rotation: this.stationRoot.rotation.clone(),
        scaling: this.stationRoot.scaling.clone(),
        enabled: this.stationRoot.isEnabled(),
        hiddenMeshes,
        materials,
        distance: 0,
        animationsEnabled: true,
      };
    }
    const lab = this.stationLabState;
    if (!lab) return this.stationLabSnapshot();
    lab.distance = Math.max(900, Math.min(10000, distance));
    const center = origin.add(direction.normalizeToNew().scale(lab.distance));
    this.stationRoot.position.copyFrom(center);
    this.stationRoot.setEnabled(true);
    for (const mesh of this.stationMeshes) mesh.setEnabled(true);
    for (const entry of lab.hiddenMeshes) entry.mesh.setEnabled(false);
    for (const material of lab.materials.keys()) material.wireframe = wireframe;
    return this.stationLabSnapshot();
  }
  debugStationLabDistance(distance: number) {
    if (!this.stationLabState) return this.stationLabSnapshot();
    this.stationLabState.distance = Math.max(900, Math.min(10000, distance));
    const center = this.stationLabState.position.clone();
    const direction = this.stationRoot.position.subtract(center).normalizeToNew();
    this.stationRoot.position.copyFrom(center.add(direction.scale(this.stationLabState.distance)));
    return this.stationLabSnapshot();
  }
  debugStationLabRotate(yaw: number, pitch: number) {
    if (!this.stationLabState) return this.stationLabSnapshot();
    this.stationRoot.rotation.y += yaw;
    this.stationRoot.rotation.x += pitch;
    return this.stationLabSnapshot();
  }
  debugStationLabAnimation(enabled: boolean) {
    if (this.stationLabState) this.stationLabState.animationsEnabled = Boolean(enabled);
    return this.stationLabSnapshot();
  }
  debugStationLabWireframe(enabled: boolean) {
    if (this.stationLabState) for (const mesh of this.stationMeshes) if (mesh.material instanceof StandardMaterial) mesh.material.wireframe = Boolean(enabled);
    return this.stationLabSnapshot();
  }
  debugStationLabSnapshot() { return this.stationLabSnapshot(); }
  private stationLabSnapshot() {
    const bounds = this.stationRoot.getHierarchyBoundingVectors(true);
    const size = bounds.max.subtract(bounds.min);
    const materials = [...new Set(this.stationMeshes.map(mesh => mesh.material?.name).filter(Boolean))];
    const vertices = this.stationMeshes.reduce((total, mesh) => total + (mesh.getVerticesData(VertexBuffer.PositionKind)?.length ?? 0) / 3, 0);
    return {
      active: Boolean(this.stationLabState),
      name: this.stationRoot.name,
      position: this.stationRoot.getAbsolutePosition().asArray(),
      visualDimensions: size.asArray(),
      observationDistance: this.stationLabState?.distance ?? null,
      moduleCount: this.stationMeshes.length,
      materials,
      vertices,
      animationEnabled: this.stationLabState?.animationsEnabled ?? true,
      wireframe: this.stationMeshes.some(mesh => mesh.material instanceof StandardMaterial && mesh.material.wireframe),
      rotatingModules: this.stationRotatingMeshes.map(entry => entry.mesh.name),
    };
  }
  debugAsteroidLab(active: boolean, origin: Vector3, wireframe = false) {
    if (!active) {
      if (!this.asteroidLabState) return this.debugAsteroidSnapshot();
      for (const entry of this.asteroidLabState.entries) {
        entry.asteroid.position.copyFrom(entry.position);
        entry.asteroid.mesh.rotation.copyFrom(entry.rotation);
        entry.asteroid.mesh.scaling.copyFrom(entry.scaling);
        entry.asteroid.mesh.setEnabled(entry.enabled);
      }
      for (const [material, value] of this.asteroidLabState.materialWireframes) material.wireframe = value;
      this.asteroidLabState = undefined;
      return this.debugAsteroidSnapshot();
    }
    if (!this.asteroidLabState) {
      const entries = this.asteroids.filter(asteroid => !asteroid.isMeteorite).slice(0, 6).map(asteroid => ({
        asteroid, position: asteroid.position.clone(), rotation: asteroid.mesh.rotation.clone(), scaling: asteroid.mesh.scaling.clone(), enabled: asteroid.mesh.isEnabled(),
      }));
      const materialWireframes = new Map<StandardMaterial, boolean>();
      for (const entry of entries) if (entry.asteroid.mesh.material instanceof StandardMaterial) materialWireframes.set(entry.asteroid.mesh.material, entry.asteroid.mesh.material.wireframe);
      this.asteroidLabState = { entries, materialWireframes };
    }
    const columns = [-2.75, -1.65, -.55, .55, 1.65, 2.75];
    for (const [index, entry] of this.asteroidLabState.entries.entries()) {
      entry.asteroid.position.set(origin.x + columns[index] * 60, origin.y + (index % 2 ? -50 : 50), origin.z + 380);
      entry.asteroid.mesh.rotation.set(0, index * .6, index * .23);
      entry.asteroid.mesh.scaling.copyFrom(entry.scaling).scaleInPlace(1.15 * 18 / entry.asteroid.radius);
      entry.asteroid.mesh.setEnabled(true);
    }
    for (const material of this.asteroidLabState.materialWireframes.keys()) material.wireframe = wireframe;
    return this.debugAsteroidSnapshot();
  }
  debugAsteroidLabRotate(yaw: number, pitch: number) {
    if (!this.asteroidLabState) return this.debugAsteroidSnapshot();
    for (const entry of this.asteroidLabState.entries) {
      entry.asteroid.mesh.rotation.y += yaw;
      entry.asteroid.mesh.rotation.x += pitch;
    }
    return this.debugAsteroidSnapshot();
  }
  debugAsteroidLabScale(scale: number) {
    if (!this.asteroidLabState) return this.debugAsteroidSnapshot();
    const safeScale = Math.max(.25, Math.min(6, scale));
    for (const entry of this.asteroidLabState.entries) entry.asteroid.mesh.scaling.copyFrom(entry.scaling).scaleInPlace(1.15 * safeScale * 18 / entry.asteroid.radius);
    return this.debugAsteroidSnapshot();
  }
  debugAsteroidSnapshot() {
    const asteroids = (this.asteroidLabState?.entries ?? this.asteroids.filter(asteroid => !asteroid.isMeteorite).slice(0, 6).map(asteroid => ({ asteroid } as { asteroid: AsteroidTarget }))).map(entry => {
      const asteroid = entry.asteroid;
      return { name: asteroid.mesh.name, family: asteroid.id - 20000, enabled: asteroid.mesh.isEnabled(), vertices: (asteroid.mesh.getVerticesData(VertexBuffer.PositionKind)?.length ?? 0) / 3, material: asteroid.mesh.material?.name ?? 'none', position: asteroid.position.asArray(), scaling: asteroid.mesh.scaling.asArray() };
    });
    return { active: Boolean(this.asteroidLabState), families: asteroids };
  }
  debugPlanetLab(active: boolean, origin: Vector3, direction: Vector3, mode: PlanetLabMode = 'intermediate', atmosphere = this.atmospheresEnabled, wireframe = false) {
    const tracked = [this.narisPlanet, this.narisAtmosphere, this.narisClouds, ...this.narisRings];
    if (!active) {
      if (!this.planetLabState) return this.debugPlanetLabSnapshot();
      for (const entry of this.planetLabState.entries) {
        entry.mesh.position.copyFrom(entry.position); entry.mesh.rotation.copyFrom(entry.rotation); entry.mesh.scaling.copyFrom(entry.scaling); entry.mesh.setEnabled(entry.enabled);
      }
      for (const entry of this.planetLabState.hiddenMeshes) entry.mesh.setEnabled(entry.enabled);
      for (const [material, value] of this.planetLabState.materials) material.wireframe = value;
      this.planetLabState = undefined;
      return this.debugPlanetLabSnapshot();
    }
    if (!this.planetLabState) {
      const entries = tracked.map(mesh => ({ mesh, position: mesh.position.clone(), rotation: mesh.rotation.clone(), scaling: mesh.scaling.clone(), enabled: mesh.isEnabled() }));
      const hiddenMeshes = this.planetarySpace.getChildMeshes().filter((mesh): mesh is Mesh => mesh instanceof Mesh && !tracked.includes(mesh)).map(mesh => ({ mesh, enabled: mesh.isEnabled() }));
      const materials = new Map<StandardMaterial | PlanetAtmosphereMaterial, boolean>();
      for (const mesh of tracked) if (mesh.material instanceof StandardMaterial || mesh.material instanceof PlanetAtmosphereMaterial) materials.set(mesh.material, mesh.material.wireframe);
      this.planetLabState = { entries, hiddenMeshes, materials, origin: origin.clone(), direction: direction.normalizeToNew(), distance: 0 };
    }
    const lab = this.planetLabState!;
    const distances: Record<PlanetLabMode, number> = { distant: 9000, intermediate: 5200, horizon: 2700 };
    lab.origin.copyFrom(origin); lab.direction.copyFrom(direction.normalizeToNew()); lab.distance = distances[mode] ?? distances.intermediate;
    const center = lab.origin.add(lab.direction.scale(lab.distance));
    for (const mesh of tracked) { mesh.position.copyFrom(center); mesh.setEnabled(true); }
    this.narisAtmosphere.setEnabled(atmosphere && this.atmospheresEnabled);
    this.narisClouds.setEnabled(atmosphere);
    for (const entry of lab.hiddenMeshes) entry.mesh.setEnabled(false);
    for (const material of lab.materials.keys()) material.wireframe = wireframe;
    return this.debugPlanetLabSnapshot();
  }
  debugPlanetLabDistance(distance: number) {
    if (!this.planetLabState) return this.debugPlanetLabSnapshot();
    this.planetLabState.distance = Math.max(900, Math.min(16000, distance));
    const center = this.planetLabState.origin.add(this.planetLabState.direction.scale(this.planetLabState.distance));
    for (const mesh of [this.narisPlanet, this.narisAtmosphere, ...this.narisRings]) mesh.position.copyFrom(center);
    return this.debugPlanetLabSnapshot();
  }
  debugPlanetLabRotate(yaw: number, pitch: number) {
    this.narisPlanet.rotation.y += yaw; this.narisPlanet.rotation.x += pitch;
    return this.debugPlanetLabSnapshot();
  }
  debugPlanetLabAtmosphere(enabled: boolean) {
    this.narisAtmosphere.setEnabled(Boolean(enabled) && this.atmospheresEnabled);
    return this.debugPlanetLabSnapshot();
  }
  debugPlanetLabClouds(enabled: boolean) {
    this.narisClouds.setEnabled(Boolean(enabled));
    return this.debugPlanetLabSnapshot();
  }
  debugPlanetLabSnapshot() {
    const position = this.narisPlanet.getAbsolutePosition();
    const radius = NARIS_VISUAL_RADIUS;
    const distance = this.planetLabState?.distance ?? null;
    const apparentDiameterDegrees = distance === null ? null : 2 * Math.atan2(radius, distance) * 180 / Math.PI;
    return {
      active: Boolean(this.planetLabState),
      name: 'Náris',
      position: position.asArray(),
      visualRadius: radius,
      visualDiameter: radius * 2,
      surfaceDistance: distance === null ? null : Math.max(0, distance - radius),
      observationDistance: distance,
      apparentDiameterDegrees,
      atmosphereEnabled: this.narisAtmosphere.isEnabled(),
      cloudsEnabled: this.narisClouds.isEnabled(),
      vertices: (this.narisPlanet.getVerticesData(VertexBuffer.PositionKind)?.length ?? 0) / 3,
      rotation: this.narisPlanet.rotation.asArray(),
      rings: this.narisRings.map(ring => ({ name: ring.name, diameter: ring.getBoundingInfo().boundingSphere.radius * 2, wireframe: (ring.material as StandardMaterial | null)?.wireframe ?? false })),
    };
  }
  debugCelestialLab(active: boolean, origin: Vector3, direction: Vector3, name = 'Náris', mode: PlanetLabMode = 'intermediate', atmosphere = this.atmospheresEnabled, clouds = true, rings = true, wireframe = false) {
    if (!active) {
      if (!this.celestialLabState) return this.celestialLabSnapshot();
      for (const entry of this.celestialLabState.entries) {
        entry.visual.mesh.position.copyFrom(entry.position); entry.visual.mesh.rotation.copyFrom(entry.rotation); entry.visual.mesh.scaling.copyFrom(entry.scaling); entry.visual.mesh.setEnabled(entry.enabled);
      }
      for (const entry of this.celestialLabState.hiddenMeshes) entry.mesh.setEnabled(entry.enabled);
      for (const [material, value] of this.celestialLabState.materials) material.wireframe = value;
      this.celestialLabState = undefined;
      return this.celestialLabSnapshot();
    }
    const selected = this.planetVisuals.get(name) ?? this.planetVisuals.get('Náris');
    if (!selected) return this.celestialLabSnapshot();
    if (!this.celestialLabState) {
      const entries = [...this.planetVisuals.values()].map(visual => ({ visual, position: visual.mesh.position.clone(), rotation: visual.mesh.rotation.clone(), scaling: visual.mesh.scaling.clone(), enabled: visual.mesh.isEnabled() }));
      const hiddenMeshes = this.planetarySpace.getChildMeshes().filter((mesh): mesh is Mesh => mesh instanceof Mesh && !entries.some(entry => [entry.visual.mesh, entry.visual.atmosphere, entry.visual.clouds, ...entry.visual.rings].includes(mesh))).map(mesh => ({ mesh, enabled: mesh.isEnabled() }));
      const materials = new Map<StandardMaterial | PlanetAtmosphereMaterial, boolean>();
      for (const visual of this.planetVisuals.values()) for (const mesh of [visual.mesh, visual.atmosphere, visual.clouds, ...visual.rings]) if (mesh?.material instanceof StandardMaterial || mesh?.material instanceof PlanetAtmosphereMaterial) materials.set(mesh.material, mesh.material.wireframe);
      this.celestialLabState = { entries, hiddenMeshes, materials, selected: name, origin: origin.clone(), direction: direction.normalizeToNew(), distance: 0 };
    }
    const lab = this.celestialLabState;
    lab.selected = this.planetVisuals.has(name) ? name : 'Náris'; lab.origin.copyFrom(origin); lab.direction.copyFrom(direction.normalizeToNew());
    lab.distance = ({ distant: 9000, intermediate: 5200, horizon: 2700 } as Record<PlanetLabMode, number>)[mode] ?? 5200;
    const center = lab.origin.add(lab.direction.scale(lab.distance));
    for (const entry of lab.entries) {
      const visual = entry.visual;
      visual.mesh.setEnabled(false); visual.atmosphere?.setEnabled(false); visual.clouds?.setEnabled(false); for (const ring of visual.rings) ring.setEnabled(false);
    }
    selected.mesh.position.copyFrom(center); selected.mesh.setEnabled(true);
    selected.atmosphere?.position.copyFrom(center); selected.atmosphere?.setEnabled(Boolean(atmosphere) && this.atmospheresEnabled);
    selected.clouds?.position.copyFrom(center); selected.clouds?.setEnabled(Boolean(clouds));
    for (const ring of selected.rings) { ring.position.copyFrom(center); ring.setEnabled(Boolean(rings)); }
    for (const entry of lab.hiddenMeshes) entry.mesh.setEnabled(false);
    for (const material of lab.materials.keys()) material.wireframe = wireframe;
    return this.celestialLabSnapshot();
  }
  debugCelestialLabDistance(distance: number) {
    if (!this.celestialLabState) return this.celestialLabSnapshot();
    this.celestialLabState.distance = Math.max(900, Math.min(16000, distance));
    const center = this.celestialLabState.origin.add(this.celestialLabState.direction.scale(this.celestialLabState.distance));
    const selected = this.planetVisuals.get(this.celestialLabState.selected);
    if (selected) {
      selected.mesh.position.copyFrom(center); selected.atmosphere?.position.copyFrom(center); selected.clouds?.position.copyFrom(center); for (const ring of selected.rings) ring.position.copyFrom(center);
    }
    return this.celestialLabSnapshot();
  }
  debugCelestialLabAtmosphere(enabled: boolean) {
    const selected = this.celestialLabState && this.planetVisuals.get(this.celestialLabState.selected);
    selected?.atmosphere?.setEnabled(Boolean(enabled) && this.atmospheresEnabled);
    return this.celestialLabSnapshot();
  }
  debugCelestialLabClouds(enabled: boolean) {
    const selected = this.celestialLabState && this.planetVisuals.get(this.celestialLabState.selected);
    selected?.clouds?.setEnabled(Boolean(enabled));
    return this.celestialLabSnapshot();
  }
  debugCelestialLabRings(enabled: boolean) {
    const selected = this.celestialLabState && this.planetVisuals.get(this.celestialLabState.selected);
    for (const ring of selected?.rings ?? []) ring.setEnabled(Boolean(enabled));
    return this.celestialLabSnapshot();
  }
  debugCelestialLabSnapshot() { return this.celestialLabSnapshot(); }
  /** Orbital Lab reuses the actual Náris visual used by gameplay. */
  debugOrbitalLab(active: boolean, origin: Vector3, direction: Vector3, distance = 5200, atmosphere = true, wireframe = false) {
    if (!active) {
      const restored = this.debugCelestialLab(false, origin, direction, 'Náris');
      return { ...restored, navigation: this.getOrbitalNavigation(origin) };
    }
    const mode: PlanetLabMode = distance <= 3500 ? 'horizon' : distance <= 6500 ? 'intermediate' : 'distant';
    const lab = this.debugCelestialLab(true, origin, direction, 'Náris', mode, atmosphere, true, true, wireframe);
    if (Math.abs((lab.observationDistance ?? distance) - distance) > 0.01) this.debugCelestialLabDistance(distance);
    return { ...this.debugCelestialLabSnapshot(), navigation: this.getOrbitalNavigation(origin) };
  }
  debugOrbitalLabDistance(distance: number) {
    const lab = this.debugCelestialLabDistance(distance);
    const origin = this.celestialLabState?.origin ?? Vector3.Zero();
    return { ...lab, navigation: this.getOrbitalNavigation(origin) };
  }
  debugOrbitalLabAtmosphere(enabled: boolean) {
    const lab = this.debugCelestialLabAtmosphere(enabled);
    const origin = this.celestialLabState?.origin ?? Vector3.Zero();
    return { ...lab, navigation: this.getOrbitalNavigation(origin) };
  }
  debugOrbitalLabSnapshot(origin?: Vector3) {
    const location = origin ?? this.celestialLabState?.origin ?? Vector3.Zero();
    return { ...this.celestialLabSnapshot(), navigation: this.getOrbitalNavigation(location) };
  }
  private celestialLabSnapshot() {
    const selected = this.celestialLabState ? this.planetVisuals.get(this.celestialLabState.selected) : this.planetVisuals.get('Náris');
    const position = selected?.mesh.getAbsolutePosition() ?? Vector3.Zero();
    const distance = this.celestialLabState?.distance ?? null;
    const radius = selected ? selected.mesh.getBoundingInfo().boundingSphere.radius : 0;
    return {
      active: Boolean(this.celestialLabState), name: this.celestialLabState?.selected ?? 'Náris', position: position.asArray(), visualRadius: radius,
      observationDistance: distance, apparentDiameterDegrees: distance === null ? null : 2 * Math.atan2(radius, distance) * 180 / Math.PI,
      atmosphereEnabled: Boolean(selected?.atmosphere?.isEnabled()), cloudsEnabled: Boolean(selected?.clouds?.isEnabled()),
      ringsEnabled: Boolean(selected?.rings.some(ring => ring.isEnabled())), bodies: [...this.planetVisuals.entries()].map(([name, visual]) => ({ name, vertices: (visual.mesh.getVerticesData(VertexBuffer.PositionKind)?.length ?? 0) / 3, material: visual.mesh.material?.name ?? 'none' }))
    };
  }
  debugCelestialSnapshot() {
    return [...this.planetVisuals.entries()].map(([name, visual]) => {
      const mesh = visual.mesh;
      const material = mesh?.material;
      const standard = material instanceof StandardMaterial ? material : undefined;
      return {
        name, enabled: mesh?.isEnabled() ?? false, position: mesh?.getAbsolutePosition().asArray() ?? null,
        vertices: (mesh?.getVerticesData(VertexBuffer.PositionKind)?.length ?? 0) / 3,
        material: material?.name ?? 'none', materialClass: material?.getClassName?.() ?? 'none',
        diffuse: standard?.diffuseColor.toHexString() ?? null, emissive: standard?.emissiveColor.toHexString() ?? null,
        specular: standard?.specularColor.toHexString() ?? null, alpha: standard?.alpha ?? null,
        roughness: standard?.roughness ?? null,
      };
    });
  }
  solarDistanceFromSurface(position: Vector3) {
    return solarSurfaceDistanceFromCenterDistance(Vector3.Distance(position, this.solarPosition));
  }
  solarZone(position: Vector3) {
    return classifySolarHazard(Vector3.Distance(position, this.solarPosition));
  }
  solarDamagePerSecond(position: Vector3) {
    const zone = this.solarZone(position);
    if (zone === 'SAFE' || zone === 'WARNING') return 0;
    const heat = solarThermalHeatAtDistance(Vector3.Distance(position, this.solarPosition));
    return zone === 'CRITICAL' ? 42 + heat * 18 : 8 + heat * 24;
  }
  solarHeat(position: Vector3) { return solarHeatAtDistance(Vector3.Distance(position, this.solarPosition)); }
  private spawnMeteorites(asteroid: AsteroidTarget) {
    const available = this.meteoritePool.filter(meteorite => meteorite.health <= 0);
    const count = Math.min(3, available.length);
    for (let i = 0; i < count; i++) {
      const meteorite = available[i];
      const direction = new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      meteorite.activate(asteroid.position.add(direction.scale(Math.max(3, asteroid.radius * 0.35))), Math.max(2.4, Math.min(7.5, asteroid.radius * (0.18 + Math.random() * 0.08))), direction.scale(22 + Math.random() * 30), 9 + Math.random() * 5);
    }
  }
}
