import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';

const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--no-first-run', '--enable-webgl', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const baseUrl = process.env.SMOKE_URL ?? 'http://127.0.0.1:5173';
const errors = [];
let initialAudioStorage;
page.on('pageerror', error => errors.push(error.message));
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
await page.route('**/src/main.ts*', async route => {
  const response = await route.fetch();
  const source = (await response.text()).replace('new Game(engine, canvas, backend);', 'window.__stellarSmokeBackend = backend; window.__stellarSmokeGame = new Game(engine, canvas, backend);');
  await route.fulfill({ response, body: source });
});
try {
  await page.goto(`${baseUrl}/?renderer=webgl&debug`, { waitUntil: 'networkidle' });
  initialAudioStorage = await page.evaluate(() => localStorage.getItem('veu-audio-settings'));
  await page.getByRole('button', { name: 'START MISSION' }).waitFor({ timeout: 60000 });
  await page.waitForFunction(() => Boolean(window.__stellarSmokeGame));
  const buildDiagnostics = await page.evaluate(() => ({
    build: window.__STELLAR_ABYSS_RENDER_DIAGNOSTICS__?.build,
    space: window.__STELLAR_ABYSS_SPACE_DIAGNOSTICS__,
    artifacts: window.__STELLAR_ABYSS_VISUAL_DIAGNOSTICS__?.(),
  }));
  assert.equal(buildDiagnostics.build, 'V6.1.4.18', `debug renderer diagnostics identify the current build: ${JSON.stringify(buildDiagnostics)}`);
  assert.equal(buildDiagnostics.space?.build, 'V6.1.4.18', `space diagnostics identify the current build: ${JSON.stringify(buildDiagnostics)}`);
  assert.equal(await page.evaluate(() => typeof window.__STELLAR_ABYSS_RENDER_LAB__?.snapshot === 'function'), true, 'debug render lab is exposed only in debug mode');
  assert.ok(await page.evaluate(() => ['freeze', 'resume', 'snapshot', 'setCategory', 'select', 'capture', 'asteroidLab', 'rotateAsteroidLab', 'scaleAsteroidLab', 'shieldSnapshot', 'setShieldPreset', 'setShieldDebugMode'].every(key => typeof window.__STELLAR_ABYSS_RENDER_LAB__[key] === 'function')), 'debug render lab exposes the interactive investigation controls');
  const renderLabInitial = await page.evaluate(() => window.__STELLAR_ABYSS_RENDER_LAB__.snapshot());
    assert.equal(renderLabInitial.build, 'V6.1.4.18', 'render lab reports the active build');
  assert.equal(renderLabInitial.asteroids.families.length, 6, 'render lab exposes the six effective asteroid families');
  const moonDiagnostic = renderLabInitial.celestial.find(item => item.name === 'moon');
  assert.equal(moonDiagnostic?.roughness, 1, 'the gray moon uses a fully matte material');
  assert.equal(moonDiagnostic?.specular, '#000000', 'the gray moon has no specular highlight');
  assert.equal(buildDiagnostics.space?.panorama, 'local-equirectangular -> EquiRectangularCubeTexture', 'space diagnostics expose the cubemap conversion path');
  assert.deepEqual(buildDiagnostics.artifacts, [], `initial scene has no suspicious enabled meshes: ${JSON.stringify(buildDiagnostics.artifacts)}`);
  console.log('V61 DEBUG DIAGNOSTICS', JSON.stringify(buildDiagnostics));
  const backdrop = await page.evaluate(() => {
    const game = window.__stellarSmokeGame;
    return { backend: window.__stellarSmokeBackend, mode: game.world.menuBackgroundMode, cssBackground: getComputedStyle(document.body).backgroundImage, bodyClass: document.body.className, clear: game.scene.clearColor.asArray() };
  });
  assert.equal(backdrop.backend, 'WebGL2', 'renderer=webgl forces WebGL2');
  assert.equal(backdrop.mode, 'css', 'CSS artwork fallback is active by default');
  assert.match(backdrop.cssBackground, /stellar-menu-background\.png/, 'CSS fallback resolves the original artwork');
  assert.match(backdrop.bodyClass, /cinematic-menu-background/, 'CSS artwork is composited below the transparent canvas');
  assert.equal(backdrop.clear[3], 0, 'menu clear color is transparent in CSS background mode');
  console.log('MENU BACKDROP', JSON.stringify(backdrop));
  const livingUniverse = await page.evaluate(() => Object.fromEntries([
    'Náris', 'Khoros', 'Aurelia', 'Aurelia orbital rings', 'Náris moonlet', 'Aurelia moon', 'relay station core', 'relay station solar panel'
  ].map(name => [name, Boolean(window.__stellarSmokeGame.scene.getMeshByName(name))])));
  assert.ok(Object.values(livingUniverse).every(Boolean), `living-universe landmarks are present in the shared scene: ${JSON.stringify(livingUniverse)}`);
  console.log('LIVING UNIVERSE', JSON.stringify(livingUniverse));
  const stationLab = await page.evaluate(() => {
    const lab = window.__STELLAR_ABYSS_RENDER_LAB__;
    const baseline = lab.stationLabSnapshot();
    const active = lab.stationLab(true, 2200);
    const rotated = lab.rotateStationLab(.2, .08);
    const stopped = lab.setStationLabAnimation(false);
    const restored = lab.stationLab(false);
    return { baseline, active, rotated, stopped, restored, methods: ['stationLab', 'setStationLabDistance', 'rotateStationLab', 'setStationLabAnimation', 'setStationLabWireframe', 'stationLabSnapshot'].every(key => typeof lab[key] === 'function') };
  });
  assert.equal(stationLab.methods, true, 'debug render lab exposes station inspection controls');
  assert.ok(stationLab.active.moduleCount >= 30, `monumental station uses shared modular meshes: ${JSON.stringify(stationLab.active)}`);
  assert.ok(stationLab.active.visualDimensions.some(value => value > 900), `station has a gameplay-scale monumental dimension: ${JSON.stringify(stationLab.active.visualDimensions)}`);
  assert.equal(stationLab.stopped.animationEnabled, false, 'station lab can pause its decorative animation');
  assert.equal(stationLab.restored.active, false, 'station lab restores the normal environment state');
  console.log('V61 STATION LAB', JSON.stringify(stationLab));
  const orbitalLab = await page.evaluate(() => {
    const lab = window.__STELLAR_ABYSS_RENDER_LAB__;
    const methods = ['orbitalLab', 'setOrbitalLabDistance', 'setOrbitalLabAtmosphere', 'orbitalLabSnapshot'].every(key => typeof lab[key] === 'function');
    const deep = lab.orbitalLabSnapshot();
    const active = lab.orbitalLab(true, 5200, true);
    const approach = lab.setOrbitalLabDistance(4500);
    const noAtmosphere = lab.setOrbitalLabAtmosphere(false);
    const restored = lab.orbitalLab(false);
    return { methods, deep, active, approach, noAtmosphere, restored };
  });
  assert.equal(orbitalLab.methods, true, 'V6.1 orbital lab exposes navigation inspection controls');
  assert.ok(orbitalLab.active.navigation?.surfaceDistance > 0, `orbital lab reports surface distance: ${JSON.stringify(orbitalLab.active)}`);
  assert.equal(orbitalLab.approach.navigation?.region, 'orbital-region', 'orbital lab classifies the near-Náris band from real distance');
  assert.equal(orbitalLab.noAtmosphere.atmosphereEnabled, false, 'orbital lab can isolate Náris atmosphere');
  assert.equal(orbitalLab.restored.active, false, 'orbital lab restores the normal environment state');
  console.log('V61 ORBITAL LAB', JSON.stringify(orbitalLab));
  const hybridEnvironment = await page.evaluate(() => {
    const panorama = window.__stellarSmokeGame.scene.getMeshByName('deep space panorama');
    const naris = window.__stellarSmokeGame.scene.getMeshByName('Náris');
    const khoros = window.__stellarSmokeGame.scene.getMeshByName('Khoros');
    const vesta = window.__stellarSmokeGame.scene.getMeshByName('Vesta outer planet');
    return {
      panoramaMaterial: panorama?.material?.getClassName(),
      panoramaTexture: panorama?.material?.reflectionTexture?.url,
      panoramaTextureClass: panorama?.material?.reflectionTexture?.getClassName?.(),
      panoramaReady: panorama?.material?.reflectionTexture?.isReady(),
      narisTexture: naris?.material?.diffuseTexture?.name,
      narisReady: naris?.material?.diffuseTexture?.isReady(),
      khorosTexture: khoros?.material?.diffuseTexture?.name,
      khorosReady: khoros?.material?.diffuseTexture?.isReady(),
      vestaTexture: vesta?.material?.diffuseTexture?.name,
      vestaReady: vesta?.material?.diffuseTexture?.isReady(),
    };
  });
  assert.equal(hybridEnvironment.panoramaMaterial, 'BackgroundMaterial', 'V6.1 deep space preserves the Babylon background material');
  assert.equal(hybridEnvironment.panoramaTextureClass, 'EquiRectangularCubeTexture', 'V6.1 deep space preserves the seam-safe cubemap conversion');
  assert.match(hybridEnvironment.panoramaTexture ?? '', /deep-space-panorama\.png/, 'V6.1 deep-space panorama resolves to the local PNG asset');
  assert.equal(hybridEnvironment.panoramaReady, true, 'V6.1 deep-space panorama texture is ready');
  assert.equal(hybridEnvironment.narisTexture, 'Náris habitable organic surface', 'V6.1 preserves the generated organic Náris surface texture');
  assert.equal(hybridEnvironment.narisReady, true, 'Checkpoint B Náris albedo texture is ready');
  assert.equal(hybridEnvironment.khorosTexture, 'Khoros mineral desert surface', 'V6.1 preserves the generated mineral Khoros surface texture');
  assert.equal(hybridEnvironment.khorosReady, true, 'Checkpoint C Khoros albedo texture is ready');
  assert.equal(hybridEnvironment.vestaTexture, 'Vesta organic rocky surface', 'V6.1 preserves the generated organic Vesta surface texture');
  assert.equal(hybridEnvironment.vestaReady, true, 'Checkpoint C Vesta albedo texture is ready');
  console.log('V61 PLANET SURFACES', JSON.stringify(hybridEnvironment));
  await page.waitForTimeout(500);
  await page.screenshot({ path: '/private/tmp/stellar-v52-webgl-css-1920x1080.png' });
  const previewForwardBefore = await page.evaluate(() => window.__stellarSmokeGame.player.forward.asArray());
  await page.waitForTimeout(3500);
  const previewForwardAfter = await page.evaluate(() => window.__stellarSmokeGame.player.forward.asArray());
  const previewDot = previewForwardBefore.reduce((sum, value, index) => sum + value * previewForwardAfter[index], 0);
  assert.ok(previewDot < 0.92, `menu preview rotates continuously between captures (forward dot ${previewDot.toFixed(3)})`);
  await page.screenshot({ path: '/private/tmp/stellar-v53-menu-rotation-angle.png' });
  const buttonAlignment = await page.evaluate(() => Object.fromEntries(['.cinematic-menu__settings summary', '#menu-help'].map(selector => {
    const button = document.querySelector(selector);
    const icon = button.querySelector('.cinematic-menu__button-icon').getBoundingClientRect();
    const label = button.querySelector('.cinematic-menu__button-label').getBoundingClientRect();
    const box = button.getBoundingClientRect();
    return [selector, { buttonCenter: box.top + box.height / 2, iconCenter: icon.top + icon.height / 2, labelCenter: label.top + label.height / 2 }];
  })));
  for (const [selector, geometry] of Object.entries(buttonAlignment)) {
    assert.ok(Math.abs(geometry.iconCenter - geometry.labelCenter) < 1.5, `${selector} icon and label share a vertical centerline: ${JSON.stringify(geometry)}`);
    assert.ok(Math.abs(geometry.buttonCenter - geometry.labelCenter) < 1.5, `${selector} content stays vertically centered within the existing button: ${JSON.stringify(geometry)}`);
  }
  const startBeforeHover = await page.locator('#start').boundingBox();
  await page.screenshot({ path: '/private/tmp/stellar-v52-start-normal-1920x1080.png' });
  await page.locator('#start').hover();
  await page.waitForTimeout(180);
  const startHoverBox = await page.locator('#start').boundingBox();
  assert.ok(startBeforeHover && startHoverBox && ['x', 'y', 'width', 'height'].every(key => Math.abs(startBeforeHover[key] - startHoverBox[key]) < 0.1), 'premium start hover keeps its bounding box stable');
  assert.match(await page.locator('#start').evaluate(element => getComputedStyle(element).filter), /rgba\(255, 156, 23/, 'hover applies a visible gold outer glow following the clipped bevels');
  await page.screenshot({ path: '/private/tmp/stellar-v52-start-hover-1920x1080.png' });
  await page.mouse.move(0, 0);

  // Compare the normal desktop backend with the forced WebGL2 smoke page. A
  // loaded texture alone is insufficient: these desktop captures are reviewed.
  const defaultDesktop = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const defaultDesktopErrors = [];
  defaultDesktop.on('pageerror', error => defaultDesktopErrors.push(error.message));
  defaultDesktop.on('console', message => { if (message.type() === 'error') defaultDesktopErrors.push(message.text()); });
  await defaultDesktop.route('**/src/main.ts*', async route => {
    const response = await route.fetch();
    const source = (await response.text()).replace('new Game(engine, canvas, backend);', 'window.__stellarSmokeBackend = backend; window.__stellarSmokeGame = new Game(engine, canvas, backend);');
    await route.fulfill({ response, body: source });
  });
  await defaultDesktop.goto(`${baseUrl}/?debug`, { waitUntil: 'networkidle' });
  await defaultDesktop.waitForFunction(() => Boolean(window.__stellarSmokeGame), undefined, { timeout: 60000 });
  await defaultDesktop.waitForTimeout(500);
  const defaultDesktopRender = await defaultDesktop.evaluate(() => {
    const game = window.__stellarSmokeGame;
    const mesh = game.scene.getMeshByName('cinematic menu artwork');
    return { backend: window.__stellarSmokeBackend, mode: game.world.menuBackgroundMode, bodyClass: document.body.className, bodyBackground: getComputedStyle(document.body).backgroundImage, enabled: mesh?.isEnabled() ?? false, canvasOpacity: getComputedStyle(document.querySelector('#game')).opacity, clearAlpha: game.scene.clearColor.a, diagnostics: document.querySelector('#renderer-diagnostics').textContent };
  });
  assert.equal(defaultDesktopRender.mode, 'css', 'default renderer uses the CSS artwork fallback');
  assert.match(defaultDesktopRender.bodyBackground, /stellar-menu-background\.png/, 'CSS artwork is present in the desktop composition');
  assert.match(defaultDesktopRender.diagnostics, new RegExp(defaultDesktopRender.backend), 'debug diagnostic reports the effective backend');
  await defaultDesktop.screenshot({ path: '/private/tmp/stellar-v52-default-css-1920x1080.png' });
  await defaultDesktop.setViewportSize({ width: 1440, height: 900 });
  await defaultDesktop.waitForTimeout(250);
  await defaultDesktop.screenshot({ path: '/private/tmp/stellar-v52-default-css-1440x900.png' });
  assert.deepEqual(defaultDesktopErrors, [], 'default desktop renderer has no browser errors');
  console.log('DESKTOP DEFAULT RENDERER', JSON.stringify(defaultDesktopRender));
  await defaultDesktop.goto(`${baseUrl}/?renderer=webgpu&menuBackground=babylon&debug`, { waitUntil: 'networkidle' });
  await defaultDesktop.waitForFunction(() => Boolean(window.__stellarSmokeGame) || document.querySelector('#error-detail')?.textContent.includes('WebGPU was forced'), undefined, { timeout: 60000 });
  const forcedWebGPUStarted = await defaultDesktop.evaluate(() => Boolean(window.__stellarSmokeGame));
  if (forcedWebGPUStarted) {
    const forcedGPU = await defaultDesktop.evaluate(() => {
      const game = window.__stellarSmokeGame;
      const mesh = game?.scene.getMeshByName('cinematic menu artwork');
      return { backend: window.__stellarSmokeBackend, enabled: mesh?.isEnabled(), ready: mesh?.material?.diffuseTexture?.isReady(), diagnostic: document.querySelector('#renderer-diagnostics')?.textContent, startupError: document.querySelector('#error-detail')?.textContent };
    });
    assert.equal(forcedGPU.backend, 'WebGPU', 'renderer=webgpu forces WebGPU instead of silently falling back');
    assert.equal(forcedGPU.enabled, true, 'forced WebGPU Babylon background mesh is enabled');
    assert.equal(forcedGPU.ready, true, 'forced WebGPU Babylon background asset is ready');
    assert.match(forcedGPU.diagnostic, /MENU BACKGROUND BABYLON/, 'diagnostic shows Babylon background mode');
    await defaultDesktop.screenshot({ path: '/private/tmp/stellar-v52-webgpu-babylon-1920x1080.png' });
    console.log('WEBGPU BABYLON BACKDROP', JSON.stringify(forcedGPU));
  } else {
    const unsupported = await defaultDesktop.locator('#error-detail').textContent();
    assert.match(unsupported ?? '', /WebGPU was forced but could not be initialized/, 'forced WebGPU reports unsupported/initialization failure instead of switching backends');
    console.log('WEBGPU FORCE UNAVAILABLE', unsupported);
  }
  await defaultDesktop.close();
  const babylonDesktop = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const babylonErrors = [];
  babylonDesktop.on('pageerror', error => babylonErrors.push(error.message));
  babylonDesktop.on('console', message => { if (message.type() === 'error') babylonErrors.push(message.text()); });
  await babylonDesktop.route('**/src/main.ts*', async route => {
    const response = await route.fetch();
    const source = (await response.text()).replace('new Game(engine, canvas, backend);', 'window.__stellarSmokeBackend = backend; window.__stellarSmokeGame = new Game(engine, canvas, backend);');
    await route.fulfill({ response, body: source });
  });
  await babylonDesktop.goto(`${baseUrl}/?renderer=webgl&menuBackground=babylon&debug`, { waitUntil: 'networkidle' });
  await babylonDesktop.waitForFunction(() => Boolean(window.__stellarSmokeGame), undefined, { timeout: 60000 });
  const webglBabylon = await babylonDesktop.evaluate(() => {
    const mesh = window.__stellarSmokeGame.scene.getMeshByName('cinematic menu artwork');
    return { backend: window.__stellarSmokeBackend, enabled: mesh?.isEnabled(), ready: mesh?.material?.diffuseTexture?.isReady(), diagnostic: document.querySelector('#renderer-diagnostics').textContent };
  });
  assert.equal(webglBabylon.backend, 'WebGL2', 'WebGL2 comparison backend is active');
  assert.equal(webglBabylon.enabled, true, 'WebGL2 Babylon background mesh is enabled');
  assert.equal(webglBabylon.ready, true, 'WebGL2 Babylon background texture is ready');
  assert.match(webglBabylon.diagnostic, /MENU BACKGROUND BABYLON/, 'WebGL2 diagnostic shows Babylon background mode');
  await babylonDesktop.screenshot({ path: '/private/tmp/stellar-v52-webgl-babylon-1920x1080.png' });
  assert.deepEqual(babylonErrors, [], 'WebGL2 Babylon background comparison has no browser errors');
  console.log('WEBGL2 BABYLON BACKDROP', JSON.stringify(webglBabylon));
  await babylonDesktop.close();
  for (const variant of ['lego', 'classic', 'joy', 'fran']) {
    const card = page.locator(`#menu [data-ship="${variant}"]`);
    const boxBeforeHover = await card.boundingBox();
    await card.hover();
    await page.waitForTimeout(200);
    const boxDuringHover = await card.boundingBox();
    const hoverStyle = await card.evaluate(element => ({ transform: getComputedStyle(element).transform, rect: (() => { const r = element.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })() }));
    assert.ok(boxBeforeHover && boxDuringHover && ['x', 'y', 'width', 'height'].every(key => Math.abs(boxBeforeHover[key] - boxDuringHover[key]) < 0.1), `${variant} ship card bounding box stays invariant during hover: before=${JSON.stringify(boxBeforeHover)} during=${JSON.stringify(boxDuringHover)} style=${JSON.stringify(hoverStyle)}`);
  }
  await page.screenshot({ path: '/private/tmp/stellar-cinematic-v4-hover.png' });
  await page.locator('#menu-help').click();
  const desktopHelp = page.locator('#controls-help');
  assert.equal(await desktopHelp.isVisible(), true, 'menu HELP opens as a modal');
  const desktopHelpBox = await page.locator('.controls-help-panel').boundingBox();
  assert.ok(desktopHelpBox && Math.abs(desktopHelpBox.x + desktopHelpBox.width / 2 - 960) < 1 && Math.abs(desktopHelpBox.y + desktopHelpBox.height / 2 - 540) < 1, 'desktop HELP panel is centered in the viewport');
  const helpHeaderBoxes = await page.evaluate(() => {
    const rect = selector => { const r = document.querySelector(selector).getBoundingClientRect(); return { x: r.x, right: r.right, y: r.y, bottom: r.bottom }; };
    const localeButtons = [...document.querySelectorAll('.controls-help-locale [data-locale]')].map(button => {
      const r = button.getBoundingClientRect();
      return { text: button.textContent?.trim(), x: r.x, right: r.right, y: r.y, bottom: r.bottom, whiteSpace: getComputedStyle(button).whiteSpace, fontSize: getComputedStyle(button).fontSize };
    });
    return { title: rect('.controls-help-title-block'), toggle: rect('.controls-help-heading .help-invert-y'), close: rect('#controls-help-close'), localeButtons };
  });
  assert.ok(helpHeaderBoxes.toggle.x >= helpHeaderBoxes.title.right && helpHeaderBoxes.toggle.right <= helpHeaderBoxes.close.x, `desktop Y-axis switch sits between HELP title and close button: ${JSON.stringify(helpHeaderBoxes)}`);
  assert.equal(helpHeaderBoxes.localeButtons.length, 2, `HELP exposes two independent locale buttons: ${JSON.stringify(helpHeaderBoxes)}`);
  assert.ok(helpHeaderBoxes.localeButtons[0].right <= helpHeaderBoxes.localeButtons[1].x, `HELP locale buttons do not overlap: ${JSON.stringify(helpHeaderBoxes)}`);
  assert.ok(helpHeaderBoxes.localeButtons.every(button => button.whiteSpace === 'nowrap' && Number.parseFloat(button.fontSize) >= 12), `HELP locale labels remain readable and single-line: ${JSON.stringify(helpHeaderBoxes)}`);
  await page.screenshot({ path: '/private/tmp/stellar-v51-help-desktop-en-1920x1080.png' });
  await page.locator('.help-invert-y input').check();
  assert.equal(await page.locator('#menu [data-invert-y]').isChecked(), true, 'HELP Y-axis switch synchronizes with mission settings');
  assert.equal(await page.locator('#pause [data-invert-y]').isChecked(), true, 'HELP Y-axis switch synchronizes with pause settings');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('veu-menu-settings') ?? '{}').invertYAxis), true, 'HELP Y-axis switch persists the preference');
  await page.screenshot({ path: '/private/tmp/stellar-v51-help-desktop-switch-en.png' });
  await page.locator('.help-invert-y input').uncheck();
  assert.equal(await page.locator('#pause [data-invert-y]').isChecked(), false, 'turning off inversion synchronizes with pause settings');
  await page.locator('#controls-help-close').click();
  assert.equal(await desktopHelp.isVisible(), false, 'menu HELP closes without leaving the main menu');
  await page.locator('#menu .locale-toggle').getByRole('button', { name: 'PT-BR' }).click();
  await page.locator('#menu-help').click();
  await page.screenshot({ path: '/private/tmp/stellar-v51-help-desktop-pt-br.png' });
  await page.locator('#controls-help-close').click();
  await page.locator('#menu .locale-toggle').getByRole('button', { name: 'EN' }).click();
  const desktop1920 = await page.locator('#menu .cinematic-menu__grid').evaluate(grid => {
    const box = selector => { const r = document.querySelector(selector).getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom }; };
    return { viewport: [innerWidth, innerHeight], grid: box('#menu .cinematic-menu__grid'), left: box('#menu .cinematic-menu__hero-left'), right: box('#menu .cinematic-menu__hero-right'), preview: box('#menu .cinematic-menu__ship-preview-region'), cards: [...document.querySelectorAll('#menu .cinematic-menu__ship-selector .ship-option')].map(e => { const r=e.getBoundingClientRect(); return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom}; }) };
  });
  assert.ok(desktop1920.left.x >= 0 && desktop1920.left.right <= desktop1920.right.x + 1, '1920 desktop columns do not overlap');
  assert.ok(desktop1920.cards.length === 4 && desktop1920.cards.every(card => Math.abs(card.width - desktop1920.cards[0].width) < 1), '1920 ship cards have equal widths');
  assert.ok(desktop1920.right.right <= 1920 && desktop1920.cards.every(card => card.bottom <= 1080), '1920 menu components fit viewport');
  console.log('BOUNDS 1920x1080', JSON.stringify(desktop1920));
  assert.match(await page.locator('#menu .cinematic-menu__brand-logo').getAttribute('src'), /stellar-logo-en\.png$/, 'English cinematic logo is selected');
  assert.match(await page.locator('#menu .cinematic-menu__brand-logo').getAttribute('alt'), /Stellar Abyss.*Echoes of Exile/, 'English logo has localized alternative text');
  await page.locator('#menu .locale-toggle').getByRole('button', { name: 'PT-BR' }).click();
  assert.match(await page.locator('#start').textContent(), /INICIAR MISSÃO/, 'Portuguese locale switches in the menu');
  assert.match(await page.locator('#menu .cinematic-menu__brand-logo').getAttribute('src'), /stellar-logo-ptbr\.png$/, 'Portuguese cinematic logo is selected');
  assert.match(await page.locator('#menu .cinematic-menu__brand-logo').getAttribute('alt'), /Abismo Estelar.*Ecos do Exílio/, 'Portuguese logo has localized alternative text');
  await page.waitForTimeout(250);
  await page.screenshot({ path: '/private/tmp/stellar-cinematic-v4-1920x1080-pt-br.png' });
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'INICIAR MISSÃO' }).waitFor({ timeout: 60000 });
  assert.match(await page.locator('#start').textContent(), /INICIAR MISSÃO/, 'locale persists after reload');
  await page.locator('#menu .locale-toggle').getByRole('button', { name: 'EN' }).click();
  await page.getByRole('button', { name: 'START MISSION' }).waitFor({ timeout: 60000 });
  assert.match(await page.locator('#menu .cinematic-menu__brand-logo').getAttribute('src'), /stellar-logo-en\.png$/, 'English cinematic logo restores');
  await page.locator('#menu [data-ship="classic"]').click();
  assert.ok(await page.locator('#menu [data-ship="classic"]').evaluate(button => button.classList.contains('active')), 'classic ship can be selected');
  assert.match(await page.locator('#selected-ship-name').textContent(), /GAEL RAY/, 'classic ship details update');
  await page.screenshot({ path: '/private/tmp/stellar-menu-desktop-gael.png' });
  await page.locator('#menu [data-ship="lego"]').click();
  assert.ok(await page.locator('#menu [data-ship="lego"]').evaluate(button => button.classList.contains('active')), 'LEGO ship can be selected');
  assert.match(await page.locator('#menu [data-ship="lego"] .cinematic-menu__ship-thumbnail img').getAttribute('src'), /images\/ships\/arthur-comet\.png$/, 'Original mode keeps the existing Arthur thumbnail');
  const pickerBox = await page.locator('#menu .cinematic-menu__ship-selector').boundingBox();
  const startBox = await page.locator('#start').boundingBox();
  assert.ok(pickerBox && startBox && pickerBox.width > 0 && startBox.width > 0, 'ship selection and launch action have measurable boxes');
  await page.screenshot({ path: '/private/tmp/veu-menu.png' });
  if (await page.locator('#menu .cinematic-menu__settings').getAttribute('open') === null) await page.locator('#menu .cinematic-menu__settings summary').click();
  const settingsPanel = page.locator('#menu .cinematic-menu__settings-body');
  assert.equal(await page.locator('#menu .cinematic-menu__settings').getAttribute('open') !== null, true, 'mission settings open from the menu');
  assert.equal(await settingsPanel.isVisible(), true, 'mission settings panel is visible when opened');
  const settingsBounds = await settingsPanel.boundingBox();
  assert.ok(settingsBounds && settingsBounds.x >= 0 && settingsBounds.y >= 0 && settingsBounds.x + settingsBounds.width <= 1920 && settingsBounds.y + settingsBounds.height <= 1080, 'mission settings panel stays inside the desktop viewport');
  await page.screenshot({ path: '/private/tmp/stellar-cinematic-v3-settings-open.png' });
  assert.equal(await page.locator('#fast').isVisible(), true, 'test flight option is exposed in the settings panel');
  await page.locator('#fast').check();
  assert.equal(await page.locator('#fast').isChecked(), true, 'test flight preference can be changed through the panel');
  await page.locator('#menu [data-invert-y]').check();
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('veu-menu-settings') ?? '{}').invertYAxis), true, 'invert Y preference is persisted through mission settings');
  await page.locator('#menu [data-invert-y]').uncheck();
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('veu-menu-settings') ?? '{}').invertYAxis), false, 'invert Y preference can be restored to its default');
  await page.locator('#menu .cinematic-menu__settings summary').click();
  assert.equal(await page.locator('#menu .cinematic-menu__settings').getAttribute('open'), null, 'mission settings close from the menu');
  await page.locator('#menu .cinematic-menu__settings summary').click();
  assert.equal(await settingsPanel.isVisible(), true, 'mission settings can be reopened after closing');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(350);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'mobile menu has no horizontal overflow');
  if (await page.locator('#menu .cinematic-menu__settings').getAttribute('open') === null) await page.locator('#menu .cinematic-menu__settings summary').click();
  assert.equal(await page.locator('#menu .cinematic-menu__settings-body').isVisible(), true, 'mission settings open on mobile');
  const mobileSettingsBounds = await page.locator('#menu .cinematic-menu__settings-body').boundingBox();
  assert.ok(mobileSettingsBounds && mobileSettingsBounds.x >= 0 && mobileSettingsBounds.x + mobileSettingsBounds.width <= 390, 'mobile mission settings stay within the viewport width');
  await page.locator('#menu .cinematic-menu__settings summary').click();
  assert.equal(await page.locator('#menu .cinematic-menu__settings-body').isVisible(), false, 'mission settings close on mobile');
  const mobileCards = await page.locator('#menu .ship-option').evaluateAll(cards => cards.map(card => {
    const rect = card.getBoundingClientRect(); return { left: rect.left, right: rect.right, width: rect.width };
  }));
  assert.ok(mobileCards.every(card => card.left >= 0 && card.right <= 390 && card.width > 120), 'ship cards fit the mobile viewport');
  await page.screenshot({ path: '/private/tmp/stellar-menu-mobile-top.png' });
  await page.locator('#menu-help').click();
  const mobileHelp = await page.locator('.controls-help-panel').boundingBox();
  assert.ok(mobileHelp && mobileHelp.x >= 0 && mobileHelp.y >= 0 && mobileHelp.x + mobileHelp.width <= 390 && mobileHelp.y + mobileHelp.height <= 844, 'portrait HELP respects the viewport safe area');
  const mobileHelpHeading = await page.evaluate(() => {
    const title = document.querySelector('.controls-help-title-block').getBoundingClientRect();
    const toggle = document.querySelector('.controls-help-heading .help-invert-y').getBoundingClientRect();
    return { titleBottom: title.bottom, toggleTop: toggle.top, toggleBottom: toggle.bottom };
  });
  assert.ok(mobileHelpHeading.toggleTop >= mobileHelpHeading.titleBottom, `mobile Y-axis switch follows the HELP title: ${JSON.stringify(mobileHelpHeading)}`);
  await page.screenshot({ path: '/private/tmp/stellar-v51-help-mobile-portrait-en-390x844.png' });
  await page.locator('#controls-help-close').click();
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(350);
  const landscapeMenu = await page.locator('#menu').evaluate(menu => {
    const box = selector => { const r = menu.querySelector(selector).getBoundingClientRect(); return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; };
    return { scrollHeight: menu.scrollHeight, clientHeight: menu.clientHeight, start: box('#start'), cards: [...menu.querySelectorAll('.cinematic-menu__ship-selector .ship-option')].map(e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, right: r.right, bottom: r.bottom }; }) };
  });
  assert.ok(landscapeMenu.scrollHeight <= landscapeMenu.clientHeight + 1, 'landscape menu fits without vertical scrolling');
  assert.ok(landscapeMenu.start.y >= 0 && landscapeMenu.start.bottom <= 390 && landscapeMenu.cards.every(card => card.y >= 0 && card.bottom <= 390), 'landscape actions and selectors remain in the viewport');
  await page.screenshot({ path: '/private/tmp/stellar-menu-mobile-landscape.png' });
  await page.locator('#menu-help').click();
  const landscapeHelp = await page.locator('.controls-help-panel').boundingBox();
  assert.ok(landscapeHelp && landscapeHelp.x >= 0 && landscapeHelp.y >= 0 && landscapeHelp.x + landscapeHelp.width <= 844 && landscapeHelp.y + landscapeHelp.height <= 390, 'landscape HELP fits the compact viewport');
  await page.screenshot({ path: '/private/tmp/stellar-v51-help-mobile-landscape-en.png' });
  await page.locator('#controls-help-close').click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#start').scrollIntoViewIfNeeded();
  const mobileStart = await page.locator('#start').boundingBox();
  assert.ok(mobileStart && mobileStart.x >= 0 && mobileStart.x + mobileStart.width <= 390, 'launch action fits the mobile viewport');
  await page.screenshot({ path: '/private/tmp/stellar-menu-mobile-launch.png' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(350);
  await page.screenshot({ path: '/private/tmp/stellar-cinematic-v4-1440x900.png' });
  await page.screenshot({ path: '/private/tmp/stellar-v51-desktop-1440x900.png' });
  const desktop1440 = await page.locator('#menu .cinematic-menu__grid').evaluate(grid => {
    const box = selector => { const r = document.querySelector(selector).getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom }; };
    return { viewport: [innerWidth, innerHeight], grid: box('#menu .cinematic-menu__grid'), left: box('#menu .cinematic-menu__hero-left'), right: box('#menu .cinematic-menu__hero-right'), preview: box('#menu .cinematic-menu__ship-preview-region'), cards: [...document.querySelectorAll('#menu .cinematic-menu__ship-selector .ship-option')].map(e => { const r=e.getBoundingClientRect(); return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom}; }) };
  });
  assert.ok(desktop1440.left.x >= 0 && desktop1440.left.right <= desktop1440.right.x + 1, '1440 desktop columns do not overlap');
  assert.ok(desktop1440.cards.length === 4 && desktop1440.cards.every(card => Math.abs(card.width - desktop1440.cards[0].width) < 1), '1440 ship cards have equal widths');
  assert.ok(desktop1440.right.right <= 1440 && desktop1440.cards.every(card => card.bottom <= 900), '1440 menu components fit viewport');
  console.log('BOUNDS 1440x900', JSON.stringify(desktop1440));
  const missionConfigOpen = await page.locator('#menu .cinematic-menu__settings').getAttribute('open');
  if (missionConfigOpen === null) await page.locator('#menu .cinematic-menu__settings summary').click();
  assert.equal(await page.locator('#fast').isChecked(), true, 'test-flight option can be selected');
  await page.getByRole('button', { name: 'START MISSION' }).click();
  await page.locator('#intro').waitFor({ state: 'visible' });
  await page.screenshot({ path: '/private/tmp/stellar-v5-intro-en.png' });
  await page.locator('#hud').waitFor({ state: 'visible', timeout: 20000 });
  await page.waitForFunction(() => Number(document.querySelector('#speed')?.textContent) === 42);
  assert.equal(await page.evaluate(() => window.__stellarSmokeGame.player.speed), 42, 'mission begins at the real 42 m/s ship speed');
  const activeFragmentAudit = await page.evaluate(() => {
    const game = window.__stellarSmokeGame;
    game.effects.explosion(game.player.position.clone(), 2);
    return window.__STELLAR_ABYSS_RENDER_LAB__.snapshot().effects.fragments[0];
  });
  assert.ok(activeFragmentAudit && activeFragmentAudit.vertices > 60, `effective pooled destruction fragments use the replaced smooth geometry: ${JSON.stringify(activeFragmentAudit)}`);
  assert.equal(activeFragmentAudit.material, 'destruction fragments', 'effective pooled destruction fragments use the dedicated material');
  console.log('V61 EFFECT GEOMETRY', JSON.stringify(activeFragmentAudit));
  const planetLabApi = await page.evaluate(() => {
    const lab = window.__STELLAR_ABYSS_RENDER_LAB__;
    const baseline = lab.snapshot().planet;
    const horizon = lab.planetLab(true, 'horizon', false);
    const restored = lab.planetLab(false);
    lab.resume();
    const celestial = lab.celestialLab(true, 'moon', 'intermediate', false, false, false);
    const celestialRestored = lab.celestialLab(false);
    const resumed = lab.resume();
    return { baseline, horizon, restored, celestial, celestialRestored, resumed, methods: ['planetLab', 'setPlanetLabDistance', 'rotatePlanetLab', 'setPlanetLabAtmosphere', 'setPlanetLabClouds', 'celestialLab', 'setCelestialLabDistance', 'setCelestialLabAtmosphere', 'setCelestialLabClouds', 'setCelestialLabRings', 'exportJson'].every(key => typeof lab[key] === 'function') };
  });
  assert.equal(planetLabApi.methods, true, 'debug render lab exposes the Náris planet-lab controls');
  assert.equal(planetLabApi.baseline.visualRadius, 1300, 'Náris visual radius remains centralized at the V6.0.8 monumental baseline');
  assert.equal(planetLabApi.horizon.active, true, 'Náris planet lab enters its isolated horizon mode');
  assert.equal(planetLabApi.horizon.atmosphereEnabled, false, 'planet lab can isolate Náris without atmosphere');
  assert.ok((planetLabApi.horizon.apparentDiameterDegrees ?? 0) > (planetLabApi.baseline.apparentDiameterDegrees ?? 0), 'horizon lab increases apparent diameter through 3D distance, not FOV');
  assert.equal(planetLabApi.restored.active, false, 'planet lab restores the normal environment state');
  assert.equal(planetLabApi.celestial.name, 'moon', 'celestial lab selects a lunar body');
  assert.equal(planetLabApi.celestial.atmosphereEnabled, false, 'celestial lab isolates atmosphere per body');
  assert.equal(planetLabApi.celestialRestored.active, false, 'celestial lab restores the normal environment state');
  console.log('V61 PLANET LAB', JSON.stringify(planetLabApi));
  await page.waitForFunction(() => document.querySelector('#shield-visibility')?.textContent === 'SHIELD HIDDEN');
  assert.equal(await page.locator('#fullscreen-toggle').isVisible(), true, 'desktop HUD exposes fullscreen control');
  assert.match(await page.locator('link[rel="manifest"]').getAttribute('href'), /manifest\.webmanifest$/, 'web app manifest is linked');
  const fullscreenSupported = await page.evaluate(() => typeof document.documentElement.requestFullscreen === 'function');
  if (fullscreenSupported) {
    await page.locator('#fullscreen-toggle').click();
    await page.waitForFunction(() => Boolean(document.fullscreenElement));
    assert.match(await page.locator('#fullscreen-toggle').getAttribute('aria-label'), /Exit fullscreen/);
    await page.locator('#fullscreen-toggle').click();
    await page.waitForFunction(() => !document.fullscreenElement);
    await page.waitForTimeout(100);
    await page.mouse.click(720, 450);
  }
  const initialShipName = await page.locator('#hud-ship-name').textContent();
  await page.keyboard.press('n');
  await page.waitForFunction(previous => document.querySelector('#hud-ship-name')?.textContent !== previous, initialShipName);
  await page.keyboard.press('n');
  await page.waitForFunction(previous => document.querySelector('#hud-ship-name')?.textContent === previous, initialShipName);
  await page.locator('#customize-toggle').click();
  await page.locator('#pause').waitFor({ state: 'visible' });
  await page.locator('#pause-customization').waitFor({ state: 'visible' });
  await page.locator('#pause [data-ship="classic"]').click();
  assert.ok(await page.locator('#pause [data-ship="classic"]').evaluate(button => button.classList.contains('active')), 'pause customization selects the classic ship');
  assert.equal(await page.locator('#pause .pause-ship-options .cinematic-menu__ship-thumbnail img:visible').count(), 4, 'pause reuses visible PNG ship thumbnails');
  assert.equal(await page.locator('#pause-fullscreen svg').count(), 1, 'pause fullscreen icon remains SVG after fullscreen state changes');
  await page.screenshot({ path: '/private/tmp/stellar-v5-pause-en.png' });
  await page.locator('#pause [data-invert-y]').check();
  assert.equal(await page.locator('#controls-help [data-invert-y]').isChecked(), true, 'pause Y-axis switch synchronizes with HELP');
  assert.equal(await page.locator('#menu [data-invert-y]').isChecked(), true, 'pause Y-axis switch synchronizes with mission settings');
  await page.locator('#pause [data-invert-y]').uncheck();
  await page.locator('#pause .pause-locale [data-locale="pt-BR"]').click();
  assert.equal(await page.locator('#pause [data-locale="pt-BR"]').evaluate(button => button.classList.contains('active')), true, 'pause locale control remains usable during pause');
  await page.screenshot({ path: '/private/tmp/stellar-v5-pause-pt-br.png' });
  await page.locator('#pause .pause-locale [data-locale="en-US"]').click();
  await page.getByRole('button', { name: 'CONTINUE FLIGHT' }).click();
  await page.locator('#pause').waitFor({ state: 'hidden' });
  assert.match(await page.locator('#hud-ship-name').textContent(), /GAEL RAY/, 'pause customization applies the selected ship');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(350);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'mobile gameplay has no horizontal overflow');
  for (const selector of ['.mission-block', '#crosshair', '.bottom-hud', '#audio-toggle']) {
    const box = await page.locator(selector).boundingBox();
    assert.ok(box && box.x >= 0 && box.x + box.width <= 390, `${selector} fits the mobile gameplay viewport`);
  }
  assert.equal(await page.locator('#audio-toggle').isVisible(), true, 'mobile gameplay exposes the compact audio control');
  await page.screenshot({ path: '/private/tmp/stellar-gameplay-mobile.png' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(350);
  await page.locator('#controls-help-toggle').click();
  assert.equal(await page.locator('#controls-help').isVisible(), true, 'controls help opens from the HUD button');
  assert.equal(await page.locator('.controls-help-grid span').count(), 18, 'controls help lists every shortcut without duplicating the touch-only switch');
  assert.equal(await page.locator('.help-invert-y').isVisible(), true, 'touch-only Y inversion is adjacent to the HELP heading');
  await page.locator('#controls-help-close').click();
  assert.equal(await page.locator('#controls-help').isVisible(), false, 'controls help closes from its close button');
  await page.keyboard.press('KeyH');
  assert.equal(await page.locator('#controls-help').isVisible(), true, 'controls help opens with H');
  await page.keyboard.press('KeyH');
  assert.equal(await page.locator('#controls-help').isVisible(), false, 'controls help closes with H');
  const audioMutedBefore = await page.evaluate(() => {
    const raw = localStorage.getItem('veu-audio-settings');
    return raw ? JSON.parse(raw).muted === true : false;
  });
  await page.locator('#audio-toggle').click();
  await page.waitForFunction(previous => {
    const raw = localStorage.getItem('veu-audio-settings');
    return raw !== null && JSON.parse(raw).muted !== previous;
  }, audioMutedBefore);
  assert.equal(await page.locator('#audio-toggle').getAttribute('aria-pressed'), String(!audioMutedBefore), 'audio control toggles mute state');
  await page.locator('#audio-toggle').click();
  await page.waitForFunction(previous => {
    const raw = localStorage.getItem('veu-audio-settings');
    return raw !== null && JSON.parse(raw).muted === previous;
  }, audioMutedBefore);
  await page.keyboard.press('KeyV');
  await page.waitForFunction(() => document.querySelector('#shield-visibility')?.textContent === 'SHIELD VISIBLE');
  const shieldMaterial = await page.evaluate(() => window.__STELLAR_ABYSS_RENDER_LAB__.shieldSnapshot());
  assert.equal(shieldMaterial.backFaceCulling, true, 'shield draws one outer energy surface');
  assert.equal(shieldMaterial.depthWrite, false, 'transparent shield does not write depth');
  assert.equal(shieldMaterial.renderingGroupId, 1);
  assert.equal(shieldMaterial.shellEnabled, true);
  assert.equal(shieldMaterial.transparencyMode, 2);
  assert.equal(shieldMaterial.alphaMode, 1, 'additive emission cannot darken the ship');
  assert.equal(shieldMaterial.centerAlpha, 0);
  assert.equal(shieldMaterial.colorWriteDisabled, false, 'surface must actually reach the framebuffer');
  assert.equal(shieldMaterial.outlineEnabled, false, 'no thin outline substitute');
  assert.equal(shieldMaterial.surfaceCount, 1);
  assert.ok(shieldMaterial.edgeIntensity > 0 && shieldMaterial.fresnelPower > 0 && shieldMaterial.emissiveIntensity > 0);
  console.log('V61 SHIELD MATERIAL', JSON.stringify(shieldMaterial));
  await page.waitForTimeout(750); // Allow first-use shield shaders to finish before visual capture.
  await page.screenshot({ path: '/private/tmp/veu-shield.png' });
  await page.waitForTimeout(350);
  await page.screenshot({ path: '/private/tmp/stellar-v604-shield-original.png' });
  await page.keyboard.press('KeyV');
  await page.waitForFunction(() => document.querySelector('#shield-visibility')?.textContent === 'SHIELD HIDDEN');
  await page.mouse.move(720, 450);
  await page.waitForFunction(() => Number(document.querySelector('#debug')?.textContent.match(/ENEMIES (\d+)/)?.[1] ?? 0) > 0, undefined, { timeout: 25000 });
  await page.screenshot({ path: '/private/tmp/stellar-v53-enemy-approach-desktop.png' });
  await page.waitForTimeout(350);
  await page.screenshot({ path: '/private/tmp/stellar-v53-enemy-original-desktop.png' });
  await page.screenshot({ path: '/private/tmp/stellar-v55-combat-original-station-desktop.png' });
  await page.screenshot({ path: '/private/tmp/stellar-v6-living-universe-original-desktop.png' });
  const flightPositionBeforeStationEvidence = await page.evaluate(() => window.__stellarSmokeGame.player.position.asArray());
  await page.evaluate(() => window.__stellarSmokeGame.player.position.set(-850, 500, 2350));
  await page.waitForTimeout(400);
  await page.screenshot({ path: '/private/tmp/stellar-v601-station-approach-desktop.png' });
  await page.evaluate(position => window.__stellarSmokeGame.player.position.set(position[0], position[1], position[2]), flightPositionBeforeStationEvidence);
  await page.waitForTimeout(5000);
  await page.screenshot({ path: '/private/tmp/stellar-v53-enemy-engagement-desktop.png' });
  await page.mouse.down();
  await page.waitForTimeout(400);
  assert.ok(Number((await page.locator('#debug').textContent()).match(/SHOTS (\d+)/)?.[1]) > 0, 'holding primary fire produces projectiles before enemy spawn');
  await page.mouse.move(950, 380);
  await page.waitForTimeout(400);
  assert.ok(Number.parseFloat(await page.locator('#aim-cursor').evaluate(el => el.style.left)) > 60, 'mouse steers while firing');
  await page.mouse.up();
  await page.mouse.move(720, 450);
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(1600);
  await page.keyboard.up('KeyW');
  assert.ok(Number(await page.locator('#speed').textContent()) > 75, 'accelerates');
  await page.keyboard.down('Shift');
  await page.waitForTimeout(1200);
  await page.keyboard.up('Shift');
  assert.ok(Number(await page.locator('#speed').textContent()) > 140, 'boost increases speed');
  await page.keyboard.down('KeyS'); await page.waitForTimeout(2000); await page.keyboard.up('KeyS');
  await page.keyboard.press('Space');
  assert.match(await page.locator('#dodge-status').textContent(), /DODGE/);
  await page.waitForTimeout(2500);
  await page.keyboard.press('KeyF');
  await page.mouse.down();
  let destructionEvidenceCaptured = false;
  await page.waitForTimeout(400);
  assert.ok(Number((await page.locator('#debug').textContent()).match(/SHOTS (\d+)/)?.[1]) > 0, 'holding primary fire produces projectiles');
  // Steer using the same visible target marker presented to a player.
  for (let i = 0; i < 100; i++) {
    if (await page.locator('#result').isVisible()) break;
    const marker = page.locator('.target-marker.selected:visible');
    if (await marker.count()) {
      const box = await marker.boundingBox();
      if (box) await page.mouse.move(Math.max(40, Math.min(1400, 720 + (box.x + box.width / 2 - 720) * 2)), Math.max(90, Math.min(800, 450 + (box.y + box.height / 2 - 450) * 2)));
    } else {
      await page.keyboard.press('KeyF');
      const arrow = page.locator('#target-arrow');
      if (await arrow.isVisible()) { const box = await arrow.boundingBox(); if (box) await page.mouse.move(box.x, box.y); }
    }
    await page.waitForTimeout(160);
    if (!destructionEvidenceCaptured && Number(await page.locator('#kills').textContent()) > 0) {
      await page.screenshot({ path: '/private/tmp/stellar-v55-destruction-impact.png' });
      destructionEvidenceCaptured = true;
    }
  }
  await page.mouse.up(); await page.mouse.move(720, 450);
  await page.screenshot({ path: '/private/tmp/veu-flight.png' });
  console.log('FLIGHT', await page.locator('#debug').textContent());
  console.log('KILLS', await page.locator('#kills').textContent());
  assert.ok(Number(await page.locator('#kills').textContent()) > 0, 'combat destroys an enemy and updates score');
  await page.keyboard.press('Escape');
  await page.locator('#pause').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#pause-fullscreen').isVisible(), true, 'pause panel exposes fullscreen control');
  const clock = await page.locator('#mission-time').textContent();
  await page.waitForTimeout(500);
  assert.equal(await page.locator('#mission-time').textContent(), clock, 'pause freezes mission');
  await page.getByRole('button', { name: 'CONTINUE FLIGHT' }).click();
  await page.locator('#hud').waitFor({ state: 'visible' });
  await page.keyboard.press('KeyM');
  await page.waitForFunction(() => { const raw = localStorage.getItem('veu-audio-settings'); return raw !== null && JSON.parse(raw).muted === true; });
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('veu-audio-settings')).muted), true, 'mute preference persists');
  await page.keyboard.press('Escape');
  const sfxSlider = page.locator('#pause input[data-audio="sfx"]');
  await sfxSlider.fill('0.42');
  await page.waitForFunction(() => { const raw = localStorage.getItem('veu-audio-settings'); return raw !== null && JSON.parse(raw).sfx === 0.42; });
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('veu-audio-settings')).sfx), 0.42, 'audio volume preference persists');
  await page.getByRole('button', { name: 'RESTART MISSION' }).click();
  await page.locator('#intro').waitFor({ state: 'visible' });
  assert.equal(await page.evaluate(() => window.__stellarSmokeGame.progression.kills), 0, 'restart resets mission kills before the launch countdown');
  assert.equal(await page.evaluate(() => window.__stellarSmokeGame.progression.score), 0, 'restart resets mission score before the launch countdown');
  assert.equal(await page.evaluate(() => window.__stellarSmokeGame.player.health.hull), 100, 'restart creates a full-integrity ship before the launch countdown');
  assert.equal(await page.evaluate(() => window.__stellarSmokeGame.player.speed), 42, 'restart recreates the ship at 42 m/s');
  await page.screenshot({ path: '/private/tmp/stellar-v5-intro-after-restart-en.png' });
  await page.locator('#hud').waitFor({ state: 'visible', timeout: 20000 });
  await page.evaluate(() => window.__stellarSmokeGame.hud.result(false, window.__stellarSmokeGame.progression));
  await page.locator('#result').waitFor({ state: 'visible' });
  await page.screenshot({ path: '/private/tmp/stellar-v5-game-over-en.png' });
  await page.evaluate(() => window.__stellarSmokeGame.hud.changeLocale('pt-BR'));
  await page.screenshot({ path: '/private/tmp/stellar-v5-game-over-pt-br.png' });
  await page.evaluate(() => window.__stellarSmokeGame.hud.changeLocale('en-US'));

  const mobileContext = await browser.newContext({ viewport: { width: 320, height: 568 }, screen: { width: 320, height: 568 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  const mobilePage = await mobileContext.newPage();
  const mobileErrors = [];
  mobilePage.on('pageerror', error => mobileErrors.push(error.message));
  mobilePage.on('console', message => { if (message.type() === 'error') mobileErrors.push(message.text()); });
  await mobilePage.goto(`${baseUrl}/?renderer=webgl`, { waitUntil: 'networkidle' });
  const mobileMenu = mobilePage.locator('#menu');
  await mobileMenu.waitFor({ state: 'visible' });
  assert.equal(await mobilePage.evaluate(() => getComputedStyle(document.querySelector('#menu')).pointerEvents), 'auto', 'touch menu owns empty-area gestures so the canvas cannot suppress page scrolling');
  const mobileClient = await mobileContext.newCDPSession(mobilePage);
  await mobileClient.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 160, y: 490, id: 1, radiusX: 8, radiusY: 8, force: 1 }] });
  await mobileClient.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 160, y: 185, id: 1, radiusX: 8, radiusY: 8, force: 1 }] });
  await mobileClient.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await mobilePage.waitForTimeout(250);
  const portraitScroll = await mobileMenu.evaluate(menu => ({ top: menu.scrollTop, height: menu.scrollHeight, client: menu.clientHeight }));
  assert.ok(portraitScroll.top > 0 && portraitScroll.height > portraitScroll.client, `320x568 touch portrait menu scrolls internally: ${JSON.stringify(portraitScroll)}`);
  await mobilePage.screenshot({ path: '/private/tmp/stellar-v5-mobile-menu-en-320x568.png' });
  await mobilePage.locator('#menu .locale-toggle').getByRole('button', { name: 'PT-BR' }).click();
  await mobilePage.locator('#menu-help').click();
  await mobilePage.screenshot({ path: '/private/tmp/stellar-v5-mobile-help-pt-br-320x568.png' });
  const mobileHelpBox = await mobilePage.locator('.controls-help-panel').boundingBox();
  assert.ok(mobileHelpBox && mobileHelpBox.x >= 0 && mobileHelpBox.x + mobileHelpBox.width <= 320, '320px mobile HELP fits horizontally');
  await mobilePage.locator('#controls-help-close').click();
  await mobilePage.locator('#menu .cinematic-menu__settings summary').click();
  await mobilePage.screenshot({ path: '/private/tmp/stellar-v5-mobile-settings-pt-br-320x568.png' });
  await mobilePage.locator('#start').click();
  await mobilePage.locator('#intro').waitFor({ state: 'visible' });
  await mobilePage.screenshot({ path: '/private/tmp/stellar-v5-intro-pt-br-mobile.png' });
  await mobilePage.locator('#hud').waitFor({ state: 'visible', timeout: 20000 });
  await mobilePage.waitForFunction(() => document.querySelector('#ui')?.classList.contains('touch-enabled'));
  for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 844, height: 390 }, { width: 932, height: 430 }]) {
    await mobilePage.setViewportSize(viewport);
    await mobilePage.waitForTimeout(120);
    const shieldBox = await mobilePage.locator('#touch-shield').boundingBox();
    const shieldHit = shieldBox && await mobilePage.evaluate(({ x, y }) => {
      const target = document.elementFromPoint(x, y);
      return Boolean(target?.closest('#touch-shield'));
    }, { x: shieldBox.x + shieldBox.width / 2, y: shieldBox.y + shieldBox.height / 2 });
    assert.ok(shieldBox && shieldBox.x >= 0 && shieldBox.y >= 0 && shieldBox.x + shieldBox.width <= viewport.width && shieldBox.y + shieldBox.height <= viewport.height && shieldHit, `touch shield stays fully visible and hit-testable at ${viewport.width}x${viewport.height}: ${JSON.stringify(shieldBox)}`);
    for (const action of ['#touch-shield', '#touch-boost', '#touch-dodge']) {
      const box = await mobilePage.locator(action).boundingBox();
      assert.ok(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= viewport.width && box.y + box.height <= viewport.height, `${action} remains accessible at ${viewport.width}x${viewport.height}`);
    }
    assert.ok(await mobilePage.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `mobile gameplay does not gain horizontal overflow at ${viewport.width}x${viewport.height}`);
  }
  await mobilePage.setViewportSize({ width: 320, height: 568 });
  await mobilePage.screenshot({ path: '/private/tmp/stellar-v5-mobile-flight-portrait-320x568.png' });
  await mobilePage.locator('#touch-pause').click();
  await mobilePage.locator('#pause').waitFor({ state: 'visible' });
  const mobilePauseBox = await mobilePage.locator('.pause-panel').boundingBox();
  assert.ok(mobilePauseBox && mobilePauseBox.x >= 0 && mobilePauseBox.y >= 0 && mobilePauseBox.x + mobilePauseBox.width <= 320 && mobilePauseBox.y + mobilePauseBox.height <= 568, `portrait pause panel respects the viewport: ${JSON.stringify(mobilePauseBox)}`);
  await mobilePage.screenshot({ path: '/private/tmp/stellar-v5-mobile-pause-pt-br-320x568.png' });
  await mobilePage.locator('#pause .pause-locale [data-locale="en-US"]').click();
  await mobilePage.screenshot({ path: '/private/tmp/stellar-v5-mobile-pause-en-320x568.png' });
  await mobilePage.locator('#resume').click();
  await mobilePage.locator('#pause').waitFor({ state: 'hidden' });
  await mobilePage.setViewportSize({ width: 844, height: 390 });
  await mobilePage.locator('#touch-pause').click();
  await mobilePage.locator('#pause').waitFor({ state: 'visible' });
  await mobilePage.screenshot({ path: '/private/tmp/stellar-v5-mobile-pause-en-844x390.png' });
  await mobilePage.locator('#resume').click();
  await mobilePage.locator('#pause').waitFor({ state: 'hidden' });
  await mobilePage.screenshot({ path: '/private/tmp/stellar-v5-mobile-flight-landscape-844x390.png' });
  assert.deepEqual(mobileErrors, [], 'mobile emulation has no browser errors');
  console.log('PASS: mobile portrait scroll, touch shield hit target, pause overlay and landscape resume');
  assert.deepEqual(mobileErrors, [], 'mobile emulation has no browser errors');
  await mobileContext.close();
  const diagnosticPage = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const diagnosticErrors = [];
  diagnosticPage.on('pageerror', error => diagnosticErrors.push(error.message));
  diagnosticPage.on('console', message => { if (message.type() === 'error') diagnosticErrors.push(message.text()); });
  await diagnosticPage.route('**/src/main.ts*', async route => {
    const response = await route.fetch();
    const source = (await response.text()).replace('new Game(engine, canvas, backend);', 'window.__stellarSmokeBackend = backend; window.__stellarSmokeGame = new Game(engine, canvas, backend);');
    await route.fulfill({ response, body: source });
  });
  const captureDiagnostic = async (query, path, position, expectedLayer, expectedAtmospheres) => {
    await diagnosticPage.goto(`${baseUrl}/${query}`, { waitUntil: 'networkidle' });
    const spaceDiagnostics = await diagnosticPage.evaluate(() => window.__STELLAR_ABYSS_SPACE_DIAGNOSTICS__);
    assert.equal(spaceDiagnostics.layer, expectedLayer, `space diagnostic layer is ${expectedLayer}`);
    assert.equal(spaceDiagnostics.atmospheres, expectedAtmospheres, `space diagnostic atmosphere flag is ${expectedAtmospheres}`);
    await diagnosticPage.getByRole('button', { name: 'START MISSION' }).click();
    await diagnosticPage.locator('#hud').waitFor({ state: 'visible', timeout: 20000 });
    if (position) {
      await diagnosticPage.evaluate(([x, y, z]) => window.__stellarSmokeGame.player.position.set(x, y, z), position);
      await diagnosticPage.waitForTimeout(350);
    }
    await diagnosticPage.screenshot({ path });
  };
  await captureDiagnostic('?renderer=webgl&spaceLayer=deep&debug', '/private/tmp/stellar-v603-space-deep.png', undefined, 'deep', true);
  await captureDiagnostic('?renderer=webgl&spaceLayer=planetary&spaceAtmosphere=off&debug', '/private/tmp/stellar-v603-naris-atmosphere-off.png', [2700, 650, 3000], 'planetary', false);
  await captureDiagnostic('?renderer=webgl&spaceLayer=planetary&spaceAtmosphere=on&debug', '/private/tmp/stellar-v603-naris-atmosphere-on.png', [2700, 650, 3000], 'planetary', true);
  assert.deepEqual(diagnosticErrors, [], `diagnostic visual captures have no browser errors: ${JSON.stringify(diagnosticErrors)}`);
  await diagnosticPage.close();
  assert.deepEqual(errors, [], 'no browser errors');
  console.log('PASS: renderer, launch, acceleration, boost, combat, pause, resume, restart');
} catch (error) {
  await page.screenshot({ path: '/private/tmp/veu-failure.png' });
  console.log('BROWSER ERRORS', errors);
  throw error;
} finally {
  if (initialAudioStorage !== undefined) {
    await page.evaluate(value => {
      if (value === null) localStorage.removeItem('veu-audio-settings');
      else localStorage.setItem('veu-audio-settings', value);
    }, initialAudioStorage);
  }
  await browser.close();
}
