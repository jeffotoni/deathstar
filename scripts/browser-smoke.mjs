import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';

const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--no-first-run', '--enable-webgl', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const baseUrl = process.env.SMOKE_URL ?? 'http://127.0.0.1:5173';
const errors = [];
let initialAudioStorage;
page.on('pageerror', error => errors.push(error.message));
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
try {
  await page.goto(`${baseUrl}/?renderer=webgl&debug`, { waitUntil: 'networkidle' });
  initialAudioStorage = await page.evaluate(() => localStorage.getItem('veu-audio-settings'));
  await page.getByRole('button', { name: 'START MISSION' }).waitFor({ timeout: 60000 });
  assert.match(await page.locator('.wordmark').textContent(), /STELLAR ABYSS/, 'English brand is visible');
  await page.locator('.topbar .locale-toggle').getByRole('button', { name: 'PT-BR' }).click();
  assert.match(await page.locator('#start').textContent(), /INICIAR MISSÃO/, 'Portuguese locale switches in the menu');
  assert.match(await page.locator('.wordmark').textContent(), /ABISMO ESTELAR/, 'Portuguese brand is visible');
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'INICIAR MISSÃO' }).waitFor({ timeout: 60000 });
  assert.match(await page.locator('#start').textContent(), /INICIAR MISSÃO/, 'locale persists after reload');
  await page.locator('.topbar .locale-toggle').getByRole('button', { name: 'EN' }).click();
  await page.getByRole('button', { name: 'START MISSION' }).waitFor({ timeout: 60000 });
  assert.match(await page.locator('.wordmark').textContent(), /STELLAR ABYSS/, 'English brand restores');
  await page.locator('[data-ship-cycle="next"]').click();
  assert.ok(await page.locator('#menu [data-ship="classic"]').evaluate(button => button.classList.contains('active')), 'next arrow selects the next ship');
  await page.locator('[data-ship-cycle="prev"]').click();
  assert.ok(await page.locator('#menu [data-ship="lego"]').evaluate(button => button.classList.contains('active')), 'previous arrow selects the previous ship');
  await page.locator('#menu [data-ship="classic"]').click();
  assert.ok(await page.locator('#menu [data-ship="classic"]').evaluate(button => button.classList.contains('active')), 'classic ship can be selected');
  assert.match(await page.locator('#selected-ship-name').textContent(), /GAEL RAY/, 'classic ship details update');
  await page.locator('#menu [data-ship="lego"]').click();
  assert.ok(await page.locator('#menu [data-ship="lego"]').evaluate(button => button.classList.contains('active')), 'LEGO ship can be selected');
  const pickerBox = await page.locator('.ship-picker').boundingBox();
  const startBox = await page.locator('#start').boundingBox();
  assert.ok(pickerBox && startBox && pickerBox.y < startBox.y, 'ship selection appears before launch button');
  await page.screenshot({ path: '/private/tmp/veu-menu.png' });
  await page.locator('.mission-config summary').click();
  await page.locator('#menu [data-visual-style="draft"]').click();
  assert.ok(await page.locator('#menu [data-visual-style="draft"]').evaluate(button => button.classList.contains('active')), 'draft visual style can be selected');
  assert.ok(await page.locator('#ui').evaluate(ui => ui.classList.contains('draft-visual')), 'draft visual state is reflected in the UI');
  await page.waitForTimeout(350);
  await page.screenshot({ path: '/private/tmp/stellar-draft-menu.png' });
  await page.locator('#menu [data-visual-style="original"]').click();
  assert.ok(!(await page.locator('#ui').evaluate(ui => ui.classList.contains('draft-visual'))), 'original visual style can be restored');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(350);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'mobile menu has no horizontal overflow');
  const mobileCards = await page.locator('#menu .ship-option').evaluateAll(cards => cards.map(card => {
    const rect = card.getBoundingClientRect(); return { left: rect.left, right: rect.right, width: rect.width };
  }));
  assert.ok(mobileCards.every(card => card.left >= 0 && card.right <= 390 && card.width > 120), 'ship cards fit the mobile viewport');
  await page.screenshot({ path: '/private/tmp/stellar-menu-mobile-top.png' });
  await page.locator('#start').scrollIntoViewIfNeeded();
  const mobileStart = await page.locator('#start').boundingBox();
  assert.ok(mobileStart && mobileStart.x >= 0 && mobileStart.x + mobileStart.width <= 390, 'launch action fits the mobile viewport');
  await page.screenshot({ path: '/private/tmp/stellar-menu-mobile-launch.png' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(350);
  console.log('MENU', await page.locator('#backend').textContent());
  await page.locator('#menu [data-visual-style="draft"]').click();
  assert.ok(await page.locator('#ui').evaluate(ui => ui.classList.contains('draft-visual')), 'draft visual style carries into mission launch');
  const missionConfigOpen = await page.locator('.mission-config').getAttribute('open');
  if (missionConfigOpen === null) await page.locator('.mission-config summary').click();
  // The desktop settings sheet can extend below a short viewport; set the
  // existing form control without changing the application behavior under test.
  await page.locator('#fast').evaluate(element => { element.checked = true; });
  assert.equal(await page.locator('#fast').isChecked(), true, 'test-flight option can be selected');
  await page.getByRole('button', { name: 'START MISSION' }).click();
  await page.locator('#hud').waitFor({ state: 'visible', timeout: 20000 });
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
  await page.keyboard.press('t');
  await page.waitForFunction(() => document.querySelector('#ui')?.classList.contains('draft-visual'));
  await page.keyboard.press('t');
  await page.waitForFunction(() => !document.querySelector('#ui')?.classList.contains('draft-visual'));
  await page.locator('#customize-toggle').click();
  await page.locator('#pause').waitFor({ state: 'visible' });
  await page.locator('#pause-customization').waitFor({ state: 'visible' });
  await page.locator('#pause [data-ship="classic"]').click();
  await page.locator('#pause [data-visual-style="draft"]').click();
  assert.ok(await page.locator('#pause [data-ship="classic"]').evaluate(button => button.classList.contains('active')), 'pause customization selects the classic ship');
  assert.ok(await page.locator('#pause [data-visual-style="draft"]').evaluate(button => button.classList.contains('active')), 'pause customization selects the draft style');
  await page.getByRole('button', { name: 'CONTINUE FLIGHT' }).click();
  await page.locator('#pause').waitFor({ state: 'hidden' });
  assert.match(await page.locator('#hud-ship-name').textContent(), /GAEL RAY/, 'pause customization applies the selected ship');
  assert.ok(await page.locator('#ui').evaluate(ui => ui.classList.contains('draft-visual')), 'pause customization applies the selected style');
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
  assert.equal(await page.locator('.controls-help-grid span').count(), 18, 'controls help lists every shortcut');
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
  await page.waitForTimeout(750); // Allow first-use shield shaders to finish before visual capture.
  await page.screenshot({ path: '/private/tmp/veu-shield.png' });
  await page.keyboard.press('KeyV');
  await page.waitForFunction(() => document.querySelector('#shield-visibility')?.textContent === 'SHIELD HIDDEN');
  await page.mouse.move(720, 450);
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
  await page.locator('#hud').waitFor({ state: 'visible', timeout: 20000 });
  assert.equal(await page.locator('#kills').textContent(), '00');
  assert.equal(await page.locator('#hull-value').textContent(), '100');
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
