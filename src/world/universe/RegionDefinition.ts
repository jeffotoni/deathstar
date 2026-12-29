export type UniverseCoordinates = readonly [number, number, number];

export type SpaceRegionId =
  | 'limiar'
  | 'pilares-cosmicos'
  | 'forja-estelar'
  | 'abismo-profundo'
  | 'veu-aurora'
  | 'mar-de-gelo'
  | 'coracao-rubro'
  | 'fronteira-perdida';

export type RegionVisualProfile = 'threshold' | 'dust-pillars' | 'star-forge' | 'deep-abyss' | 'aurora-veil' | 'ice-sea' | 'crimson-heart' | 'lost-frontier';

export interface RegionDefinition {
  readonly id: SpaceRegionId;
  readonly name: string;
  readonly seed: number;
  readonly center: UniverseCoordinates;
  readonly activationRadius: number;
  readonly preloadRadius: number;
  readonly unloadRadius: number;
  readonly palette: readonly [string, string, string];
  readonly neighbors: readonly SpaceRegionId[];
  readonly visualProfile: RegionVisualProfile;
  readonly visualBudget: { readonly maxMeshes: number; readonly maxTransparentLayers: number };
}

export type SectorState = 'UNLOADED' | 'PREPARING' | 'READY' | 'ACTIVE' | 'COOLDOWN';

export interface RegionLifecycleSnapshot {
  readonly id: SpaceRegionId;
  readonly state: SectorState;
  readonly distance: number;
  readonly loaded: boolean;
}
