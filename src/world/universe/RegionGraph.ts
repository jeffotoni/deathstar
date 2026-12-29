import type { RegionDefinition, SpaceRegionId } from './RegionDefinition';

export class RegionGraph {
  private readonly definitions = new Map<SpaceRegionId, RegionDefinition>();
  constructor(regions: readonly RegionDefinition[]) {
    for (const region of regions) this.definitions.set(region.id, region);
  }
  neighbors(id: SpaceRegionId) {
    return (this.definitions.get(id)?.neighbors ?? []).map(neighbor => this.definitions.get(neighbor)).filter((region): region is RegionDefinition => Boolean(region));
  }
  /** Prefer an undiscovered connected region, then fall back to a stable first
   * neighbor so navigation never becomes a random or timer-driven mechanic. */
  recommendedNeighbor(id: SpaceRegionId, visited: readonly SpaceRegionId[] = []) {
    const connected = this.neighbors(id);
    return connected.find(region => !visited.includes(region.id)) ?? connected[0];
  }
  hasConnection(from: SpaceRegionId, to: SpaceRegionId) { return this.definitions.get(from)?.neighbors.includes(to) ?? false; }
  shortestRoute(from: SpaceRegionId, to: SpaceRegionId): SpaceRegionId[] {
    if (from === to) return [from];
    const queue: SpaceRegionId[] = [from]; const previous = new Map<SpaceRegionId, SpaceRegionId | undefined>([[from, undefined]]);
    while (queue.length) {
      const current = queue.shift()!;
      for (const next of this.definitions.get(current)?.neighbors ?? []) {
        if (previous.has(next)) continue;
        previous.set(next, current); queue.push(next);
        if (next === to) { const route: SpaceRegionId[] = [to]; let cursor: SpaceRegionId | undefined = to; while ((cursor = previous.get(cursor)) !== undefined) route.unshift(cursor); return route; }
      }
    }
    return [];
  }
}
