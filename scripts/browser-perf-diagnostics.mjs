import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const url = process.env.PERF_URL ?? 'http://127.0.0.1:5180/';
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--no-first-run', '--enable-webgl', '--ignore-gpu-blocklist'],
});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto(`${url}?renderer=webgl&perf&perfScale=.65&perfGlow=off&perfParticles=.35&perfAtmosphere=simple`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => Boolean(document.querySelector('#start')) && Boolean(window.__STELLAR_PERF_DIAGNOSTICS__), undefined, { timeout: 60000 });
  await page.waitForTimeout(1200);
  const snapshot = await page.evaluate(() => window.__STELLAR_PERF_DIAGNOSTICS__.snapshot());
  assert.equal(snapshot.build, 'V6.1.4.18');
  assert.equal(snapshot.options.resolutionScale, .65);
  assert.equal(snapshot.options.glow, false);
  assert.equal(snapshot.options.particleScale, .35);
  assert.equal(snapshot.options.simpleAtmosphere, true);
  assert.ok(snapshot.sampleCount > 0);
  console.log(JSON.stringify({ snapshot, errors }, null, 2));
  assert.deepEqual(errors, [], 'production diagnostic page has no browser errors');
} finally {
  await browser.close();
}
