import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';

const baseUrl = process.env.COSMIC_WEAPONS_URL ?? 'http://127.0.0.1:5176';
const outputDir = process.env.COSMIC_WEAPONS_OUTPUT ?? '/private/tmp/stellar-cosmic-weapons';
await mkdir(outputDir, { recursive: true });
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--no-first-run', '--enable-webgl', '--ignore-gpu-blocklist'],
});

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${baseUrl}/?weaponTest=1&renderer=webgl&debug`, { waitUntil: 'networkidle', timeout: 60000 });
  await page.locator('#start').click();
  await page.waitForFunction(() => document.querySelector('#ui')?.classList.contains('in-flight'), null, { timeout: 15000 });
  await page.keyboard.press('F3'); // Keep the Render Lab API live while hiding its overlay for clean gameplay captures.
  // The normal mission spawn timer creates its first three-target formation.
  await page.waitForTimeout(7600);
  await page.waitForFunction(() => window.__STELLAR_ABYSS_RENDER_LAB__?.snapshot().state === 'playing', null, { timeout: 10000 });
  if (!await page.evaluate(() => window.__STELLAR_ABYSS_RENDER_LAB__.shieldSnapshot().visible)) await page.keyboard.press('v');
  if (process.env.RUPTURE_LAUNCH_ONLY === '1') {
    await page.keyboard.press('r');
    await page.waitForTimeout(25);
    await page.evaluate(() => window.__STELLAR_ABYSS_RENDER_LAB__.freeze());
    await page.screenshot({ path: `${outputDir}/rupture-launch-refined.png` });
    const snapshot = await page.evaluate(() => window.__STELLAR_ABYSS_RENDER_LAB__.snapshot());
    await writeFile(`${outputDir}/launch-refined.json`, JSON.stringify({ backend: await page.evaluate(() => window.__STELLAR_ABYSS_RENDER_DIAGNOSTICS__), snapshot, errors }, null, 2));
    assert.deepEqual(errors, []);
    console.log('Rupture launch capture passed');
  } else {

  const waitForDetonation = async kind => page.waitForFunction(
    weapon => (window.__STELLAR_ABYSS_RENDER_LAB__?.snapshot().effects.cosmicBlasts ?? []).some(effect => effect.kind === weapon && effect.shellScale[0] > effect.radius * 0.35),
    kind,
    { timeout: 9000 },
  );
  await page.keyboard.down('x');
  try { await waitForDetonation('plasma'); } finally { await page.keyboard.up('x'); }
  const plasma = await page.evaluate(() => window.__STELLAR_ABYSS_RENDER_LAB__.snapshot().effects.cosmicBlasts);
  const plasmaPath = `${outputDir}/plasma-cosmic-bomb-gameplay.png`;
  await page.screenshot({ path: plasmaPath });

  // Allow the next ordinary mission wave to arrive; no targets are spawned or moved by the test.
  await page.waitForTimeout(23500);
  let ruptureReady = false;
  for (let attempt = 0; attempt < 10 && !ruptureReady; attempt++) {
    assert.equal(await page.evaluate(() => window.__STELLAR_ABYSS_RENDER_LAB__.snapshot().state), 'playing', 'stop the capture if the player has been defeated');
    await page.keyboard.press('r');
    await page.screenshot({ path: `${outputDir}/rupture-launch-gameplay.png` });
    try {
      await page.waitForFunction(() => {
        const lab = window.__STELLAR_ABYSS_RENDER_LAB__;
        const burst = lab?.snapshot().effects.cosmicBlasts.find(effect => effect.kind === 'burst');
        if (burst) { lab.freeze(); return true; }
        return false;
      }, null, { timeout: 9000 });
      ruptureReady = true;
    } catch { await page.waitForTimeout(900); }
  }
  assert.ok(ruptureReady, 'a normal R press during the next mission wave produces a live rupture shockwave');
  const phaseCaptures = [];
  for (const [label, elapsed] of [['concentration', 0], ['rupture', .075], ['expansion', .38], ['dissipation', .88]]) {
    if (elapsed > 0) {
      await page.evaluate(() => window.__STELLAR_ABYSS_RENDER_LAB__.resume());
      await page.waitForFunction(time => {
        const lab = window.__STELLAR_ABYSS_RENDER_LAB__;
        const burst = lab.snapshot().effects.cosmicBlasts.find(effect => effect.kind === 'burst');
        if (burst && burst.elapsed >= time) { lab.freeze(); return true; }
        return false;
      }, elapsed, { timeout: 5000 });
    }
    const snapshot = await page.evaluate(() => window.__STELLAR_ABYSS_RENDER_LAB__.snapshot().effects.cosmicBlasts);
    const file = `${outputDir}/rupture-${label}-gameplay.png`;
    await page.screenshot({ path: file }); phaseCaptures.push({ label, snapshot, file });
  }
  const rupture = await page.evaluate(() => window.__STELLAR_ABYSS_RENDER_LAB__.snapshot().effects.cosmicBlasts);
  const rupturePath = `${outputDir}/rupture-energy-shockwave-gameplay.png`;
  await page.screenshot({ path: rupturePath });

  assert.equal(errors.length, 0, `gameplay has no uncaught page errors: ${errors.join(' | ')}`);
  assert.ok(plasma.some(effect => effect.kind === 'plasma' && effect.radius === 140), 'Plasma screenshot came from a live 140-unit gameplay detonation');
  assert.ok(rupture.some(effect => effect.kind === 'burst' && effect.radius === 320 && effect.ringCount === 0 && effect.shellEnabled), 'Rupture screenshot came from a live 320-unit continuous gameplay shockwave');
  const report = { backend: await page.evaluate(() => window.__STELLAR_ABYSS_RENDER_DIAGNOSTICS__), errors, plasma, rupture, phaseCaptures, screenshots: [plasmaPath, rupturePath] };
  await writeFile(`${outputDir}/runtime.json`, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
  }
} finally {
  await browser.close();
}
