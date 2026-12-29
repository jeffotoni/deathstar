import { Vector3 } from '@babylonjs/core';
import type { RegionDefinition, RegionLifecycleSnapshot, SectorState, SpaceRegionId } from './RegionDefinition';

export interface LifecycleTransition { readonly id: SpaceRegionId; readonly from: SectorState; readonly to: SectorState; readonly distance: number; }

export class SectorLifecycle {
  private readonly states = new Map<SpaceRegionId, SectorState>();
  constructor(private readonly definitions: readonly RegionDefinition[], initialActive: SpaceRegionId = 'limiar') {
    for (const region of definitions) this.states.set(region.id, region.id === initialActive ? 'ACTIVE' : 'UNLOADED');
  }
  get(id: SpaceRegionId) { return this.states.get(id) ?? 'UNLOADED'; }
  update(position: Vector3, activeId: SpaceRegionId): LifecycleTransition[] {
    const transitions: LifecycleTransition[] = [];
    for (const region of this.definitions) {
      const distance = Vector3.Distance(position, Vector3.FromArray(region.center));
      const current = this.get(region.id);
      const desired: SectorState = region.id === activeId && distance <= region.unloadRadius ? 'ACTIVE' : distance <= region.preloadRadius ? 'READY' : distance > region.unloadRadius ? 'UNLOADED' : current === 'UNLOADED' ? 'UNLOADED' : 'COOLDOWN';
      if (desired === current) continue;
      const sequence: SectorState[] = current === 'UNLOADED' && desired !== 'UNLOADED' ? ['PREPARING', desired] : current !== 'UNLOADED' && desired === 'UNLOADED' ? ['COOLDOWN', 'UNLOADED'] : [desired];
      let state = current;
      for (const next of sequence) { transitions.push({ id: region.id, from: state, to: next, distance }); this.states.set(region.id, next); state = next; }
    }
    return transitions;
  }
  snapshot(position: Vector3): RegionLifecycleSnapshot[] {
    return this.definitions.map(region => ({ id: region.id, state: this.get(region.id), distance: Vector3.Distance(position, Vector3.FromArray(region.center)), loaded: this.get(region.id) !== 'UNLOADED' }));
  }
}
