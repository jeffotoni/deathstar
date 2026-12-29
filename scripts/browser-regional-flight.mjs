import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';

// V6.1.4.10.1 evidence: this route uses only the public mission controls. It does
// not write player coordinates, call Universe Lab, or change the region.
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--no-first-run', '--enable-webgl', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const baseUrl = process.env.SMOKE_URL ?? 'http://127.0.0.1:5173';
const errors = [];
page.on('pageerror', error => errors.push(error.message));
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
await page.route('**/src/main.ts*', async route => {
  const response = await route.fetch();
  const source = (await response.text()).replace('new Game(engine, canvas, backend);', 'window.__stellarSmokeBackend = backend; window.__stellarSmokeGame = new Game(engine, canvas, backend);');
  await route.fulfill({ response, body: source });
});

const snapshot = () => page.evaluate(() => {
  const game = window.__stellarSmokeGame;
  const region = game.world.getSpaceRegion(game.player.position);
  return {
    actualTime: game.actualTime,
    position: game.player.position.asArray(),
    speed: game.player.speed,
    forward: game.player.forward.asArray(),
    region: region.id,
    visited: region.visitedRegions,
    fps: game.engine.getFps(),
    frameMs: game.engine.getDeltaTime(),
    meshes: game.scene.getActiveMeshes().length,
    lifecycle: game.world.debugRegionSnapshot(game.player.position).lifecycle,
  };
});

async function waitForRegion(id, timeoutMs = 150000) {
  const started = Date.now();
  let polls = 0;
  while (Date.now() - started < timeoutMs) {
    const current = await snapshot();
    if (current.region === id) return current;
    if (++polls % 5 === 0) console.log(`ROUTE waiting=${id}`, JSON.stringify(current));
    await page.waitForTimeout(2000);
  }
  throw new Error(`normal-flight route did not reach ${id} within ${timeoutMs}ms`);
}

try {
  await page.goto(`${baseUrl}/?renderer=webgl&debug`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'START MISSION' }).waitFor({ timeout: 30000 });
  await page.waitForFunction(() => Boolean(window.__stellarSmokeGame), undefined, { timeout: 30000 });
  const build = await page.evaluate(() => window.__STELLAR_ABYSS_RENDER_DIAGNOSTICS__?.build);
  assert.equal(build, 'V6.1.4.10.1', `active build is V6.1.4.10.1, got ${build}`);
  await page.getByRole('button', { name: 'START MISSION' }).click();
  await page.locator('#hud').waitFor({ state: 'visible', timeout: 60000 });
  await page.keyboard.press('v');
  await page.keyboard.down('w');
  console.log('ROUTE started', JSON.stringify(await snapshot()));

  const evidence = [];
  const route = ['limiar', 'pilares-cosmicos', 'forja-estelar', 'abismo-profundo', 'fronteira-perdida', 'coracao-rubro', 'mar-de-gelo', 'veu-aurora'];
  const centers = {
    'limiar': [0, 0, 2500], 'pilares-cosmicos': [0, 300, 6500], 'forja-estelar': [-500, -250, 10000],
    'abismo-profundo': [800, 150, 14000], 'fronteira-perdida': [-900, -700, 16600],
    'coracao-rubro': [-3900, 700, 11200], 'mar-de-gelo': [3900, -700, 10500], 'veu-aurora': [4300, 650, 7200],
  };
  for (const id of route.slice(1)) {
    // Steer toward the next catalog center using only the normal arrow and W
    // controls. This is closed-loop input, not a position or velocity write.
    const started = Date.now();
    while ((await snapshot()).region !== id && Date.now() - started < 180000) {
      const steer = await page.evaluate(target => {
        const game = window.__stellarSmokeGame;
        const p = game.player.position.asArray(); const delta = target.map((value, index) => value - p[index]);
        const length = Math.hypot(...delta) || 1; const to = delta.map(value => value / length);
        const dot = (a, b) => a.x * b[0] + a.y * b[1] + a.z * b[2];
        return { yaw: dot(game.player.right, to), pitch: dot(game.player.up, to), ahead: dot(game.player.forward, to) };
      }, centers[id]);
      if (Math.abs(steer.yaw) > .08) await page.keyboard.down(steer.yaw > 0 ? 'ArrowRight' : 'ArrowLeft'); else { await page.keyboard.up('ArrowRight'); await page.keyboard.up('ArrowLeft'); }
      if (Math.abs(steer.pitch) > .08) await page.keyboard.down(steer.pitch > 0 ? 'ArrowDown' : 'ArrowUp'); else { await page.keyboard.up('ArrowDown'); await page.keyboard.up('ArrowUp'); }
      await page.waitForTimeout(250);
    }
    await page.keyboard.up('ArrowRight'); await page.keyboard.up('ArrowLeft'); await page.keyboard.up('ArrowUp'); await page.keyboard.up('ArrowDown');
    const current = await waitForRegion(id);
    const path = `/private/tmp/stellar-v6144-flight-${id}.png`;
    await page.screenshot({ path });
    evidence.push({ ...current, screenshot: path });
  }

  // Return to Limiar by steering toward its world anchor under normal thrust.
  const returnStarted = Date.now();
  while ((await snapshot()).region !== 'limiar' && Date.now() - returnStarted < 240000) {
    const steer = await page.evaluate(target => {
      const game = window.__stellarSmokeGame; const p = game.player.position.asArray(); const delta = target.map((value, index) => value - p[index]);
      const length = Math.hypot(...delta) || 1; const to = delta.map(value => value / length);
      const dot = (a, b) => a.x * b[0] + a.y * b[1] + a.z * b[2];
      return { yaw: dot(game.player.right, to), pitch: dot(game.player.up, to) };
    }, centers.limiar);
    if (Math.abs(steer.yaw) > .08) await page.keyboard.down(steer.yaw > 0 ? 'ArrowRight' : 'ArrowLeft'); else { await page.keyboard.up('ArrowRight'); await page.keyboard.up('ArrowLeft'); }
    if (Math.abs(steer.pitch) > .08) await page.keyboard.down(steer.pitch > 0 ? 'ArrowDown' : 'ArrowUp'); else { await page.keyboard.up('ArrowDown'); await page.keyboard.up('ArrowUp'); }
    await page.waitForTimeout(250);
  }
  await page.keyboard.up('ArrowRight'); await page.keyboard.up('ArrowLeft'); await page.keyboard.up('ArrowUp'); await page.keyboard.up('ArrowDown');
  const returnSnapshot = await waitForRegion('limiar', 180000);
  const returnPath = '/private/tmp/stellar-v6144-flight-return-limiar.png';
  await page.screenshot({ path: returnPath });
  evidence.push({ ...returnSnapshot, screenshot: returnPath });
  await page.keyboard.up('w');

  assert.deepEqual(errors, [], `normal-flight route has no browser errors: ${JSON.stringify(errors)}`);
  console.log(JSON.stringify({ build, evidence, errors }, null, 2));
} finally {
  await browser.close();
}
