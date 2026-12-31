import { createLiteSparkTexture } from './LiteSparkTexture';
import { Color3, Engine, FresnelParameters, GlowLayer, Material, Mesh, MeshBuilder, Vector3, VertexBuffer, VertexData } from '@babylonjs/core';
import { AssetManager } from '../core/AssetManager';
import { CONFIG } from '../config';
import { RuptureMaterial, RUPTURE_RESIDUAL_SECONDS, ruptureFrontRadius, rupturePhase, type RuptureVisualState } from './RuptureMaterial';
import type { CosmicDetonationKind } from '../weapons/ProjectileManager';
type Spark = { mesh: Mesh; velocity: Vector3; life: number; duration: number; size: number };
type Shockwave = { mesh: Mesh; life: number; duration: number; size: number };
type Fragment = { mesh: Mesh; velocity: Vector3; spin: Vector3; life: number; duration: number; size: number };
type CosmicBlast = { plasmaShell: Mesh; core: Mesh; kind: CosmicDetonationKind; life: number; duration: number; radius: number; waveCount: number; ruptureState: RuptureVisualState };

function organicFragmentShape(mesh: Mesh) {
  const positions = mesh.getVerticesData(VertexBuffer.PositionKind);
  const indices = mesh.getIndices();
  if (!positions || !indices) return;
  const deformed = positions.slice();
  for (let i = 0; i < deformed.length; i += 3) {
    const x = positions[i], y = positions[i + 1], z = positions[i + 2];
    const length = Math.max(.001, Math.hypot(x, y, z));
    const nx = x / length, ny = y / length, nz = z / length;
    const shard = .82 + .18 * Math.sin((nx - ny + nz) * 5.4);
    deformed[i] = x * shard * 1.15;
    deformed[i + 1] = y * shard * .82;
    deformed[i + 2] = z * shard * .96;
  }
  const normals = new Array<number>(deformed.length).fill(0);
  VertexData.ComputeNormals(deformed, indices, normals);
  mesh.updateVerticesData(VertexBuffer.PositionKind, deformed, false, false);
  mesh.updateVerticesData(VertexBuffer.NormalKind, normals, false, false);
}

