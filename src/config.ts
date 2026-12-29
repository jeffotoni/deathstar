/** Visible only through debug diagnostics so screenshots can be tied to a build. */
export const BUILD_ID = 'V6.1.4.18';

export interface WeaponHardpointDefinition {
  readonly id: 'inner-left' | 'inner-right' | 'outer-left' | 'outer-right' | 'side-left-forward' | 'side-left-rear' | 'side-right-forward' | 'side-right-rear' | 'upper-rear-left' | 'upper-rear-right' | 'upper-forward-left' | 'upper-forward-right' | 'upper-outboard-left' | 'upper-outboard-right';
  readonly localPosition: readonly [number, number, number];
  readonly enabled: boolean;
  readonly weaponKind: 'laser';
}

export const CONFIG = {
  player: {
    hull: 100, shield: 120, minSpeed: 24, cruiseSpeed: 42, maxSpeed: 115, boostSpeed: 225,
    turnRate: 1.35,
    // Analog steering keeps full-range yaw at the original turn rate and
    // keeps pitch close to it, while lower values give fine alignment room.
    desktopYawSensitivity: 1, desktopPitchSensitivity: 0.9,
    mobileYawSensitivity: 0.95, mobilePitchSensitivity: 0.82,
    steeringDeadzone: 0.065, steeringResponseExponent: 1.55,
    desktopSteeringSmoothing: 24, mobileSteeringSmoothing: 20,
    shieldDelay: 5, shieldRegen: 10,
    hardpoints: {
      lego: [
        { id: 'inner-left', localPosition: [-1.65, .08, 2.68], enabled: true, weaponKind: 'laser' },
        { id: 'inner-right', localPosition: [1.65, .08, 2.68], enabled: true, weaponKind: 'laser' },
        { id: 'outer-left', localPosition: [-3.15, .08, 2.68], enabled: true, weaponKind: 'laser' },
        { id: 'outer-right', localPosition: [3.15, .08, 2.68], enabled: true, weaponKind: 'laser' },
        { id: 'side-left-forward', localPosition: [-3.45, .16, 1.55], enabled: true, weaponKind: 'laser' },
        { id: 'side-left-rear', localPosition: [-3.45, .12, .25], enabled: true, weaponKind: 'laser' },
        { id: 'side-right-forward', localPosition: [3.45, .16, 1.55], enabled: true, weaponKind: 'laser' },
        { id: 'side-right-rear', localPosition: [3.45, .12, .25], enabled: true, weaponKind: 'laser' },
        { id: 'upper-rear-left', localPosition: [-1.25, .78, -.35], enabled: true, weaponKind: 'laser' },
        { id: 'upper-rear-right', localPosition: [1.25, .78, -.35], enabled: true, weaponKind: 'laser' },
        { id: 'upper-forward-left', localPosition: [-1.65, 2.55, 1.85], enabled: true, weaponKind: 'laser' },
        { id: 'upper-forward-right', localPosition: [1.65, 2.55, 1.85], enabled: true, weaponKind: 'laser' },
        { id: 'upper-outboard-left', localPosition: [-3.05, 2.38, 1.25], enabled: true, weaponKind: 'laser' },
        { id: 'upper-outboard-right', localPosition: [3.05, 2.38, 1.25], enabled: true, weaponKind: 'laser' },
      ] as const satisfies readonly WeaponHardpointDefinition[],
      classic: [
        { id: 'inner-left', localPosition: [-1.45, -.1, 2.15], enabled: true, weaponKind: 'laser' },
        { id: 'inner-right', localPosition: [1.45, -.1, 2.15], enabled: true, weaponKind: 'laser' },
        { id: 'outer-left', localPosition: [-2.75, -.1, 2.15], enabled: true, weaponKind: 'laser' },
        { id: 'outer-right', localPosition: [2.75, -.1, 2.15], enabled: true, weaponKind: 'laser' },
        { id: 'side-left-forward', localPosition: [-3.02, .02, 1.22], enabled: true, weaponKind: 'laser' },
        { id: 'side-left-rear', localPosition: [-3.02, .02, .08], enabled: true, weaponKind: 'laser' },
        { id: 'side-right-forward', localPosition: [3.02, .02, 1.22], enabled: true, weaponKind: 'laser' },
        { id: 'side-right-rear', localPosition: [3.02, .02, .08], enabled: true, weaponKind: 'laser' },
        { id: 'upper-rear-left', localPosition: [-1.1, .62, -.32], enabled: true, weaponKind: 'laser' },
        { id: 'upper-rear-right', localPosition: [1.1, .62, -.32], enabled: true, weaponKind: 'laser' },
        { id: 'upper-forward-left', localPosition: [-1.4, 2.2, 1.6], enabled: true, weaponKind: 'laser' },
        { id: 'upper-forward-right', localPosition: [1.4, 2.2, 1.6], enabled: true, weaponKind: 'laser' },
        { id: 'upper-outboard-left', localPosition: [-2.65, 2.08, 1.08], enabled: true, weaponKind: 'laser' },
        { id: 'upper-outboard-right', localPosition: [2.65, 2.08, 1.08], enabled: true, weaponKind: 'laser' },
      ] as const satisfies readonly WeaponHardpointDefinition[],
      joy: [
        { id: 'inner-left', localPosition: [-1.55, .1, 2.95], enabled: true, weaponKind: 'laser' },
        { id: 'inner-right', localPosition: [1.55, .1, 2.95], enabled: true, weaponKind: 'laser' },
        { id: 'outer-left', localPosition: [-3.45, .08, 2.35], enabled: true, weaponKind: 'laser' },
        { id: 'outer-right', localPosition: [3.45, .08, 2.35], enabled: true, weaponKind: 'laser' },
        { id: 'side-left-forward', localPosition: [-3.7, .2, 1.45], enabled: true, weaponKind: 'laser' },
        { id: 'side-left-rear', localPosition: [-3.7, .16, .05], enabled: true, weaponKind: 'laser' },
        { id: 'side-right-forward', localPosition: [3.7, .2, 1.45], enabled: true, weaponKind: 'laser' },
        { id: 'side-right-rear', localPosition: [3.7, .16, .05], enabled: true, weaponKind: 'laser' },
        { id: 'upper-rear-left', localPosition: [-1.2, .9, -.45], enabled: true, weaponKind: 'laser' },
        { id: 'upper-rear-right', localPosition: [1.2, .9, -.45], enabled: true, weaponKind: 'laser' },
        { id: 'upper-forward-left', localPosition: [-1.7, 2.45, 2.1], enabled: true, weaponKind: 'laser' },
        { id: 'upper-forward-right', localPosition: [1.7, 2.45, 2.1], enabled: true, weaponKind: 'laser' },
        { id: 'upper-outboard-left', localPosition: [-3.1, 2.28, 1.35], enabled: true, weaponKind: 'laser' },
        { id: 'upper-outboard-right', localPosition: [3.1, 2.28, 1.35], enabled: true, weaponKind: 'laser' },
      ] as const satisfies readonly WeaponHardpointDefinition[],
      fran: [
        { id: 'inner-left', localPosition: [-1.25, .04, 3.0], enabled: true, weaponKind: 'laser' },
        { id: 'inner-right', localPosition: [1.25, .04, 3.0], enabled: true, weaponKind: 'laser' },
        { id: 'outer-left', localPosition: [-2.7, .02, 2.5], enabled: true, weaponKind: 'laser' },
        { id: 'outer-right', localPosition: [2.7, .02, 2.5], enabled: true, weaponKind: 'laser' },
        { id: 'side-left-forward', localPosition: [-3.15, .08, 1.55], enabled: true, weaponKind: 'laser' },
        { id: 'side-left-rear', localPosition: [-3.15, .05, .1], enabled: true, weaponKind: 'laser' },
        { id: 'side-right-forward', localPosition: [3.15, .08, 1.55], enabled: true, weaponKind: 'laser' },
        { id: 'side-right-rear', localPosition: [3.15, .05, .1], enabled: true, weaponKind: 'laser' },
        { id: 'upper-rear-left', localPosition: [-1.05, .82, -.5], enabled: true, weaponKind: 'laser' },
        { id: 'upper-rear-right', localPosition: [1.05, .82, -.5], enabled: true, weaponKind: 'laser' },
        { id: 'upper-forward-left', localPosition: [-1.4, 2.25, 2.0], enabled: true, weaponKind: 'laser' },
        { id: 'upper-forward-right', localPosition: [1.4, 2.25, 2.0], enabled: true, weaponKind: 'laser' },
        { id: 'upper-outboard-left', localPosition: [-2.5, 2.1, 1.3], enabled: true, weaponKind: 'laser' },
        { id: 'upper-outboard-right', localPosition: [2.5, 2.1, 1.3], enabled: true, weaponKind: 'laser' },
      ] as const satisfies readonly WeaponHardpointDefinition[],
    },
  },
  weapons: {
    laserDamage: 10, laserVolleyDamage: 140, laserInterval: 0.13, laserSpeed: 640, laserLife: 5, targetRange: 1750,
    plasmaDamage: 350, plasmaSplashDamage: 280, plasmaRadius: 140, plasmaExpansionDuration: 0.58, plasmaInterval: 0.9, plasmaSpeed: 340, plasmaLife: 5.4,
    burstDamage: 700, burstSplashDamage: 560, burstRadius: 320, burstExpansionDuration: 0.76, burstInterval: 8, burstLife: 4.3,
  },
  enemies: {
    spawnDistance: 600, spawnSpread: 160, fireCharge: 0.42, projectileSpeed: 240,
    scoutDamage: 8, assaultDamage: 12, eliteDamage: 14,
    // Presentation and encounter tuning stays together so the projected size,
    // hit radius and movement window can be adjusted as one system.
    presentation: {
      scout: { visualScale: 2.4, combatRange: 280, speed: 64, orbitSide: 118, orbitHeight: 78 },
      assault: { visualScale: 1.9, combatRange: 320, speed: 54, orbitSide: 132, orbitHeight: 88 },
      elite: { visualScale: 2.2, combatRange: 360, speed: 78, orbitSide: 148, orbitHeight: 102 },
      orbitRange: 42, minPassDistance: 190, maxDistance: 2400,
    },
  },
  maxEnemies: 18,
  // 14 hardpoints × ceil(5 s / 0.13 s) = 546 active lasers at continuous fire.
  // 640 leaves 94 slots of margin while enemy/heavy pools remain isolated.
  projectilePools: { laser: 640, enemy: 96, heavy: 32 },
  maxProjectiles: 768,
  debug: typeof location !== 'undefined' && new URLSearchParams(location.search).has('debug'),
};
export const STAGES = [
  { at: 0, count: 3, interval: 22 },
  { at: 65, count: 5, interval: 24 },
  { at: 145, count: 6, interval: 27 },
  { at: 240, count: 8, interval: 28 },
  { at: 345, count: 3, interval: 38 },
  { at: 375, count: 4, interval: 36 },
] as const;
