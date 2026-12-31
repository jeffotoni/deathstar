import type { AbstractEngine } from '@babylonjs/core';

export type GraphicsQualityProfile = 'desktop' | 'mobile-lite' | 'mobile-ultra-light' | 'mobile-low' | 'mobile-balanced' | 'mobile-high';

export interface GraphicsQualitySettings {
  profile: GraphicsQualityProfile;
  /** Presentation only. No simulation settings belong here. */
  representation: 'full-3d' | 'hybrid-25d';
  mobile: boolean;
  pixelBudget: number;
  minRenderRatio: number;
  maxRenderRatio: number;
  glowRatio: number;
  glowKernel: number;
  glowIntensity: number;
  particleScale: number;
  simpleAtmosphere: boolean;
}

export function isTouchDevice() {
  return typeof navigator !== 'undefined' && typeof window !== 'undefined' && (
    navigator.maxTouchPoints > 0 || 'ontouchstart' in window || matchMedia('(pointer: coarse)').matches
  );
}

export interface RenderDeviceEvidence {
  touchPoints: number;
  coarsePointer: boolean;
  hover: boolean;
  mobilePlatform: boolean;
}

/** A touch-capable laptop with a precise pointer remains on desktop quality.
 * Screen orientation and viewport dimensions deliberately do not select profiles. */
export function selectsMobileRenderer(device: RenderDeviceEvidence) {
  return device.touchPoints > 0 && device.coarsePointer && !device.hover && device.mobilePlatform;
}

function deviceEvidence(): RenderDeviceEvidence {
  if (typeof navigator === 'undefined' || typeof matchMedia === 'undefined') {
    return { touchPoints: 0, coarsePointer: false, hover: false, mobilePlatform: false };
  }
  return {
    touchPoints: navigator.maxTouchPoints,
    coarsePointer: matchMedia('(pointer: coarse)').matches,
    hover: matchMedia('(hover: hover)').matches,
    mobilePlatform: /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
      || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
  };
}

function profileFromQuery(search: string): GraphicsQualityProfile | undefined {
  const value = new URLSearchParams(search).get('quality')?.toLowerCase();
  if (value === 'desktop-high') return 'desktop';
  if (value === 'mobile-lite') return 'mobile-lite';
  if (value === 'desktop' || value === 'mobile-ultra-light' || value === 'mobile-low' || value === 'mobile-balanced' || value === 'mobile-high') return value;
  return undefined;
}

/**
 * Centralized visual policy. It only affects presentation cost; simulation,
 * collision and weapon rules remain outside this contract.
 */
export function resolveGraphicsQuality(search = typeof location === 'undefined' ? '' : location.search, engine?: AbstractEngine, device = deviceEvidence()): GraphicsQualitySettings {
  const touch = selectsMobileRenderer(device);
  const requested = profileFromQuery(search);
  const profile = requested ?? (touch ? 'mobile-lite' : 'desktop');
  if (profile === 'desktop' || !touch && !requested) {
    return { profile: 'desktop', representation: 'full-3d', mobile: false, pixelBudget: Number.POSITIVE_INFINITY, minRenderRatio: 1, maxRenderRatio: 2, glowRatio: .45, glowKernel: 32, glowIntensity: .55, particleScale: 1, simpleAtmosphere: false };
  }
  const caps = engine?.getCaps?.() as unknown as Record<string, unknown> | undefined;
  const renderer = `${caps?.renderer ?? ''} ${caps?.vendor ?? ''}`.toLowerCase();
  const conservativeGpu = renderer.includes('mali') || renderer.includes('adreno 3') || renderer.includes('powervr');
  const table: Record<Exclude<GraphicsQualityProfile, 'desktop'>, Omit<GraphicsQualitySettings, 'profile' | 'mobile' | 'representation'>> = {
    'mobile-lite': { minRenderRatio: .88, maxRenderRatio: 1.65, pixelBudget: 750_000, glowRatio: .22, glowKernel: 12, glowIntensity: .34, particleScale: .8, simpleAtmosphere: false },
    'mobile-ultra-light': { minRenderRatio: .78, maxRenderRatio: 1.25, pixelBudget: 350_000, glowRatio: .16, glowKernel: 8, glowIntensity: .26, particleScale: .45, simpleAtmosphere: true },
    'mobile-low': { minRenderRatio: .82, maxRenderRatio: 1.45, pixelBudget: 500_000, glowRatio: .19, glowKernel: 8, glowIntensity: .30, particleScale: .65, simpleAtmosphere: true },
    'mobile-balanced': { minRenderRatio: .88, maxRenderRatio: conservativeGpu ? 1.35 : 1.65, pixelBudget: conservativeGpu ? 600_000 : 750_000, glowRatio: .22, glowKernel: 12, glowIntensity: .34, particleScale: .8, simpleAtmosphere: false },
    'mobile-high': { minRenderRatio: .92, maxRenderRatio: 1.9, pixelBudget: 1_000_000, glowRatio: .26, glowKernel: 16, glowIntensity: .38, particleScale: .9, simpleAtmosphere: false },
  };
  return { profile, representation: profile === 'mobile-lite' ? 'hybrid-25d' : 'full-3d', mobile: true, ...table[profile as Exclude<GraphicsQualityProfile, 'desktop'>] };
}

/** Enforce the pixel budget even on large tablets and after quality recovery. */
export function renderRatioBounds(profile: GraphicsQualitySettings, width: number, height: number, dpr: number) {
  const maximum = Math.min(profile.maxRenderRatio, Math.max(1, dpr),
    Math.sqrt(profile.pixelBudget / (Math.max(1, width) * Math.max(1, height))));
  return { minimum: Math.min(profile.minRenderRatio, maximum), maximum };
}

/** Pure hysteresis controller; rendering resizes only at window boundaries. */
export class RenderRatioController {
  private elapsed = 0;
  private slow = 0;
  private fast = 0;
  update(dt: number, fps: number, current: number, minimum: number, maximum: number) {
    this.elapsed += Math.min(Math.max(0, dt), .1);
    if (this.elapsed < 2) return current;
    this.elapsed = 0;
    if (fps > 0 && fps < 29) { this.slow++; this.fast = 0; }
    else if (fps >= 38) { this.fast++; this.slow = 0; }
    else { this.slow = 0; this.fast = 0; }
    if (this.slow >= 2) { this.slow = 0; return Math.max(minimum, Math.min(maximum, current / 1.12)); }
    if (this.fast >= 8) { this.fast = 0; return Math.min(maximum, Math.max(minimum, current * 1.06)); }
    return current;
  }
}

/** Central resource variants. Original assets and all logical capacities survive. */
export function visualResources(quality: GraphicsQualitySettings) {
  const lite = quality.representation === 'hybrid-25d';
  return Object.freeze({
    projectileInstances: lite,
    sparkBillboards: lite,
    surfaceWidth: lite ? 512 : 1024,
    surfaceHeight: lite ? 256 : 512,
    asteroidSegments: lite ? 12 : 24,
    meteoriteSegments: lite ? 8 : 16,
    planetSegments: (original: number) => lite ? Math.min(original, 32) : original,
  });
}
