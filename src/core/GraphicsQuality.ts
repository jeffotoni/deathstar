import type { AbstractEngine } from '@babylonjs/core';

export type GraphicsQualityProfile = 'desktop' | 'mobile-ultra-light' | 'mobile-low' | 'mobile-balanced' | 'mobile-high';

export interface GraphicsQualitySettings {
  profile: GraphicsQualityProfile;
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

function profileFromQuery(search: string): GraphicsQualityProfile | undefined {
  const value = new URLSearchParams(search).get('quality')?.toLowerCase();
  if (value === 'desktop' || value === 'mobile-ultra-light' || value === 'mobile-low' || value === 'mobile-balanced' || value === 'mobile-high') return value;
  return undefined;
}

/**
 * Centralized visual policy. It only affects presentation cost; simulation,
 * collision and weapon rules remain outside this contract.
 */
export function resolveGraphicsQuality(search = typeof location === 'undefined' ? '' : location.search, engine?: AbstractEngine): GraphicsQualitySettings {
  const touch = isTouchDevice();
  const requested = profileFromQuery(search);
  const profile = requested ?? (touch ? 'mobile-balanced' : 'desktop');
  if (profile === 'desktop' || !touch && !requested) {
    return { profile: 'desktop', mobile: false, pixelBudget: Number.POSITIVE_INFINITY, minRenderRatio: 1, maxRenderRatio: 2, glowRatio: .45, glowKernel: 32, glowIntensity: .55, particleScale: 1, simpleAtmosphere: false };
  }
  const caps = engine?.getCaps?.() as unknown as Record<string, unknown> | undefined;
  const renderer = `${caps?.renderer ?? ''} ${caps?.vendor ?? ''}`.toLowerCase();
  const conservativeGpu = renderer.includes('mali') || renderer.includes('adreno 3') || renderer.includes('powervr');
  const table: Record<Exclude<GraphicsQualityProfile, 'desktop'>, Omit<GraphicsQualitySettings, 'profile' | 'mobile'>> = {
    'mobile-ultra-light': { minRenderRatio: .78, maxRenderRatio: 1.25, pixelBudget: 350_000, glowRatio: .16, glowKernel: 8, glowIntensity: .26, particleScale: .45, simpleAtmosphere: true },
    'mobile-low': { minRenderRatio: .82, maxRenderRatio: 1.45, pixelBudget: 500_000, glowRatio: .19, glowKernel: 8, glowIntensity: .30, particleScale: .65, simpleAtmosphere: true },
    'mobile-balanced': { minRenderRatio: .88, maxRenderRatio: conservativeGpu ? 1.35 : 1.65, pixelBudget: conservativeGpu ? 600_000 : 750_000, glowRatio: .22, glowKernel: 12, glowIntensity: .34, particleScale: .8, simpleAtmosphere: false },
    'mobile-high': { minRenderRatio: .92, maxRenderRatio: 1.9, pixelBudget: 1_000_000, glowRatio: .26, glowKernel: 16, glowIntensity: .38, particleScale: .9, simpleAtmosphere: false },
  };
  return { profile, mobile: true, ...table[profile as Exclude<GraphicsQualityProfile, 'desktop'>] };
}

