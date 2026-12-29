import { Mesh, MeshBuilder, Vector3 } from '@babylonjs/core';
import { AssetManager } from '../core/AssetManager';
import { CONFIG } from '../config';
export type WeaponKind = 'laser' | 'plasma' | 'burst' | 'enemy';
export type Target = { id: number; position: Vector3; radius: number; health: number; name: string; hit: (damage: number) => void };
export type CosmicDetonationKind = 'plasma' | 'burst';
export function cosmicSplashDamage(kind: CosmicDetonationKind, distance: number) {
  const radius = kind === 'plasma' ? CONFIG.weapons.plasmaRadius : CONFIG.weapons.burstRadius;
  const maximum = kind === 'plasma' ? CONFIG.weapons.plasmaSplashDamage : CONFIG.weapons.burstSplashDamage;
  if (distance < 0 || distance >= radius) return 0;
  return maximum * (1 - distance / radius);
}
type Projectile = { mesh: Mesh; velocity: Vector3; previous: Vector3; life: number; damage: number; kind: WeaponKind };
type ProjectileSlot = 'laser' | 'enemy' | 'heavy';
type ManagedProjectile = Projectile & { slot: ProjectileSlot };
type PendingDetonation = { elapsed: number; duration: number; impacts: Array<{ target: Target; due: number; damage: number }> };
export function segmentDistanceSquared(a: Vector3, b: Vector3, point: Vector3) {
  const segment = b.subtract(a);
  const t = Math.max(0, Math.min(1, Vector3.Dot(point.subtract(a), segment) / Math.max(0.0001, segment.lengthSquared())));
  return Vector3.DistanceSquared(a.add(segment.scale(t)), point);
}
export class ProjectileManager {
  private pool: ManagedProjectile[] = [];
  private materials;
  private peakByKind: Record<WeaponKind, number> = { laser: 0, plasma: 0, burst: 0, enemy: 0 };
  private droppedByKind: Record<WeaponKind, number> = { laser: 0, plasma: 0, burst: 0, enemy: 0 };
  private pendingDetonations: PendingDetonation[] = [];
  onHit: (target: Target, position: Vector3, kind: WeaponKind) => void = () => {};
  onDetonation: (position: Vector3, kind: CosmicDetonationKind, radius: number) => void = () => {};
  onPlayerHit: (damage: number, position: Vector3, normal: Vector3) => void = () => {};
  constructor(assets: AssetManager) {
    this.materials = {
      laser: assets.material('laser cyan', '#e1fffb', 6.5),
      plasma: assets.material('plasma violet', '#d09dff', 4),
      burst: assets.material('burst gold', '#fff3b2', 5),
      enemy: assets.material('enemy laser', '#ff715e', 2.8),
    };
    const slots: ProjectileSlot[] = [
      ...Array<ProjectileSlot>(CONFIG.projectilePools.laser).fill('laser'),
      ...Array<ProjectileSlot>(CONFIG.projectilePools.enemy).fill('enemy'),
      ...Array<ProjectileSlot>(CONFIG.projectilePools.heavy).fill('heavy'),
    ];
    for (let i = 0; i < slots.length; i++) {
      const mesh = MeshBuilder.CreateSphere('pooled projectile', { diameter: 1, segments: 4 }, assets.scene);
      mesh.setEnabled(false); mesh.isPickable = false;
      this.pool.push({ mesh, velocity: Vector3.Zero(), previous: Vector3.Zero(), life: 0, damage: 0, kind: 'laser', slot: slots[i] });
    }
  }
  get count() { return this.pool.filter(p => p.life > 0).length; }
  get activeByKind(): Record<WeaponKind, number> { return { laser: this.countKind('laser'), plasma: this.countKind('plasma'), burst: this.countKind('burst'), enemy: this.countKind('enemy') }; }
  get diagnostics() { return { activeByKind: this.activeByKind, peakByKind: { ...this.peakByKind }, droppedByKind: { ...this.droppedByKind }, capacity: { ...CONFIG.projectilePools } }; }
  private countKind(kind: WeaponKind) { return this.pool.filter(p => p.life > 0 && p.kind === kind).length; }
  fire(position: Vector3, direction: Vector3, kind: WeaponKind, damage: number, speed: number) {
    const slot = kind === 'laser' ? 'laser' : kind === 'enemy' ? 'enemy' : 'heavy';
    const p = this.pool.find(p => p.life <= 0 && p.slot === slot);
    if (!p) { this.droppedByKind[kind]++; return false; }
    p.mesh.position.copyFrom(position); p.previous.copyFrom(position); p.velocity.copyFrom(direction).scaleInPlace(speed);
    p.kind = kind; p.damage = damage;
    p.life = kind === 'enemy' ? 5 : kind === 'laser' ? CONFIG.weapons.laserLife : kind === 'plasma' ? CONFIG.weapons.plasmaLife : CONFIG.weapons.burstLife;
    p.mesh.material = this.materials[kind];
    // Fourteen parallel trails need a little optical separation at the chase
    // camera. The hit volume and direction remain unchanged; only the visible
    // cross-section is reduced so adjacent emitters do not merge into one beam.
    p.mesh.scaling.set(kind === 'laser' ? 0.5 : kind === 'enemy' ? 0.5 : 2, kind === 'laser' ? 0.5 : kind === 'enemy' ? 0.5 : 2, kind === 'laser' ? 14 : kind === 'burst' ? 8 : kind === 'plasma' ? 4 : 8);
    p.mesh.lookAt(position.add(direction)); p.mesh.setEnabled(true);
    const active = this.countKind(kind); if (active > this.peakByKind[kind]) this.peakByKind[kind] = active;
    return true;
  }
  update(dt: number, targets: Target[], player: Vector3, obstacles: Target[] = [], auxiliaryTarget?: Target) {
    for (const p of this.pool) {
      if (p.life <= 0) continue;
      p.life -= dt; p.previous.copyFrom(p.mesh.position); p.mesh.position.addInPlace(p.velocity.scale(dt));
      if (p.kind === 'enemy') {
        if (segmentDistanceSquared(p.previous, p.mesh.position, player) < 3.6 ** 2) { this.onPlayerHit(p.damage, player.clone(), p.velocity.normalizeToNew().scaleInPlace(-1)); p.life = 0; }
      } else {
        let hitTarget: Target | undefined;
        let hitT = Number.POSITIVE_INFINITY;
        const consider = (target: Target) => {
          if (target.health <= 0) return;
          if (p.kind !== 'laser' && p.kind !== 'plasma' && obstacles.includes(target)) return;
          const segment = p.mesh.position.subtract(p.previous);
          const t = Math.max(0, Math.min(1, Vector3.Dot(target.position.subtract(p.previous), segment) / Math.max(0.0001, segment.lengthSquared())));
          if (t < hitT && segmentDistanceSquared(p.previous, p.mesh.position, target.position) < (target.radius + (p.kind === 'laser' ? 1.6 : 4)) ** 2) { hitTarget = target; hitT = t; }
        };
        for (const target of targets) consider(target);
        if (auxiliaryTarget) consider(auxiliaryTarget);
        if (p.kind === 'laser' || p.kind === 'plasma') for (const obstacle of obstacles) consider(obstacle);
        if (hitTarget) {
          const impact = hitTarget.position.clone(); hitTarget.hit(p.damage); this.onHit(hitTarget, impact, p.kind); p.life = 0;
          if (p.kind === 'plasma' || p.kind === 'burst') {
            const kind = p.kind;
            const radius = kind === 'plasma' ? CONFIG.weapons.plasmaRadius : CONFIG.weapons.burstRadius;
            const splashIds = new Set<number>([hitTarget.id]);
            const duration = kind === 'plasma' ? CONFIG.weapons.plasmaExpansionDuration : CONFIG.weapons.burstExpansionDuration;
            const impacts: PendingDetonation['impacts'] = [];
            for (const other of targets) {
              if (other.health <= 0 || splashIds.has(other.id)) continue;
              splashIds.add(other.id);
              const distance = Vector3.Distance(other.position, impact);
              const secondary = cosmicSplashDamage(kind, distance);
              if (secondary > 0) impacts.push({ target: other, due: distance / radius * duration, damage: secondary });
            }
            this.pendingDetonations.push({ elapsed: 0, duration, impacts });
            this.onDetonation(impact, kind, radius);
          }
        }
      }
      if (p.life <= 0) p.mesh.setEnabled(false);
    }
    for (let i = this.pendingDetonations.length - 1; i >= 0; i--) {
      const detonation = this.pendingDetonations[i];
      detonation.elapsed += dt;
      for (let j = detonation.impacts.length - 1; j >= 0; j--) {
        const impact = detonation.impacts[j];
        if (detonation.elapsed >= impact.due) {
          if (impact.target.health > 0) impact.target.hit(impact.damage);
          detonation.impacts.splice(j, 1);
        }
      }
      if (detonation.elapsed >= detonation.duration || detonation.impacts.length === 0) this.pendingDetonations.splice(i, 1);
    }
  }
  clear() { for (const p of this.pool) { p.life = 0; p.mesh.setEnabled(false); } this.pendingDetonations = []; }
}
