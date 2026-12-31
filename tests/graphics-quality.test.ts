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

import { selectsMobileRenderer, renderRatioBounds, RenderRatioController } from '../src/core/GraphicsQuality';

test('render policy distinguishes touch laptops from mobile without viewport heuristics', () => {
  const phone = { touchPoints: 5, coarsePointer: true, hover: false, mobilePlatform: true };
  assert.equal(selectsMobileRenderer(phone), true);
  assert.equal(selectsMobileRenderer({ ...phone, coarsePointer: false, hover: true }), false);
  assert.equal(selectsMobileRenderer({ ...phone, mobilePlatform: false }), false);
  assert.equal(resolveGraphicsQuality('', undefined, phone).profile, 'mobile-lite');
  assert.equal(resolveGraphicsQuality('?quality=desktop-high', undefined, phone).profile, 'desktop');
  assert.equal(resolveGraphicsQuality('?quality=mobile-lite').representation, 'hybrid-25d');
});

test('pixel budget bounds hold on high-DPR portrait, landscape and tablets', () => {
  const profile = resolveGraphicsQuality('?quality=mobile-lite');
  for (const [w, h] of [[390, 844], [844, 390], [2048, 2732], [2732, 2048]]) {
    const { minimum, maximum } = renderRatioBounds(profile, w, h, 3);
    assert.ok(w * h * maximum ** 2 <= profile.pixelBudget + .001);
    assert.ok(minimum > 0 && minimum <= maximum);
  }
  assert.equal(renderRatioBounds(profile, 390, 844, 1).maximum, 1);
});

test('hysteresis needs sustained windows, recovers gradually and never exceeds budget', () => {
  const controller = new RenderRatioController();
  const window = (fps: number, ratio: number) => { for (let i = 0; i < 20; i++) ratio = controller.update(.1, fps, ratio, .8, 1.2); return ratio; };
  let ratio = 1.2;
  assert.equal(window(20, ratio), ratio);
  ratio = window(20, ratio); assert.ok(ratio < 1.2 && ratio >= .8);
  const reduced = ratio;
  for (let i = 0; i < 7; i++) assert.equal(window(60, ratio), ratio);
  ratio = window(60, ratio); assert.ok(ratio > reduced && ratio <= 1.2);
  for (let i = 0; i < 100; i++) ratio = window(60, ratio);
  assert.equal(ratio, 1.2);
  for (let i = 0; i < 100; i++) ratio = window(15, ratio);
  assert.equal(ratio, .8);
});