export type DebugEffectCategory = 'sparks' | 'shield' | 'shockwaves' | 'fragments';
export class Effects {
  private pool: Spark[] = [];
  private shieldPool: Spark[] = [];
  private shockwaves: Shockwave[] = [];
  private fragments: Fragment[] = [];
  private cosmicBlasts: CosmicBlast[] = [];
  private ruptureMaterial: RuptureMaterial;
  private plasmaShellMaterial: Material;
  private plasmaCoreMaterial: Material;
  private glowLayers: GlowLayer[];
  shake = 0;
  private debugCategoryEnabled: Record<DebugEffectCategory, boolean> = { sparks: true, shield: true, shockwaves: true, fragments: true };
  private diagnosticParticleScale = 1;
  private cosmicPeak = 0;
  private cosmicDropped = 0;
  get diagnostics() {
    const count = (items: readonly { life: number }[]) => items.reduce((n, item) => n + Number(item.life > 0), 0);
    return { sparks: count(this.pool), shield: count(this.shieldPool), fragments: count(this.fragments),
      shockwaves: count(this.shockwaves), plasma: this.cosmicBlasts.filter(e => e.life > 0 && e.kind === 'plasma').length,
      rupture: this.cosmicBlasts.filter(e => e.life > 0 && e.kind === 'burst').length,
      cosmicCapacity: this.cosmicBlasts.length, cosmicPeak: this.cosmicPeak, cosmicDropped: this.cosmicDropped };
  }
  private readonly step = Vector3.Zero();
  constructor(assets: AssetManager) {
    const sparkSource = (name: string) => assets.visuals.sparkBillboards
      ? MeshBuilder.CreatePlane(name, { size: 2 }, assets.scene)
      : MeshBuilder.CreateIcoSphere(name, { radius: 1, subdivisions: 1 }, assets.scene);
    const explosionSource = sparkSource('spark source');
    explosionSource.material = assets.material('explosion embers', '#ffbd76', 2.5); explosionSource.setEnabled(false);
    const shieldSource = sparkSource('shield spark source');
    shieldSource.material = assets.material('shield sparks', '#f5fcff', 3.2); shieldSource.setEnabled(false);
    if (assets.visuals.sparkBillboards) {
      const texture = createLiteSparkTexture(assets.scene);
      for (const source of [explosionSource, shieldSource]) {
        source.billboardMode = Mesh.BILLBOARDMODE_ALL;
        const material = source.material as ReturnType<AssetManager['material']>;
        material.diffuseTexture = texture; material.useAlphaFromDiffuseTexture = true;
        material.disableLighting = true; material.specularColor = Color3.Black();
        material.transparencyMode = Material.MATERIAL_ALPHABLEND;
        material.alphaMode = Engine.ALPHA_ADD; material.disableDepthWrite = true;
      }
    }
    const shockwaveSource = MeshBuilder.CreateTorus('shockwave source', { diameter: 1, thickness: 0.08, tessellation: 24 }, assets.scene);
    shockwaveSource.material = assets.material('explosion shockwave', '#ffcf86', 4.2); shockwaveSource.setEnabled(false);
    // Fragments used to be a flat, 60-vertex icosphere. At close range one
    // dark face could become the reported isolated black triangle. Keep the
    // pool and timings, but use a smooth, irregular shard once at construction.
    const fragmentSource = MeshBuilder.CreateIcoSphere('fragment source', { radius: 1, subdivisions: 2, flat: false }, assets.scene);
    organicFragmentShape(fragmentSource);
    const fragmentMaterial = assets.material('destruction fragments', '#8293a4', 0.02);
    fragmentMaterial.specularColor = Color3.Black(); fragmentMaterial.ambientColor = Color3.FromHexString('#506276');
    fragmentSource.material = fragmentMaterial; fragmentSource.setEnabled(false);
    const mobileCosmetics = assets.quality.mobile;
    const segments = mobileCosmetics ? 8 : 14;
    const configureTransparent = (material: ReturnType<AssetManager['material']>, alpha: number) => {
      material.alpha = alpha; material.transparencyMode = Material.MATERIAL_ALPHABLEND;
      material.alphaMode = Engine.ALPHA_ADD; material.disableDepthWrite = true; material.specularColor = Color3.Black();
    };
    const plasmaShellMaterial = assets.material('cosmic plasma expansion', '#5bb7ff', 4.2);
    configureTransparent(plasmaShellMaterial, 0.22); plasmaShellMaterial.backFaceCulling = false;
    plasmaShellMaterial.opacityFresnelParameters = new FresnelParameters({ leftColor: Color3.Black(), rightColor: Color3.White(), bias: 0.008, power: 4.7 });
    plasmaShellMaterial.emissiveFresnelParameters = new FresnelParameters({ leftColor: Color3.Black(), rightColor: Color3.FromHexString('#91d5ff').scale(1.8), bias: 0.005, power: 4.2 });
    const coreMaterial = assets.material('cosmic weapon core', '#f5fbff', 5.2);
    configureTransparent(coreMaterial, 0.72);
    this.plasmaShellMaterial = plasmaShellMaterial;
    this.plasmaCoreMaterial = coreMaterial;
    this.ruptureMaterial = new RuptureMaterial(assets.scene, mobileCosmetics);
    this.glowLayers = (assets.scene.effectLayers ?? []).filter(layer => layer instanceof GlowLayer) as GlowLayer[];
    const plasmaShellSource = MeshBuilder.CreateSphere('cosmic plasma shell source', { diameter: 2, segments }, assets.scene);
    plasmaShellSource.material = plasmaShellMaterial; plasmaShellSource.setEnabled(false); plasmaShellSource.isPickable = false;
    const coreSource = MeshBuilder.CreateSphere('cosmic weapon core source', { diameter: 2, segments: Math.max(8, segments - 2) }, assets.scene);
    coreSource.material = coreMaterial; coreSource.setEnabled(false); coreSource.isPickable = false;
    for (let i = 0; i < 220; i++) this.pool.push(this.spark(explosionSource, 'pooled spark'));
    for (let i = 0; i < 80; i++) this.shieldPool.push(this.spark(shieldSource, 'pooled shield spark'));
    for (let i = 0; i < 24; i++) { const mesh = shockwaveSource.clone('pooled shockwave'); if (mesh) { mesh.setEnabled(false); mesh.isPickable = false; this.shockwaves.push({ mesh, life: 0, duration: 0.45, size: 1 }); } }
    for (let i = 0; i < 64; i++) { const mesh = fragmentSource.clone('pooled fragment'); if (mesh) { mesh.setEnabled(false); mesh.isPickable = false; this.fragments.push({ mesh, velocity: Vector3.Zero(), spin: Vector3.Zero(), life: 0, duration: 1, size: 1 }); } }
    for (let i = 0; i < (mobileCosmetics ? 6 : 12); i++) {
      const plasmaShell = plasmaShellSource.clone('pooled cosmic plasma shell');
      const core = coreSource.clone('pooled cosmic weapon core');
      if (plasmaShell && core) {
        for (const mesh of [plasmaShell, core]) { mesh.setEnabled(false); mesh.isPickable = false; }
        const ruptureState = { elapsed: 0, propagationDuration: CONFIG.weapons.burstExpansionDuration, radius: 0 };
        plasmaShell.metadata = { ruptureState, ruptureCore: false };
        core.metadata = { ruptureState, ruptureCore: true };
        this.cosmicBlasts.push({ plasmaShell, core, kind: 'plasma', life: 0, duration: 0.58, radius: 0, waveCount: 0, ruptureState });
      }
    }
    explosionSource.dispose(); shieldSource.dispose(); shockwaveSource.dispose(); fragmentSource.dispose();
    plasmaShellSource.dispose(); coreSource.dispose();
  }
  setDebugCategoryEnabled(category: DebugEffectCategory, enabled: boolean) {
    this.debugCategoryEnabled[category] = enabled;
    const effects = category === 'sparks' ? this.pool
      : category === 'shield' ? this.shieldPool
        : category === 'shockwaves' ? this.shockwaves
          : this.fragments;
    for (const effect of effects) effect.mesh.setEnabled(enabled && effect.life > 0);
  }
  setDiagnosticParticleScale(scale: number) { this.diagnosticParticleScale = Math.max(.1, Math.min(1, scale)); }
  get activeVisualEffects() {
    let active = 0;
    for (const pool of [this.pool, this.shieldPool, this.shockwaves, this.fragments, this.cosmicBlasts]) {
      for (const effect of pool) if (effect.life > 0) active++;
    }
    return active;
  }
  debugSnapshot() {
    const describe = (category: DebugEffectCategory, effect: { mesh: Mesh; life: number; duration?: number; size?: number }) => ({
      category, name: effect.mesh.name, material: effect.mesh.material?.name ?? 'none',
      life: effect.life, duration: effect.duration ?? 0, size: effect.size ?? 0,
      enabled: effect.mesh.isEnabled(), position: effect.mesh.getAbsolutePosition().asArray(),
      scaling: effect.mesh.scaling.asArray(), vertices: (effect.mesh.getVerticesData(VertexBuffer.PositionKind)?.length ?? 0) / 3,
      renderingGroupId: effect.mesh.renderingGroupId,
    });
    return {
      categories: { ...this.debugCategoryEnabled },
      sparks: this.pool.filter(effect => effect.life > 0).map(effect => describe('sparks', effect)),
      shield: this.shieldPool.filter(effect => effect.life > 0).map(effect => describe('shield', effect)),
      shockwaves: this.shockwaves.filter(effect => effect.life > 0).map(effect => describe('shockwaves', effect)),
      fragments: this.fragments.filter(effect => effect.life > 0).map(effect => describe('fragments', effect)),
      cosmicBlasts: this.cosmicBlasts.filter(effect => effect.life > 0).map(effect => ({
        kind: effect.kind, radius: effect.radius, life: effect.life, duration: effect.duration,
        shellEnabled: effect.plasmaShell.isEnabled(),
        shellScale: effect.plasmaShell.scaling.asArray(),
        ringCount: 0,
        phase: effect.kind === 'burst' ? rupturePhase(effect.ruptureState.elapsed, effect.ruptureState.propagationDuration) : 'plasma',
        elapsed: effect.kind === 'burst' ? effect.ruptureState.elapsed : effect.duration - effect.life,
        propagationDuration: effect.kind === 'burst' ? effect.ruptureState.propagationDuration : effect.duration,
        material: effect.plasmaShell.material?.name,
        position: effect.plasmaShell.position.asArray(),
        coreScale: effect.core.scaling.x,

      })),
    };
  }
  private spark(source: Mesh, name: string): Spark {
    const mesh = source.clone(name); mesh.setEnabled(false); mesh.isPickable = false;
    return { mesh, velocity: Vector3.Zero(), life: 0, duration: 1, size: 1 };
  }
  explosion(position: Vector3, size = 1) {
    if (!this.debugCategoryEnabled.shockwaves) for (const effect of this.shockwaves) effect.mesh.setEnabled(false);
    const shockwave = this.shockwaves.find(effect => effect.life <= 0);
    if (shockwave) {
      shockwave.mesh.position.copyFrom(position); shockwave.mesh.scaling.setAll(0.5 * size); shockwave.life = shockwave.duration = 0.34 + size * 0.08; shockwave.size = size; shockwave.mesh.setEnabled(this.debugCategoryEnabled.shockwaves);
    }
    let count = Math.floor(Math.min(50, 15 + Math.floor(size * 7)) * this.diagnosticParticleScale);
    for (const spark of this.pool) {
      if (spark.life > 0) continue;
      spark.mesh.position.copyFrom(position);
      spark.velocity.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().scaleInPlace((10 + Math.random() * 25) * size);
      spark.duration = spark.life = 0.3 + Math.random() * 0.95;
      spark.size = (0.3 + Math.random() * 1.5) * size;
      spark.mesh.setEnabled(this.debugCategoryEnabled.sparks);
      if (--count <= 0) break;
    }
    let fragments = Math.floor(Math.min(12, 4 + Math.floor(size * 2)) * this.diagnosticParticleScale);
    for (const fragment of this.fragments) {
      if (fragment.life > 0) continue;
      fragment.mesh.position.copyFrom(position);
      fragment.velocity.set(Math.random() - .5, Math.random() - .5, Math.random() - .5).normalize().scaleInPlace((11 + Math.random() * 23) * Math.min(2.2, size));
      fragment.spin.set(Math.random() - .5, Math.random() - .5, Math.random() - .5).scaleInPlace(4 + Math.random() * 8);
      fragment.duration = fragment.life = .62 + Math.random() * .72;
      fragment.size = (.22 + Math.random() * .5) * Math.min(2, size);
      fragment.mesh.scaling.setAll(fragment.size); fragment.mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); fragment.mesh.setEnabled(this.debugCategoryEnabled.fragments);
      if (--fragments <= 0) break;
    }
    this.shake = Math.min(0.65, this.shake + size * 0.08);
  }
  cosmicDetonation(position: Vector3, kind: CosmicDetonationKind, radius: number) {
    const effect = this.cosmicBlasts.find(item => item.life <= 0);
    if (!effect) { this.cosmicDropped++; return; } // Cosmetic saturation never limits damage or target count.
    effect.kind = kind; effect.radius = radius;
    effect.duration = kind === 'plasma' ? CONFIG.weapons.plasmaExpansionDuration : CONFIG.weapons.burstExpansionDuration + RUPTURE_RESIDUAL_SECONDS;
    effect.life = effect.duration;
    this.cosmicPeak = Math.max(this.cosmicPeak, this.cosmicBlasts.reduce((n, e) => n + Number(e.life > 0), 0));
    effect.waveCount = 0;
    effect.plasmaShell.position.copyFrom(position); effect.core.position.copyFrom(position);
    effect.plasmaShell.material = kind === 'burst' ? this.ruptureMaterial : this.plasmaShellMaterial;
    effect.core.material = kind === 'burst' ? this.ruptureMaterial : this.plasmaCoreMaterial;
    // Only rupture carries its own luminous falloff; preserve the plasma bloom path.
    for (const layer of this.glowLayers) {
      if (kind === 'burst') { layer.addExcludedMesh(effect.plasmaShell); layer.addExcludedMesh(effect.core); }
      else { layer.removeExcludedMesh(effect.plasmaShell); layer.removeExcludedMesh(effect.core); }
    }
    effect.plasmaShell.setEnabled(true); effect.core.setEnabled(true);
    if (kind === 'burst') {
      effect.plasmaShell.visibility = 1; effect.core.visibility = 1;
      effect.ruptureState.elapsed = 0;
      effect.ruptureState.radius = radius;
      effect.ruptureState.propagationDuration = CONFIG.weapons.burstExpansionDuration;
      effect.plasmaShell.scaling.setAll(.025);
      effect.core.scaling.setAll(radius * .022);
    }
  }

  impact(position: Vector3, normal: Vector3, strength = 1) {
    const direction = normal.lengthSquared() > .001 ? normal.normalizeToNew() : Vector3.Up();
    const reference = Math.abs(direction.y) < .9 ? Vector3.Up() : Vector3.Right();
    const tangent = Vector3.Cross(reference, direction).normalize();
    const bitangent = Vector3.Cross(direction, tangent).normalize();
    let count = Math.floor(Math.min(18, 8 + Math.round(strength * 5)) * this.diagnosticParticleScale);
    for (const spark of this.pool) {
      if (spark.life > 0) continue;
      const spread = tangent.scale((Math.random() - .5) * 10 * strength).add(bitangent.scale((Math.random() - .5) * 10 * strength));
      spark.mesh.position.copyFrom(position); spark.velocity.copyFrom(direction.scale(16 + Math.random() * 22).add(spread));
      spark.duration = spark.life = .18 + Math.random() * .28; spark.size = (.18 + Math.random() * .45) * strength; spark.mesh.setEnabled(this.debugCategoryEnabled.sparks);
      if (--count <= 0) break;
    }
  }
  shieldImpact(position: Vector3, normal: Vector3) {
    const direction = normal.lengthSquared() > 0.001 ? normal.normalizeToNew() : Vector3.Up();
    const reference = Math.abs(direction.y) < 0.9 ? Vector3.Up() : Vector3.Right();
    const tangent = Vector3.Cross(reference, direction).normalize();
    const bitangent = Vector3.Cross(direction, tangent).normalize();
    let count = Math.floor(18 * this.diagnosticParticleScale);
    for (const spark of this.shieldPool) {
      if (spark.life > 0) continue;
      const spread = tangent.scale((Math.random() - 0.5) * 34).add(bitangent.scale((Math.random() - 0.5) * 34));
      spark.mesh.position.copyFrom(position); spark.velocity.copyFrom(direction.scale(20 + Math.random() * 28).add(spread));
      spark.duration = spark.life = 0.18 + Math.random() * 0.3; spark.size = 0.25 + Math.random() * 0.7; spark.mesh.setEnabled(this.debugCategoryEnabled.shield);
      if (--count <= 0) break;
    }
  }
  private updatePool(pool: Spark[], dt: number) {
    for (const p of pool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.mesh.setEnabled(false); continue; }
      p.mesh.position.addInPlace(p.velocity.scaleToRef(dt, this.step)); p.velocity.scaleInPlace(Math.exp(-dt * 1.8));
      p.mesh.scaling.setAll(p.size * p.life / p.duration);
      if (p.mesh.billboardMode === Mesh.BILLBOARDMODE_NONE) p.mesh.rotation.x += dt * 3;
    }
  }
  private updateShockwaves(dt: number) {
    for (const effect of this.shockwaves) {
      if (effect.life <= 0) continue;
      effect.life -= dt;
      if (effect.life <= 0) { effect.mesh.setEnabled(false); continue; }
      const progress = 1 - effect.life / effect.duration;
      effect.mesh.scaling.setAll(effect.size * (0.5 + progress * 3.2));
      effect.mesh.visibility = Math.max(0, 1 - progress);
      effect.mesh.rotation.z += dt * 2.2;
    }
  }
  private updateFragments(dt: number) {
    for (const fragment of this.fragments) {
      if (fragment.life <= 0) continue;
      fragment.life -= dt;
      if (fragment.life <= 0) { fragment.mesh.setEnabled(false); continue; }
      fragment.velocity.y -= dt * 3.5;
      fragment.mesh.position.addInPlace(fragment.velocity.scaleToRef(dt, this.step));
      fragment.mesh.rotation.x += fragment.spin.x * dt; fragment.mesh.rotation.y += fragment.spin.y * dt; fragment.mesh.rotation.z += fragment.spin.z * dt;
      fragment.mesh.scaling.setAll(fragment.size * Math.min(1, fragment.life / fragment.duration * 1.8));
    }
  }
  private updateCosmicBlasts(dt: number) {
    for (const effect of this.cosmicBlasts) {
      if (effect.life <= 0) continue;
      effect.life = Math.max(0, effect.life - dt);
      if (effect.kind === 'burst') {
        const state = effect.ruptureState;
        state.elapsed = effect.duration - effect.life;
        effect.plasmaShell.scaling.setAll(Math.max(.025, ruptureFrontRadius(state.elapsed, effect.radius, state.propagationDuration)));
        // A compact collapsing core and localized release, not a growing opaque ball.
        const concentration = Math.min(1, state.elapsed / .055);
        const release = Math.max(0, Math.min(1, (state.elapsed - .055) / .085));
        effect.core.scaling.setAll(effect.radius * (.022 - concentration * .01 + release * .018));
        effect.core.setEnabled(state.elapsed < .29 && effect.life > 0);
        effect.plasmaShell.setEnabled(effect.life > 0);
        continue;
      }
      const progress = 1 - effect.life / effect.duration;
      const shellScale = Math.max(0.025, effect.radius * progress);
      effect.plasmaShell.scaling.setAll(shellScale);
      effect.plasmaShell.visibility = 0.72 * (1 - progress);
      effect.core.scaling.setAll(effect.radius * (0.025 + progress * 0.105));
      effect.core.visibility = Math.max(0, 0.95 * (1 - progress * 0.88));
      if (effect.life <= 0) {
        effect.plasmaShell.setEnabled(false); effect.core.setEnabled(false);
      }
    }
  }
  update(dt: number) {
    this.shake *= Math.exp(-dt * 8);
    this.updatePool(this.pool, dt); this.updatePool(this.shieldPool, dt); this.updateShockwaves(dt); this.updateFragments(dt); this.updateCosmicBlasts(dt);
  }
  /** Session-owned activity ends here; geometry/materials remain owned by the scene. */
  clear() {
    this.shake = 0;
    for (const pool of [this.pool, this.shieldPool, this.shockwaves, this.fragments]) {
      for (const item of pool) { item.life = 0; item.mesh.setEnabled(false); }
    }
    for (const effect of this.cosmicBlasts) {
      effect.life = 0; effect.ruptureState.elapsed = 0;
      effect.plasmaShell.setEnabled(false); effect.core.setEnabled(false);
    }
  }
}
