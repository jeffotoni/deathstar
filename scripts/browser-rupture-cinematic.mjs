import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const phase = process.env.RUPTURE_PHASE ?? 'after';
const output = `artifacts/rupture-cinematic/${phase}`;
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  args: ['--no-first-run', '--enable-webgl', '--ignore-gpu-blocklist'] });
const results = [];
try {
  for (const renderer of (process.env.RUPTURE_RENDERERS ?? 'webgl,webgpu').split(',')) for (const mobile of [false, true]) {
    const context = await browser.newContext({ viewport: mobile ? { width: 844, height: 390 } : { width: 1440, height: 900 }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1 });
    const page = await context.newPage(); const errors = [];
    const label = `${renderer}-${mobile ? 'mobile' : 'desktop'}`;
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
    // Test-only reference to the existing Game instance. No shipped global or gameplay edits.
    await page.route('**/assets/index-*.js', async route => {
      const response = await route.fetch(); let body = await response.text();
      if (body.includes('stellar:gameConstructed')) {
        const pattern = /new ([\w$]+)\(([\w$]+),([\w$]+),([\w$]+)\)(?=,[^;]{0,100}performance.mark\("stellar:gameConstructed"\))/;
        assert.ok(pattern.test(body), 'locate the existing Game constructor in the production entry');
        body = body.replace(pattern, '(window.__ruptureGame=new $1($2,$3,$4))');
      }
      await route.fulfill({ response, body });
    });
    try {
      await page.goto(`http://127.0.0.1:5176/?renderer=${renderer}&debug&weaponTest=1`, { waitUntil: 'networkidle', timeout: 60000 });
      await page.locator('#start').click();
      await page.waitForFunction(() => window.__ruptureGame?.state === 'playing', null, { timeout: 30000 });
      await page.keyboard.press('F3');
      await page.evaluate(() => window.__STELLAR_ABYSS_RENDER_LAB__.freeze());
      const captures = [];
      for (const distance of [150, 650, 1400]) {
        await page.evaluate(distance => {
          const g = window.__ruptureGame; g.effects.update(3);
          g.effects.cosmicDetonation(g.player.position.add(g.player.forward.scale(distance)), 'burst', 320);
        }, distance);
        let previous = 0;
        for (const elapsed of [.02, .08, .38, .88]) {
          const snapshot = await page.evaluate(dt => { const g = window.__ruptureGame; g.effects.update(dt); return g.effects.debugSnapshot().cosmicBlasts; }, elapsed - previous);
          previous = elapsed;
          if (phase === 'after') {
            assert.equal(snapshot.length, 1);
            assert.equal(snapshot[0].ringCount, 0);
            assert.equal(snapshot[0].shellEnabled, true);
            assert.equal(snapshot[0].phase, elapsed < .055 ? 'concentration' : elapsed < .14 ? 'rupture' : elapsed < .76 ? 'shockwave' : 'dissipation');
            assert.ok(Math.abs(snapshot[0].shellScale[0] - 320 * Math.min(1, elapsed / .76)) < .001);
          }
          await page.waitForTimeout(60);
          const file = `${output}/${label}-${distance}m-${elapsed}s.png`;
          await page.screenshot({ path: file });
          captures.push({ distance, elapsed, snapshot, file, type: 'controlled visual diagnostic in gameplay scene' });
        }
      }
      const metrics = [];
      for (const enabled of [false, true]) {
        metrics.push(await page.evaluate(async enabled => {
          const g = window.__ruptureGame; g.effects.update(4);
          const position = g.player.position.add(g.player.forward.scale(650));
          const samples = []; let last; let age = 2;
          await new Promise(resolve => {
            const measure = time => {
              const dt = last === undefined ? 0 : (time - last) / 1000; last = time;
              age += dt;
              if (enabled && age >= 1.5) { age = 0; g.effects.cosmicDetonation(position, 'burst', 320); }
              g.effects.update(Math.min(dt, .1)); samples.push(dt * 1000);
              if (samples.length < 330) requestAnimationFrame(measure); else resolve();
            }; requestAnimationFrame(measure);
          });
          const values = samples.slice(30).sort((a, b) => a - b); const mean = values.reduce((a, b) => a + b) / values.length;
          const active = g.scene.getActiveMeshes(); let triangles = 0;
          for (let i = 0; i < active.length; i++) triangles += active.data[i].getTotalIndices() / 3;
          return { enabled, mean, fps: 1000 / mean, p50: values[149], p95: values[284], p99: values[296], samples: values.length,
            meshes: g.scene.meshes.length, materials: g.scene.materials.length, textures: g.scene.textures.length,
            activeMeshes: active.length, triangles, drawCallsRawCounter: g.engine._drawCalls?.current ?? null,
            width: g.engine.getRenderWidth(), height: g.engine.getRenderHeight(), type: 'frozen gameplay scene, repeated visual effect only' };
        }, enabled));
      }
      const backend = await page.evaluate(() => window.__STELLAR_ABYSS_RENDER_DIAGNOSTICS__);
      assert.equal(backend.backend, renderer === 'webgl' ? 'WebGL2' : 'WebGPU');
      assert.deepEqual(errors, []);
      results.push({ label, status: 'passed', captures, metrics, backend, errors });
      console.log(`${label}: passed`);
    } catch (error) { results.push({ label, status: 'failed', error: String(error), errors }); console.log(`${label}: ${error}`); }
    finally { await context.close(); }
  }
} finally { await browser.close(); await writeFile(`${output}/diagnostics.json`, JSON.stringify(results, null, 2)); }
if (results.some(result => result.status !== 'passed')) process.exitCode = 1;
