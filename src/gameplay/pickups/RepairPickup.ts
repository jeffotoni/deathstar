import { Color3, Mesh, MeshBuilder, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core';
import { AssetManager } from '../../core/AssetManager';

export type RepairPickupKind = 'cell' | 'core' | 'nanite';
export type RepairEnemyKind = 'scout' | 'assault' | 'elite';

export const REPAIR_PICKUP_DEFINITIONS: Record<RepairPickupKind, { amount: number; lifetime: number }> = {
  cell: { amount: 15, lifetime: 120 },
  core: { amount: 35, lifetime: 120 },
  nanite: { amount: 60, lifetime: 120 },
};

/** Mutually exclusive drop table. `roll` is expected in [0, 1). */
export function rollRepairDrop(kind: RepairEnemyKind, roll: number): RepairPickupKind | undefined {
  const value = Math.max(0, Math.min(0.999999, roll));
  if (kind === 'scout') return value < 0.24 ? 'cell' : undefined;
  if (kind === 'assault') {
    if (value < 0.08) return 'core';
    if (value < 0.44) return 'cell';
    return undefined;
  }
  if (value < 0.06) return 'nanite';
  if (value < 0.30) return 'core';
  if (value < 0.70) return 'cell';
  return undefined;
}

export function deterministicDropRoll(sequence: number) {
  const value = Math.sin(sequence * 12.9898 + 78.233) * 43758.5453;
  return value - Math.floor(value);
}

export class RepairPickup {
  readonly root: TransformNode;
  private readonly body: Mesh;
  private readonly core: Mesh;
  private kind: RepairPickupKind = 'cell';
  private life = 0;
  active = false;

  constructor(assets: AssetManager, bodyMaterial: StandardMaterial, private readonly cellMaterial: StandardMaterial, private readonly coreMaterial: StandardMaterial, private readonly naniteMaterial: StandardMaterial) {
    this.root = new TransformNode('repair pickup', assets.scene);
    this.root.setEnabled(false);
    this.body = MeshBuilder.CreateBox('repair pickup housing', { width: 0.72, height: 0.42, depth: 0.72 }, assets.scene);
    this.body.parent = this.root; this.body.material = bodyMaterial; this.body.isPickable = false;
    this.core = MeshBuilder.CreateSphere('repair pickup energy core', { diameter: 0.34, segments: 10 }, assets.scene);
    this.core.parent = this.root; this.core.material = cellMaterial; this.core.isPickable = false;
  }

  activate(kind: RepairPickupKind, position: Vector3) {
    this.kind = kind; this.life = REPAIR_PICKUP_DEFINITIONS[kind].lifetime; this.active = true;
    this.root.position.copyFrom(position); this.root.rotation.set(0, 0, 0); this.root.setEnabled(true);
    this.applyAppearance();
  }

  deactivate() { this.active = false; this.life = 0; this.root.setEnabled(false); }

  update(dt: number) {
    if (!this.active) return;
    this.life -= dt;
    if (this.life <= 0) { this.deactivate(); return; }
    this.root.rotation.y += dt * 0.9;
    this.root.rotation.x += dt * 0.22;
    const pulse = 1 + Math.sin((REPAIR_PICKUP_DEFINITIONS[this.kind].lifetime - this.life) * 4.2) * 0.06;
    this.core.scaling.setAll(pulse);
  }

  get position() { return this.root.position; }
  get remainingLife() { return this.life; }
  get amount() { return REPAIR_PICKUP_DEFINITIONS[this.kind].amount; }
  get rarity() { return this.kind; }

  private applyAppearance() {
    const material = this.kind === 'cell' ? this.cellMaterial : this.kind === 'core' ? this.coreMaterial : this.naniteMaterial;
    this.core.material = material;
    if (this.kind === 'cell') { this.body.scaling.set(1, 1, 1); this.core.scaling.setAll(1); }
    else if (this.kind === 'core') { this.body.scaling.set(1.18, 1.05, 1.18); this.core.scaling.setAll(1.15); }
    else { this.body.scaling.set(1.35, 0.82, 1.35); this.core.scaling.setAll(1.3); }
  }
}

export class PickupManager {
  private readonly pool: RepairPickup[];
  private lastPlayerPosition = Vector3.Zero();
  private initialized = false;
  private peakActive = 0;
  private spawned = 0;
  private collected = 0;
  private expired = 0;
  private dropped = 0;
  private recovered = 0;
  readonly collectionRadius = 15;
  readonly attractionRadius = 27;

  constructor(assets: AssetManager, readonly maxActive = 24) {
    const body = assets.material('repair pickup housing', '#536879', 0.04);
    body.specularColor = Color3.Black();
    const cell = assets.material('repair cell emerald core', '#55e6a2', 2.2);
    const core = assets.material('repair core emerald core', '#a4ffd0', 3.1);
    const nanite = assets.material('nanite core emerald core', '#eafff5', 4.1);
    this.pool = Array.from({ length: maxActive }, () => new RepairPickup(assets, body, cell, core, nanite));
  }

  spawn(kind: RepairPickupKind, position: Vector3) {
    const pickup = this.pool.find(item => !item.active);
    if (!pickup) { this.dropped++; return false; }
    pickup.activate(kind, position); this.spawned++;
    this.peakActive = Math.max(this.peakActive, this.activeCount);
    return true;
  }

  update(dt: number, playerPosition: Vector3, onCollect: (kind: RepairPickupKind, amount: number, position: Vector3) => number, canCollect = true) {
    if (!this.initialized) { this.lastPlayerPosition.copyFrom(playerPosition); this.initialized = true; }
    const previous = this.lastPlayerPosition;
    for (const pickup of this.pool) {
      if (!pickup.active) continue;
      pickup.update(dt);
      if (!pickup.active) { this.expired++; continue; }
      if (canCollect && Vector3.DistanceSquared(playerPosition, pickup.position) <= this.attractionRadius ** 2) {
        const attraction = Math.min(1, dt * 2.4);
        pickup.root.position = Vector3.Lerp(pickup.root.position, playerPosition, attraction);
      }
      const segment = playerPosition.subtract(previous);
      const lengthSquared = Math.max(0.0001, segment.lengthSquared());
      const projection = Math.max(0, Math.min(1, Vector3.Dot(pickup.position.subtract(previous), segment) / lengthSquared));
      const closest = previous.add(segment.scale(projection));
      if (Vector3.DistanceSquared(closest, pickup.position) <= this.collectionRadius ** 2) {
        const restored = onCollect(pickup.rarity, pickup.amount, pickup.position.clone());
        if (restored > 0) { pickup.deactivate(); this.collected++; this.recovered += restored; }
      }
    }
    this.lastPlayerPosition.copyFrom(playerPosition);
  }

  clear(position?: Vector3) {
    for (const pickup of this.pool) pickup.deactivate();
    if (position) { this.lastPlayerPosition.copyFrom(position); this.initialized = true; }
    else this.initialized = false;
  }

  get activeCount() { return this.pool.reduce((count, pickup) => count + Number(pickup.active), 0); }
  get diagnostics() {
    return { active: this.activeCount, peakActive: this.peakActive, maxActive: this.maxActive, spawned: this.spawned, collected: this.collected, expired: this.expired, dropped: this.dropped, recovered: this.recovered, collectionRadius: this.collectionRadius, attractionRadius: this.attractionRadius };
  }

  nearestValid(playerPosition: Vector3, hull: number, maxHull: number) {
    if (hull <= 0 || hull >= maxHull) return undefined;
    let nearest: { kind: RepairPickupKind; amount: number; distance: number; position: number[] } | undefined;
    for (const pickup of this.pool) {
      if (!pickup.active) continue;
      const distance = Vector3.Distance(playerPosition, pickup.position);
      if (!nearest || distance < nearest.distance) nearest = { kind: pickup.rarity, amount: pickup.amount, distance, position: pickup.position.asArray() };
    }
    return nearest;
  }
}
