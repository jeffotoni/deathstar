import type { PlayerShipVariant } from './PlayerShip';

/** Stable ship identities shared by menus, persistence, and the runtime. */
export const PLAYER_SHIP_VARIANTS = ['lego', 'classic', 'joy', 'fran'] as const satisfies readonly PlayerShipVariant[];

export type ShipCatalogEntry = {
  readonly id: PlayerShipVariant;
  readonly order: string;
  readonly miniature: string;
  readonly nameKey: string;
  readonly roleKey: string;
  readonly modelKey: 'player' | 'player-classic' | 'player-joy' | 'player-fran';
};

export const SHIP_CATALOG: readonly ShipCatalogEntry[] = [
  { id: 'lego', order: '01', miniature: 'arthur-comet', nameKey: 'menu.lego-name', roleKey: 'menu.lego-role', modelKey: 'player' },
  { id: 'classic', order: '02', miniature: 'gael-ray', nameKey: 'menu.classic-name', roleKey: 'menu.classic-role', modelKey: 'player-classic' },
  { id: 'joy', order: '03', miniature: 'joy', nameKey: 'menu.joy-name', roleKey: 'menu.joy-role', modelKey: 'player-joy' },
  { id: 'fran', order: '04', miniature: 'fran', nameKey: 'menu.fran-name', roleKey: 'menu.fran-role', modelKey: 'player-fran' },
];

export function shipCatalogEntry(id: PlayerShipVariant) {
  return SHIP_CATALOG.find(entry => entry.id === id) ?? SHIP_CATALOG[0];
}
