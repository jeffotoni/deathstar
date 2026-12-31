/** Local-file Chromium benchmark. No server, external telemetry or gameplay mutation.
 * BUILD_DIR, LITE_CASES (JSON), LITE_SECONDS, LITE_OUT configure reproducible runs.
 * Frame measurements are desktop GPU emulation, never physical mobile results. */
import { chromium } from '@playwright/test';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
const settings = process.argv[2] ? JSON.parse(await readFile(process.argv[2], 'utf8')) : {};
const build = path.resolve(settings.build || process.env.BUILD_DIR || 'dist-local');
const out = settings.out || process.env.LITE_OUT || 'artifacts/mobile-lite/current';
const seconds = Number(settings.seconds || process.env.LITE_SECONDS || 20);
const cases = settings.cases || JSON.parse(process.env.LITE_CASES || '[{"name":"mobile","query":"quality=mobile-lite"}]');
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
// Monotonic elapsed times remain valid across OS clock/time-zone corrections.
const reports = [];
try {
 for (const spec of cases) {
  const caseBuild = path.resolve(spec.build || build);
  const width = spec.width || 390, height = spec.height || 844;
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: spec.dpr || 2, isMobile: !spec.desktop, hasTouch: spec.hasTouch ?? !spec.desktop, ...(spec.userAgent ? { userAgent: spec.userAgent } : {}) });
  const page = await context.newPage(), errors = [], files = new Map();
  page.setDefaultTimeout(30000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.addInitScript(() => { let seed = 8128; Math.random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296); });
  await page.route('http://127.0.0.1:5176/**', async route => {
   const p = decodeURIComponent(new URL(route.request().url()).pathname);
   try { let body = await readFile(path.resolve(caseBuild, '.' + (p === '/' ? '/index.html' : p))); files.set(p, body.length);
    if (spec.resourceProbe && /\/assets\/index-.*\.js$/.test(p)) {
     const source = body.toString();
     if (source.includes('stellar:gameConstructed')) {
      // Test-only reference, following the existing rupture validation harness.
      // No debug global or scenario mutation is shipped in the game build.
      const pattern = /new ([\w$]+)\(([\w$]+),([\w$]+),([\w$]+)\)(?=,[^;]{0,100}performance.mark\("stellar:gameConstructed"\))/;
      if (!pattern.test(source)) throw new Error('Cannot locate Game for controlled resource probe');
      body = Buffer.from(source.replace(pattern, '(window.__liteProbeGame=new $1($2,$3,$4))'));
     }
    }
    await route.fulfill({ body, contentType: ({ '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp3': 'audio/mpeg' })[path.extname(p)] || 'text/html' });
   } catch { errors.push(`Missing ${p}`); await route.fulfill({ status: 404 }); }
  });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.start');
  const started = performance.now();
  const report = { name: spec.name, spec, build: caseBuild, environment: 'macOS Chromium headless; desktop GPU; mobile viewport emulation; local file interception; seeded random', errors };
  try {
   await page.goto(`http://127.0.0.1:5176/?renderer=${spec.renderer || 'webgl'}&perf&debug&${spec.weaponTest === false ? '' : 'weaponTest=1&'}${spec.query || ''}`);
   await page.waitForSelector('#start', { timeout: 90000 });
   report.menuWallMs = Math.round(performance.now() - started);
   if ((spec.renderer || 'webgl') === 'webgl') {
    report.adapter = await page.evaluate(() => {
     const gl = document.querySelector('#game').getContext('webgl2');
     const info = gl?.getExtension('WEBGL_debug_renderer_info');
     return info ? { vendor: gl.getParameter(info.UNMASKED_VENDOR_WEBGL), renderer: gl.getParameter(info.UNMASKED_RENDERER_WEBGL) } : null;
    });
   }
   const { profile } = await cdp.send('Profiler.stop');
   const nodes = new Map(profile.nodes.map(n => [n.id, n])), times = new Map();
   for (let i = 0; i < (profile.samples || []).length; i++) { const n = nodes.get(profile.samples[i]); const key = `${n.callFrame.functionName} ${n.callFrame.url}:${n.callFrame.lineNumber}`; times.set(key, (times.get(key) || 0) + profile.timeDeltas[i] / 1000); }
   report.startupCpuSelfMs = [...times].sort((a, b) => b[1] - a[1]).slice(0, 25);
   await page.screenshot({ path: `${out}/${spec.name}-menu.png` });
   const missionStart = performance.now(); await page.locator('#start').click();
   await page.waitForFunction(() => window.__STELLAR_PERF_DIAGNOSTICS__?.snapshot().scene.state === 'playing', undefined, { timeout: 60000 });
   report.launchWallMs = Math.round(performance.now() - missionStart);
   await page.evaluate(() => window.__STELLAR_ABYSS_RENDER_LAB__.freeze());
   await page.waitForTimeout(2000);
   await page.evaluate(() => window.__STELLAR_PERF_DIAGNOSTICS__.startMeasurement());
   await page.waitForTimeout(seconds * 1000);
   report.staticRender = await page.evaluate(() => window.__STELLAR_PERF_DIAGNOSTICS__.snapshot());
   if (spec.expectedProfile && !report.staticRender.scene.qualityProfile.startsWith(spec.expectedProfile)) throw new Error(`Unexpected profile ${report.staticRender.scene.qualityProfile}`);
   await page.evaluate(() => window.__STELLAR_ABYSS_RENDER_LAB__.resume());
   await page.screenshot({ path: `${out}/${spec.name}-game.png` });
   await page.evaluate(() => window.__STELLAR_PERF_DIAGNOSTICS__.startMeasurement());
   for (const key of ['KeyA', 'KeyZ', 'KeyX']) await page.keyboard.down(key);
   await page.keyboard.press('KeyR'); await page.waitForTimeout(seconds * 1000);
   for (const key of ['KeyA', 'KeyZ', 'KeyX']) await page.keyboard.up(key);
   report.combat = await page.evaluate(() => window.__STELLAR_PERF_DIAGNOSTICS__.snapshot());
   report.resources = await page.evaluate(() => window.__STELLAR_ABYSS_RENDER_LAB__.snapshot());
   await page.screenshot({ path: `${out}/${spec.name}-combat.png` });
   if (spec.resourceProbe) {
    await page.evaluate(() => window.__STELLAR_ABYSS_RENDER_LAB__.freeze());
    report.regionalCycles = await page.evaluate(() => {
     const g = window.__liteProbeGame;
     const ids = g.world.debugRegionSnapshot(g.player.position).regions.map(region => region.id);
     const counts = () => ({ meshes: g.scene.meshes.length, nodes: g.scene.transformNodes.length, geometries: g.scene.geometries.length, materials: g.scene.materials.length, textures: g.scene.textures.length });
     for (const id of ids) g.world.disposeRegion(id);
     const initial = counts(), cycles = [];
     for (let cycle = 0; cycle < 10; cycle++) {
      for (const id of ids) g.world.ensureRegionLoaded(id);
      const loaded = counts();
      for (const id of ids) { g.world.disposeRegion(id); g.world.disposeRegion(id); }
      cycles.push({ loaded, unloaded: counts() });
     }
     return { type: 'controlled synchronous regional resource exercise; not gameplay or thermal benchmark', initial, cycles };
    });
    if (!spec.expectRegionalRetention && report.regionalCycles.cycles.some(cycle => JSON.stringify(cycle.unloaded) !== JSON.stringify(report.regionalCycles.initial))) throw new Error('Regional resource retention');
    report.overlapProbe = await page.evaluate(() => {
     const g = window.__liteProbeGame; g.effects.clear();
     const position = g.player.position.add(g.player.forward.scale(250));
     const logical = () => ({ health: { hull: g.player.health.hull, shield: g.player.health.shield }, mission: g.actualTime, position: g.player.position.asArray() });
     const before = logical();
     g.effects.cosmicDetonation(position, 'plasma', 140); g.effects.cosmicDetonation(position, 'burst', 320);
     g.effects.explosion(position); g.effects.shieldImpact(position, g.player.up);
     g.effects.update(.2);
     return { type: 'controlled overlapping visual effects in paused gameplay scene', before, after: logical(), effects: g.effects.debugSnapshot() };
    });
    await page.keyboard.press('F3'); await page.waitForTimeout(300);
    await page.screenshot({ path: `${out}/${spec.name}-overlapping-effects.png` });
    await page.evaluate(() => window.__STELLAR_PERF_DIAGNOSTICS__.startMeasurement());
    await page.waitForTimeout(5000);
    report.overlapRender = await page.evaluate(() => window.__STELLAR_PERF_DIAGNOSTICS__.snapshot());
    if (report.overlapProbe.effects.cosmicBlasts.length !== 2 || JSON.stringify(report.overlapProbe.before) !== JSON.stringify(report.overlapProbe.after)) throw new Error('Overlap probe changed logical state or omitted an effect');
    await page.evaluate(() => { window.__liteProbeGame.effects.clear(); window.__STELLAR_ABYSS_RENDER_LAB__.resume(); });
   }
   if (spec.visuals) {
    await page.keyboard.press('F3');
    await page.evaluate(() => { const lab = window.__STELLAR_ABYSS_RENDER_LAB__; lab.freeze(); lab.setShieldVisible(true); lab.previewShieldImpact(); });
    await page.waitForTimeout(200); await page.screenshot({ path: `${out}/${spec.name}-shield-sparks.png` });
    report.sparkPreview = await page.evaluate(() => window.__STELLAR_ABYSS_RENDER_LAB__.snapshot().effects);
    for (const mode of ['distant', 'intermediate', 'horizon']) {
     await page.evaluate(mode => window.__STELLAR_ABYSS_RENDER_LAB__.planetLab(true, mode), mode);
     await page.waitForTimeout(250); await page.screenshot({ path: `${out}/${spec.name}-planet-${mode}.png` });
    }
    await page.evaluate(() => { const lab = window.__STELLAR_ABYSS_RENDER_LAB__; lab.planetLab(false); lab.resume(); });
   }
   report.restarts = [];
   for (let cycle = 0; cycle < (spec.restarts || 0); cycle++) {
    if (spec.desktop) await page.keyboard.press('Escape'); else await page.locator('#touch-pause').click();
    const generation = await page.evaluate(() => window.__STELLAR_PERF_DIAGNOSTICS__.snapshot().scene.sessionGeneration);
    await page.locator('#restart-pause').click();
    await page.waitForFunction(previous => {
     const s = window.__STELLAR_PERF_DIAGNOSTICS__.snapshot().scene;
     return s.sessionGeneration > previous && s.state === 'playing';
    }, generation, { timeout: 45000 });
    await page.waitForTimeout(700);
    report.restarts.push(await page.evaluate(() => window.__STELLAR_PERF_DIAGNOSTICS__.snapshot().scene));
   }
   if (spec.orientationCycles) {
    await page.locator('#touch-pause').click();
    await page.waitForTimeout(700);
    const initial = await page.evaluate(() => window.__STELLAR_PERF_DIAGNOSTICS__.snapshot());
    report.orientations = [];
    for (let cycle = 0; cycle < spec.orientationCycles; cycle++) {
     const viewport = cycle % 2 ? { width: 390, height: 844 } : { width: 844, height: 390 };
     await page.setViewportSize(viewport); await page.waitForTimeout(800);
     const snapshot = await page.evaluate(() => window.__STELLAR_PERF_DIAGNOSTICS__.snapshot());
     if (snapshot.scene.qualityProfile !== initial.scene.qualityProfile || snapshot.scene.sessionGeneration !== initial.scene.sessionGeneration) throw new Error('Orientation recreated session/profile');
     if (Math.abs(snapshot.render.width / snapshot.render.height - viewport.width / viewport.height) > .003) throw new Error('Canvas aspect mismatch');
     for (const field of ['totalMeshes', 'materials', 'textures', 'geometries']) if (snapshot.scene[field] !== initial.scene[field]) throw new Error(`Orientation resource growth: ${field}`);
     report.orientations.push({ viewport, scene: snapshot.scene, render: snapshot.render });
    }
    await page.locator('#resume').click();
   }
   if (spec.contextLoss) {
    const supported = await page.evaluate(() => {
     const gl = document.querySelector('#game').getContext('webgl2');
     const extension = gl?.getExtension('WEBGL_lose_context');
     if (!extension) return false;
     extension.loseContext(); setTimeout(() => extension.restoreContext(), 1000); return true;
    });
    report.contextLoss = { supported, recovered: false };
    if (supported) {
     await page.waitForFunction(() => window.__STELLAR_PERF_DIAGNOSTICS__.snapshot().runtime.rendererLost === false && Boolean(document.querySelector('#runtime-recovery')), undefined, { timeout: 30000 });
     await page.locator('#runtime-recovery button').first().click();
     await page.waitForFunction(() => window.__STELLAR_PERF_DIAGNOSTICS__.snapshot().scene.state === 'playing', undefined, { timeout: 45000 });
     await page.keyboard.down('KeyZ'); await page.keyboard.down('KeyX'); await page.waitForTimeout(2000);
     await page.keyboard.up('KeyZ'); await page.keyboard.up('KeyX');
     report.contextLoss.recovered = true;
     report.contextLoss.snapshot = await page.evaluate(() => window.__STELLAR_PERF_DIAGNOSTICS__.snapshot());
     if (report.contextLoss.snapshot.scene.projectilesActive <= 0) throw new Error('Weapons did not resume after context recovery');
     await page.screenshot({ path: `${out}/${spec.name}-context-restored.png` });
    }
   }
   if (spec.soakSeconds) {
    report.soak = { requestedSeconds: spec.soakSeconds, startedAt: new Date().toISOString(), samples: [], automaticRestarts: 0 };
    const soakStart = performance.now(); let nextSampleAt = soakStart + 30000;
    await page.evaluate(() => window.__STELLAR_PERF_DIAGNOSTICS__.startMeasurement());
    for (const key of ['KeyA', 'KeyZ', 'KeyX']) await page.keyboard.down(key);
    while (performance.now() - soakStart < spec.soakSeconds * 1000) {
     await page.keyboard.press('KeyR');
     await page.waitForTimeout(Math.max(0, Math.min(1500, spec.soakSeconds * 1000 - (performance.now() - soakStart))));
     if (performance.now() < nextSampleAt && performance.now() - soakStart < spec.soakSeconds * 1000) continue;
     nextSampleAt = performance.now() + 30000;
     const snapshot = await page.evaluate(() => window.__STELLAR_PERF_DIAGNOSTICS__.snapshot());
     report.soak.samples.push({ wallSeconds: (performance.now() - soakStart) / 1000, snapshot });
     report.soak.elapsedSeconds = (performance.now() - soakStart) / 1000;
     await writeFile(`${out}/${spec.name}-latest.json`, JSON.stringify(report));
     if (snapshot.errors.length || snapshot.runtime.rendererLost || snapshot.runtime.fault) throw new Error('Runtime failure during soak; see latest checkpoint');
     if (['defeat', 'victory'].includes(snapshot.scene.state)) {
      for (const key of ['KeyA', 'KeyZ', 'KeyX']) await page.keyboard.up(key);
      await page.locator('#restart').click();
      await page.waitForFunction(() => window.__STELLAR_PERF_DIAGNOSTICS__.snapshot().scene.state === 'playing', undefined, { timeout: 45000 });
      report.soak.automaticRestarts++;
      for (const key of ['KeyA', 'KeyZ', 'KeyX']) await page.keyboard.down(key);
     }
    }
    for (const key of ['KeyA', 'KeyZ', 'KeyX']) await page.keyboard.up(key);
    report.soak.finishedAt = new Date().toISOString();
   }
   report.fileBytes = [...files.values()].reduce((a, b) => a + b, 0); report.files = Object.fromEntries(files);
  } catch (error) { errors.push(error.message); }
  if (spec.contextLoss) {
   report.expectedContextErrors = errors.filter(message => /Stellar runtime failure.*Graphics context lost/.test(message));
   report.unexpectedErrors = errors.filter(message => !report.expectedContextErrors.includes(message));
  }
  reports.push(report); await writeFile(`${out}/${spec.name}.json`, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ name: spec.name, menuMs: report.menuWallMs, frame: report.staticRender?.frameTimeMs, errors }));
  await context.close();
 }
} finally { await browser.close(); }
await writeFile(`${out}/report.json`, JSON.stringify(reports, null, 2));
if (reports.some(r => (r.unexpectedErrors || r.errors).length)) process.exitCode = 1;
