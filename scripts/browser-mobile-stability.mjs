import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';

const baseUrl = process.env.PERF_URL ?? 'http://127.0.0.1:5176/';
const durationMs = Number(process.env.STABILITY_DURATION_MS ?? 10 * 60 * 1000);
const intervalMs = Number(process.env.STABILITY_SAMPLE_MS ?? 30 * 1000);
const weaponTest = process.env.WEAPON_TEST === '1';
const outputDir = path.resolve(process.env.STABILITY_OUTPUT_DIR ?? 'artifacts/mobile-stability');
const query = new URLSearchParams({ renderer: 'webgl', perf: '', perfScale: '.65', perfGlow: 'off', perfParticles: '.35', perfAtmosphere: 'simple' });
if (weaponTest) query.set('weaponTest', '1');

await fs.mkdir(outputDir, { recursive: true });
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--no-first-run', '--enable-webgl', '--ignore-gpu-blocklist'],
});

const startedAt = new Date().toISOString();
const samples = [];
const errors = [];
let page;
try {
  page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto(`${baseUrl}?${query}`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => Boolean(document.querySelector('#start')) && Boolean(window.__STELLAR_PERF_DIAGNOSTICS__), undefined, { timeout: 60000 });
  await page.evaluate(() => window.__STELLAR_PERF_DIAGNOSTICS__.startMeasurement());
  await page.locator('#start').click();
  await page.waitForFunction(() => document.querySelector('#hud')?.classList.contains('hidden') === false, undefined, { timeout: 30000 });

  // Exercise the approved touch layout without changing game state directly.
  // Pointer holds are released in finally even when the browser becomes unavailable.
  const held = [
    ['#touch-fire', 101],
    ['#touch-roll-left', 102],
  ];
  for (const [selector, pointerId] of held) {
    await page.locator(selector).dispatchEvent('pointerdown', { pointerId, pointerType: 'touch', isPrimary: pointerId === 101, buttons: 1 });
  }

  const deadline = Date.now() + Math.max(intervalMs, durationMs);
  while (Date.now() < deadline) {
    await page.waitForTimeout(Math.min(intervalMs, Math.max(100, deadline - Date.now())));
    samples.push(await page.evaluate(() => window.__STELLAR_PERF_DIAGNOSTICS__.snapshot()));
  }
} catch (error) {
  errors.push(error instanceof Error ? error.message : String(error));
} finally {
  if (page) {
    try {
      for (const [selector, pointerId] of [['#touch-fire', 101], ['#touch-roll-left', 102]]) {
        await page.locator(selector).dispatchEvent('pointerup', { pointerId, pointerType: 'touch', isPrimary: pointerId === 101, buttons: 0 });
      }
    } catch { /* Page may have crashed; the samples collected so far remain useful. */ }
  }
  await browser.close();
}

const report = {
  build: 'V6.1.4.18',
  startedAt,
  finishedAt: new Date().toISOString(),
  baseUrl,
  durationMs,
  intervalMs,
  weaponTest,
  environment: 'Playwright Chromium mobile emulation; not a physical-device result',
  samples,
  errors,
};
const output = path.join(outputDir, `mobile-stability-${Date.now()}.json`);
await fs.writeFile(output, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ output, sampleCount: samples.length, errors }, null, 2));
