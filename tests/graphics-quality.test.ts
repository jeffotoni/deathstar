import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveGraphicsQuality } from '../src/core/GraphicsQuality';

test('desktop quality keeps the approved full-quality policy', () => {
  const profile = resolveGraphicsQuality('');
  assert.equal(profile.profile, 'desktop');
  assert.equal(profile.mobile, false);
  assert.equal(profile.pixelBudget, Number.POSITIVE_INFINITY);
  assert.equal(profile.particleScale, 1);
});

test('mobile profiles have bounded visual budgets and preserve a full simulation contract', () => {
  const low = resolveGraphicsQuality('?quality=mobile-low');
  const balanced = resolveGraphicsQuality('?quality=mobile-balanced');
  assert.equal(low.mobile, true);
  assert.ok(low.pixelBudget < balanced.pixelBudget);
  assert.ok(low.minRenderRatio > 0 && low.maxRenderRatio > low.minRenderRatio);
  assert.ok(low.particleScale < 1);
  assert.equal(resolveGraphicsQuality('?quality=mobile-low').simpleAtmosphere, true);
});

test('unknown quality values do not replace the default profile', () => {
  assert.equal(resolveGraphicsQuality('?quality=not-a-profile').profile, 'desktop');
});
