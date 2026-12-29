import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';

const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: false, args: ['--no-first-run', '--disable-crash-reporter', '--disable-gpu', '--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const baseUrl = process.env.SMOKE_URL ?? 'http://127.0.0.1:5176';
const errors = [];
page.on('pageerror', error => errors.push(error.message));
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
await page.route('**/src/main.ts*', async route => {
  const response = await route.fetch();
  const source = (await response.text()).replace('new Game(engine, canvas, backend);', 'window.__stellarSmokeBackend = backend; window.__stellarSmokeGame = new Game(engine, canvas, backend);');
  await route.fulfill({ response, body: source });
});

try {
  await page.goto(`${baseUrl}/?renderer=webgl&debug`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'START MISSION' }).waitFor({ timeout: 20000 });
  await page.waitForFunction(() => Boolean(window.__stellarSmokeGame), undefined, { timeout: 20000 });
  await page.getByRole('button', { name: 'START MISSION' }).click();
  await page.locator('#intro').waitFor({ state: 'visible', timeout: 20000 });
  await page.locator('#hud').waitFor({ state: 'visible', timeout: 60000 });
  const route = [
    ['limiar', [0, 0, 2500]],
    ['pilares-cosmicos', [0, 300, 10500]],
    ['forja-estelar', [-500, -250, 18000]],
    ['abismo-profundo', [800, 150, 28500]],
  ];
  const evidence = [];
  for (const [id, position] of route) {
    await page.evaluate(([x, y, z]) => window.__stellarSmokeGame.player.position.set(x, y, z), position);
    await page.waitForTimeout(600);
    const snapshot = await page.evaluate(() => window.__STELLAR_ABYSS_RENDER_LAB__.universeLabSnapshot());
    assert.equal(snapshot.active.id, id, `route reaches ${id}`);
    const path = `/private/tmp/stellar-v611-region-${id}.png`;
    await page.screenshot({ path });
    evidence.push({ id, path, active: snapshot.active, loaded: snapshot.regions.filter(region => region.loaded).map(region => region.id), phenomena: snapshot.phenomena.filter(item => item.regionId === id).map(item => item.kind) });
  }
  assert.deepEqual(errors, [], `region route has no browser errors: ${JSON.stringify(errors)}`);
  console.log(JSON.stringify({ build: await page.evaluate(() => window.__STELLAR_ABYSS_RENDER_DIAGNOSTICS__?.build), evidence }, null, 2));
} finally {
  await browser.close();
}
