import { Vector3 } from '@babylonjs/core';
import { RegionGraph } from './RegionGraph';
import { SectorLifecycle } from './SectorLifecycle';
import type { RegionDefinition, RegionLifecycleSnapshot, SpaceRegionId } from './RegionDefinition';

export class UniverseManager {
  readonly graph: RegionGraph;
  readonly lifecycle: SectorLifecycle;
  private activeId: SpaceRegionId = 'limiar';
  private visitOrder: SpaceRegionId[] = ['limiar'];
  constructor(readonly definitions: readonly RegionDefinition[]) {
    this.graph = new RegionGraph(definitions); this.lifecycle = new SectorLifecycle(definitions);
  }
  get activeRegionId() { return this.activeId; }
  get visitedRegions() { return [...this.visitOrder]; }
  definition(id: SpaceRegionId) { return this.definitions.find(region => region.id === id)!; }
  resolve(position: Vector3): RegionDefinition {
    const current = this.definition(this.activeId);
    const inside = this.definitions.filter(region => Vector3.Distance(position, Vector3.FromArray(region.center)) <= region.activationRadius);
    if (!inside.length) return current;
    return inside.sort((a, b) => Vector3.DistanceSquared(position, Vector3.FromArray(a.center)) - Vector3.DistanceSquared(position, Vector3.FromArray(b.center)))[0];
  }
  update(position: Vector3) {
    const next = this.resolve(position);
    if (next.id !== this.activeId) { this.activeId = next.id; if (!this.visitOrder.includes(next.id)) this.visitOrder.push(next.id); }
    return { active: next, transitions: this.lifecycle.update(position, this.activeId) };
  }
  snapshot(position: Vector3): { active: SpaceRegionId; visited: SpaceRegionId[]; regions: RegionLifecycleSnapshot[] } {
    return { active: this.activeId, visited: this.visitedRegions, regions: this.lifecycle.snapshot(position) };
  }
}
