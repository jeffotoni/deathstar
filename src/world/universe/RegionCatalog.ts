import type { RegionDefinition, SpaceRegionId } from './RegionDefinition';

export type CosmicPhenomenonKind = 'comet' | 'supernova-remnant' | 'distant-galaxy' | 'stellar-system';

export interface CosmicPhenomenonDefinition {
  readonly id: string;
  readonly kind: CosmicPhenomenonKind;
  readonly regionId: SpaceRegionId;
  readonly position: readonly [number, number, number];
  readonly scale: number;
}

const budget = { maxMeshes: 36, maxTransparentLayers: 8 } as const;

export const SPACE_REGION_DEFINITIONS: readonly RegionDefinition[] = [
  { id: 'limiar', name: 'Limiar', seed: 0x11a7, center: [0, 0, 2500], activationRadius: 7800, preloadRadius: 9000, unloadRadius: 11000, palette: ['#173b63', '#2a9eb0', '#7254b8'], neighbors: ['pilares-cosmicos', 'veu-aurora'], visualProfile: 'threshold', visualBudget: { maxMeshes: 0, maxTransparentLayers: 0 } },
  { id: 'pilares-cosmicos', name: 'Pilares Cósmicos', seed: 0x28c1, center: [0, 300, 6500], activationRadius: 2200, preloadRadius: 4800, unloadRadius: 7200, palette: ['#3e285f', '#d08a55', '#4d9bc6'], neighbors: ['limiar', 'forja-estelar', 'veu-aurora'], visualProfile: 'dust-pillars', visualBudget: budget },
  { id: 'forja-estelar', name: 'Forja Estelar', seed: 0x4f39, center: [-500, -250, 10000], activationRadius: 2200, preloadRadius: 4700, unloadRadius: 7000, palette: ['#44235f', '#d05a9d', '#54c9d2'], neighbors: ['pilares-cosmicos', 'abismo-profundo', 'mar-de-gelo', 'coracao-rubro'], visualProfile: 'star-forge', visualBudget: budget },
  { id: 'abismo-profundo', name: 'Abismo Profundo', seed: 0x71d3, center: [800, 150, 14000], activationRadius: 2600, preloadRadius: 5000, unloadRadius: 7600, palette: ['#071326', '#283b71', '#7c4aa5'], neighbors: ['forja-estelar', 'fronteira-perdida'], visualProfile: 'deep-abyss', visualBudget: budget },
  { id: 'veu-aurora', name: 'Véu de Aurora', seed: 0x8a41, center: [4300, 650, 7200], activationRadius: 2300, preloadRadius: 4200, unloadRadius: 6600, palette: ['#173b5f', '#62d3c9', '#b86bd1'], neighbors: ['limiar', 'pilares-cosmicos', 'mar-de-gelo'], visualProfile: 'aurora-veil', visualBudget: budget },
  { id: 'mar-de-gelo', name: 'Mar de Gelo', seed: 0x9d25, center: [3900, -700, 10500], activationRadius: 2400, preloadRadius: 4300, unloadRadius: 6700, palette: ['#183c5b', '#83d8e5', '#9aa7e8'], neighbors: ['veu-aurora', 'forja-estelar', 'coracao-rubro'], visualProfile: 'ice-sea', visualBudget: budget },
  { id: 'coracao-rubro', name: 'Coração Rubro', seed: 0xb733, center: [-3900, 700, 11200], activationRadius: 2400, preloadRadius: 4400, unloadRadius: 6800, palette: ['#461d35', '#e06b4e', '#d39a55'], neighbors: ['forja-estelar', 'mar-de-gelo', 'fronteira-perdida'], visualProfile: 'crimson-heart', visualBudget: budget },
  { id: 'fronteira-perdida', name: 'Fronteira Perdida', seed: 0xc551, center: [-900, -700, 16600], activationRadius: 2600, preloadRadius: 4700, unloadRadius: 7200, palette: ['#091424', '#6282a8', '#a985c7'], neighbors: ['abismo-profundo', 'coracao-rubro'], visualProfile: 'lost-frontier', visualBudget: budget },
] as const;

export const COSMIC_PHENOMENA_CATALOG: readonly CosmicPhenomenonDefinition[] = [
  { id: 'pilares-wanderer-comet', kind: 'comet', regionId: 'pilares-cosmicos', position: [1250, 650, 6100], scale: 1 },
  { id: 'pilares-veil-remnant', kind: 'supernova-remnant', regionId: 'pilares-cosmicos', position: [-1800, 100, 7200], scale: 1.5 },
  { id: 'forja-distant-spiral', kind: 'distant-galaxy', regionId: 'forja-estelar', position: [2800, 900, 9400], scale: 1.4 },
  { id: 'forja-helios-system', kind: 'stellar-system', regionId: 'forja-estelar', position: [-1700, 400, 10600], scale: 1 },
  { id: 'abyss-drifting-comet', kind: 'comet', regionId: 'abismo-profundo', position: [1800, -600, 13700], scale: 1.3 },
  { id: 'aurora-ice-comet', kind: 'comet', regionId: 'veu-aurora', position: [5200, 950, 7400], scale: 1.15 },
  { id: 'ice-sea-frozen-giant', kind: 'stellar-system', regionId: 'mar-de-gelo', position: [4600, -200, 10800], scale: 1.2 },
  { id: 'crimson-heart-remnant', kind: 'supernova-remnant', regionId: 'coracao-rubro', position: [-4600, 900, 11600], scale: 1.25 },
  { id: 'lost-frontier-galaxy', kind: 'distant-galaxy', regionId: 'fronteira-perdida', position: [-1400, -300, 17300], scale: 1.1 },
] as const;
