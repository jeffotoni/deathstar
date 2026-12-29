import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';

const output = process.env.SHIELD_OUTPUT ?? 'artifacts/shield-cinematic/after';
const base = process.env.SHIELD_URL ?? 'http://127.0.0.1:5176';
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true, args: ['--no-first-run', '--enable-webgl', '--ignore-gpu-blocklist'] });
const results = [];
try {
  for (const renderer of (process.env.SHIELD_RENDERERS ?? 'webgl,webgpu').split(',')) for (const ship of (process.env.SHIELD_SHIPS ?? 'lego,classic,joy,fran').split(',')) {
    const mobile = process.env.SHIELD_MOBILE === '1';
    const context = await browser.newContext({ viewport: mobile ? (process.env.SHIELD_PORTRAIT === '1' ? { width: 390, height: 844 } : { width: 844, height: 390 }) : { width: 1440, height: 900 },
      isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const errors = [], requests = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('response', response => { if (response.status() >= 400) requests.push({ url: response.url(), status: response.status() }); });
    const label = `${renderer}-${ship}`;
    try {
      await page.goto(`${base}/?renderer=${renderer}&debug`, { waitUntil: 'networkidle', timeout: 60000 });
      await page.waitForSelector('#start', { timeout: 20000 });
      await page.locator(`#menu [data-ship="${ship}"]`).click();
      await page.locator('#start').click();
      await page.waitForFunction(() => window.__STELLAR_ABYSS_RENDER_LAB__?.snapshot().state === 'playing', null, { timeout: 25000 });
      await page.keyboard.press('F3');
      await page.evaluate(() => window.__STELLAR_ABYSS_RENDER_LAB__.setShieldVisible(true));
      await page.waitForTimeout(700);
      const snapshots = [];
      const frameMeasurements = [];
      async function pair(background) {
        const before = await page.evaluate(() => window.__STELLAR_ABYSS_RENDER_LAB__.freeze());
        await page.evaluate(() => window.__STELLAR_ABYSS_RENDER_LAB__.setShieldVisible(true));
        await page.waitForTimeout(100);
        await page.screenshot({ path: `${output}/${label}-${background}-on.png` });
        if (process.env.SHIELD_BENCH === '1' && background === 'initial') {
          for (const visible of [true, false, true]) {
            await page.evaluate(value => window.__STELLAR_ABYSS_RENDER_LAB__.setShieldVisible(value), visible);
            const measurement = await page.evaluate(async () => {
              const frames = []; let previous;
              await new Promise(resolve => {
                const sample = now => {
                  if (previous !== undefined) frames.push(now - previous);
                  previous = now;
                  if (frames.length < 150) requestAnimationFrame(sample); else resolve();
                }; requestAnimationFrame(sample);
              });
              const values = frames.slice(30).sort((a, b) => a - b);
              const mean = values.reduce((a, b) => a + b, 0) / values.length;
              return { sampleCount: values.length, mean, p50: values[59], p95: values[113], p99: values[118], fps: 1000 / mean };
            });
            frameMeasurements.push({ visible, ...measurement });
          }
        }
        await page.evaluate(() => window.__STELLAR_ABYSS_RENDER_LAB__.setShieldVisible(false));
        await page.waitForTimeout(100);
        await page.screenshot({ path: `${output}/${label}-${background}-off.png` });
        const after = await page.evaluate(() => window.__STELLAR_ABYSS_RENDER_LAB__.snapshot());
        assert.deepEqual(before.player.position, after.player.position);
        assert.deepEqual(before.camera, after.camera);
        assert.deepEqual(before.player.health, after.player.health);
        assert.equal(after.shield.shellEnabled, false);
        snapshots.push({ background, camera: before.camera, player: before.player, shield: before.shield });
        await page.evaluate(() => { const lab = window.__STELLAR_ABYSS_RENDER_LAB__; lab.setShieldVisible(true); lab.resume(); });
      }
      await pair('initial');
      // Existing controls only: aim toward the planetary backdrop; no position/camera edits.
      await page.keyboard.down('ArrowRight');
      await page.waitForTimeout(300);
      await page.keyboard.up('ArrowRight');
      await page.keyboard.down('ArrowUp');
      await page.waitForTimeout(300);
      await page.keyboard.up('ArrowUp');
      await page.waitForTimeout(500);
      await pair('turn');
      await page.keyboard.down('z');
      await page.waitForTimeout(1500);
      // Explicit visual diagnostic: existing localized impact effect, no health change.
      await page.evaluate(() => window.__STELLAR_ABYSS_RENDER_LAB__.previewShieldImpact());
      await page.waitForTimeout(70);
      await page.evaluate(() => window.__STELLAR_ABYSS_RENDER_LAB__.freeze());
      await page.screenshot({ path: `${output}/${label}-impact-diagnostic.png` });
      await page.keyboard.up('z');
      const shield = await page.evaluate(() => window.__STELLAR_ABYSS_RENDER_LAB__.shieldSnapshot());
      const backend = await page.evaluate(() => window.__STELLAR_ABYSS_RENDER_DIAGNOSTICS__);
      assert.equal(shield.ready, true, 'shield shader compiled');
      assert.equal(shield.outlineEnabled, false);
      assert.equal(shield.surfaceCount, 1);
      assert.equal(backend.backend, renderer === 'webgl' ? 'WebGL2' : 'WebGPU');
      assert.deepEqual(errors, []);
      assert.deepEqual(requests, []);
      results.push({ label, mobileEmulated: mobile, status: 'passed', backend, snapshots, shield, frameMeasurements, errors, requests });
      console.log(`${label}: passed`);
    } catch (error) {
      results.push({ label, status: 'failed', error: String(error), errors, requests });
      console.log(`${label}: ${error}`);
    } finally { await context.close(); }
  }
} finally {
  await browser.close();
  await writeFile(`${output}/results.json`, JSON.stringify(results, null, 2));
}
if (results.some(result => result.status !== 'passed')) process.exitCode = 1;
