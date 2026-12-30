import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';

const baseUrl = process.env.PERF_URL ?? 'http://127.0.0.1:5176/';
const durationMs = Number(process.env.STABILITY_DURATION_MS ?? 10 * 60 * 1000);
const intervalMs = Number(process.env.STABILITY_SAMPLE_MS ?? 30 * 1000);
const weaponTest = process.env.WEAPON_TEST === '1';
const scenario = process.env.SCENARIO ?? 'S07';
const renderer = process.env.RENDERER ?? 'webgl';
const outputDir = path.resolve(process.env.STABILITY_OUTPUT_DIR ?? 'artifacts/mobile-stability');
const query = new URLSearchParams({ renderer, perf: '' });
for (const [key, value] of new URLSearchParams(process.env.PERF_AB ?? '')) query.set(key, value);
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
  page.on('requestfailed', request => errors.push(`${request.url()}: ${request.failure()?.errorText}`));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto(`${baseUrl}?${query}`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => Boolean(document.querySelector('#start')) && Boolean(window.__STELLAR_PERF_DIAGNOSTICS__), undefined, { timeout: 60000 });
  if (process.env.LOCALE) await page.locator(`#menu [data-locale="${process.env.LOCALE}"]`).click();
  await page.evaluate(() => window.__STELLAR_PERF_DIAGNOSTICS__.startMeasurement());
  await page.locator('#start').click();
  await page.waitForFunction(() => document.querySelector('#hud')?.classList.contains('hidden') === false, undefined, { timeout: 30000 });
  await page.waitForFunction(() => window.__STELLAR_PERF_DIAGNOSTICS__.snapshot().scene.state === 'playing', undefined, { timeout: 30000 });
  await page.screenshot({ path: path.join(outputDir, `${scenario}-portrait.png`), timeout: 10000 });

  // Mobile viewport with normal keyboard actions and DOM clicks; this does not
  // certify physical multitouch. No direct mutation of simulation state.
  const keys = ({ S01: [], S02: ['KeyA'], S03: ['KeyZ'], S04: ['KeyX'], S05: [],
    S06: ['KeyX'], S07: ['KeyA', 'KeyZ', 'KeyX'], S08: ['KeyZ', 'KeyX'],
    S09: ['KeyX'], S10: ['KeyX'], S11: ['KeyZ'], S12: [], S13: ['KeyZ'],
    S14: [], S15: [], S16: [], S17: [] })[scenario];
  if (!keys) throw new Error(`Unsupported scenario: ${scenario}; S18 initialization failure requires a separate harness`);
  for (const key of keys) await page.keyboard.down(key);
  page.setDefaultTimeout(10000);

  const deadline = Date.now() + Math.max(intervalMs, durationMs);
  while (Date.now() < deadline) {
    if (['S05', 'S06', 'S07', 'S12'].includes(scenario)) await page.keyboard.press('KeyR');
    if (['S09', 'S10', 'S11', 'S12', 'S14', 'S16'].includes(scenario)) {
      await page.locator('#touch-pause').click();
      if (scenario === 'S16') { await page.locator('#pause [data-ship="joy"]').click(); await page.locator('#resume').click(); }
      else if (['S09', 'S10'].includes(scenario)) { await page.waitForTimeout(300); await page.locator('#resume').click(); }
      else {
        const previous = await page.evaluate(() => window.__STELLAR_PERF_DIAGNOSTICS__.snapshot().scene.sessionGeneration);
        await page.locator('#restart-pause').click();
        await page.waitForFunction(generation => {
          const state = window.__STELLAR_PERF_DIAGNOSTICS__.snapshot().scene;
          return state.sessionGeneration > generation && state.state === 'playing';
        }, previous, { timeout: 35000 });
      }
    }
    if (scenario === 'S15') await page.setViewportSize(samples.length % 2 ? { width: 390, height: 844 } : { width: 844, height: 390 });
    if (scenario === 'S17' && samples.length === 0) {
      await page.evaluate(() => {
        const gl = document.querySelector('#game').getContext('webgl2');
        const extension = gl?.getExtension('WEBGL_lose_context');
        if (!extension) throw new Error('WEBGL_lose_context unavailable');
        extension.loseContext(); setTimeout(() => extension.restoreContext(), 1000);
      });
      await page.waitForFunction(() => window.__STELLAR_PERF_DIAGNOSTICS__.snapshot().runtime.rendererLost === false, undefined, { timeout: 30000 });
      await page.locator('#runtime-recovery button').first().click();
      await page.waitForFunction(() => window.__STELLAR_PERF_DIAGNOSTICS__.snapshot().runtime.state === 'playing', undefined, { timeout: 35000 });
    }
    await page.waitForTimeout(Math.min(intervalMs, Math.max(100, deadline - Date.now())));
    samples.push(await page.evaluate(() => window.__STELLAR_PERF_DIAGNOSTICS__.snapshot()));
    if (scenario === 'S15') await page.screenshot({ path: path.join(outputDir, `${scenario}-${samples.length % 2 ? 'landscape' : 'portrait'}.png`), timeout: 10000 });
    await fs.writeFile(path.join(outputDir, `${scenario}-latest.json`), JSON.stringify({ scenario, weaponTest, samples, errors }));
    if (['defeat', 'victory'].includes(samples.at(-1).scene.state)) break;
  }
  await page.screenshot({ path: path.join(outputDir, `${scenario}-${(process.env.PERF_AB || 'baseline').replace(/[^a-zA-Z0-9]/g, '-')}-final.png`), timeout: 10000 });
} catch (error) {
  errors.push(error instanceof Error ? error.message : String(error));
} finally {
  if (page) {
    try {
      for (const key of ['KeyA', 'KeyZ', 'KeyX', 'KeyR']) await page.keyboard.up(key);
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
  scenario, renderer,
  ab: process.env.PERF_AB ?? '', locale: process.env.LOCALE ?? 'default',
  environment: 'Playwright Chromium mobile emulation; not a physical-device result',
  samples,
  errors,
};
const output = path.join(outputDir, `mobile-stability-${Date.now()}.json`);
await fs.writeFile(output, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ output, sampleCount: samples.length, errors }, null, 2));
if (errors.length) process.exitCode = 1;
