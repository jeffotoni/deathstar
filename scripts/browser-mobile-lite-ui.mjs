/** Compare approved UI geometry across render profiles; screenshots are real renders.
 * Uses no preview process. Touch dispatch is automated integration, not a phone test. */
import { chromium } from '@playwright/test';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const out = 'artifacts/mobile-lite/ui';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const reports = [], errors = [];
const rectangles = (page, selectors) => page.evaluate(selectors => Object.fromEntries(selectors.map(selector => {
 const element = document.querySelector(selector); if (!element) throw new Error(`Missing ${selector}`);
 const r = element.getBoundingClientRect();
 return [selector, { x: r.x, y: r.y, width: r.width, height: r.height }];
})), selectors);
try {
 for (const [width, height, mobile] of [[1280, 720, false], [1920, 1080, false], [390, 844, true], [844, 390, true]]) {
  for (const locale of ['pt-BR', 'en-US']) {
   let baseline;
   for (const phase of ['before', 'after']) {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
    const page = await context.newPage(); page.setDefaultTimeout(20000);
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    const build = phase === 'before' ? 'backups/mobile-lite-baseline/dist-local' : 'dist-local';
    await page.route('http://127.0.0.1:5176/**', async route => {
     const p = decodeURIComponent(new URL(route.request().url()).pathname);
     try { await route.fulfill({ body: await readFile(path.resolve(build, '.' + (p === '/' ? '/index.html' : p))), contentType: ({ '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg' })[path.extname(p)] || 'text/html' }); }
     catch { errors.push(`404 ${p}`); await route.fulfill({ status: 404 }); }
    });
    const quality = mobile ? phase === 'before' ? 'mobile-balanced' : 'mobile-lite' : 'desktop';
    await page.goto(`http://127.0.0.1:5176/?renderer=webgl&weaponTest=1&quality=${quality}`);
    await page.waitForSelector('#start', { timeout: 90000 });
    await page.locator(`#menu [data-locale="${locale}"]`).click();
    await page.evaluate(() => document.fonts.ready);
    const prefix = `${out}/${phase}-${width}x${height}-${locale}`;
    const state = {};
    state.menu = await rectangles(page, ['.cinematic-menu__top-controls', '#start', '#menu-help', '.cinematic-menu__ship-selector', '.cinematic-menu__ship-preview-region']);
    for (const ship of ['lego', 'classic', 'joy', 'fran']) {
     await page.locator(`#menu [data-ship="${ship}"]`).click(); await page.waitForTimeout(250);
     await page.screenshot({ path: `${prefix}-${ship}.png` });
    }
    await page.locator('#menu [data-ship="lego"]').click();
    await page.locator('#menu-help').click(); await page.waitForTimeout(100);
    state.help = await rectangles(page, ['#controls-help-close']);
    await page.screenshot({ path: `${prefix}-help.png` });
    await page.locator('#controls-help-close').click();
    await page.locator('#start').click(); await page.waitForTimeout(700);
    await page.screenshot({ path: `${prefix}-launch.png` });
    await page.waitForFunction(() => document.querySelector('#ui')?.classList.contains('in-flight') && document.querySelector('#intro')?.classList.contains('hidden') && document.querySelector('#pause')?.classList.contains('hidden'), undefined, { timeout: 45000 });
    await page.waitForTimeout(1000);
    await page.evaluate(() => document.fonts.ready);
    state.hud = await rectangles(page, ['#touch-fire', '#touch-plasma', '#touch-burst', '#touch-joystick', '#touch-actions', '.mobile-readouts', '.radar-panel', '.combat-stats']);
    await page.screenshot({ path: `${prefix}-game.png` });
    if (mobile) {
     for (const [i, id] of ['touch-fire', 'touch-plasma', 'touch-roll-left'].entries()) await page.locator(`#${id}`).dispatchEvent('pointerdown', { pointerId: 21 + i, pointerType: 'touch', buttons: 1 });
     await page.waitForTimeout(300);
     for (const [i, id] of ['touch-fire', 'touch-plasma', 'touch-roll-left'].entries()) await page.locator(`#${id}`).dispatchEvent('pointerup', { pointerId: 21 + i, pointerType: 'touch', buttons: 0 });
     await page.locator('#touch-pause').click();
    } else await page.keyboard.press('Escape');
    await page.waitForSelector('#pause:not(.hidden)');
    await page.evaluate(() => document.fonts.ready);
    state.pause = await rectangles(page, ['#pause .pause-panel', '#resume', '#pause-help', '.pause-ship-options', '#restart-pause']);
    await page.screenshot({ path: `${prefix}-pause.png` });
    if (baseline) {
     // Font rasterization/auto text widths can differ by a layout subpixel.
     // Retain raw coordinates and reject changes beyond 1/8 CSS pixel.
     for (const screen of Object.keys(state)) for (const selector of Object.keys(state[screen])) {
      for (const dimension of ['x', 'y', 'width', 'height']) {
       const delta = Math.abs(state[screen][selector][dimension] - baseline[screen][selector][dimension]);
       assert.ok(delta <= .125, `UI geometry ${width}x${height} ${locale} ${screen} ${selector} ${dimension}: ${delta}px`);
      }
     }
    } else baseline = state;
    const render = await page.evaluate(() => { const canvas = document.querySelector('#game'); return { width: canvas.width, height: canvas.height }; });
    assert.ok(Math.abs(render.width / render.height - width / height) < .003, 'render aspect preserved');
    await page.locator('#resume').click();
    await page.waitForFunction(() => document.querySelector('#ui')?.classList.contains('in-flight') && document.querySelector('#intro')?.classList.contains('hidden') && document.querySelector('#pause')?.classList.contains('hidden'));
    reports.push({ width, height, mobile, locale, phase, state, render });
    await writeFile(`${out}/latest.json`, JSON.stringify({ reports, errors }, null, 2));
    console.log(`${phase} ${width}x${height} ${locale} passed`);
    await context.close();
   }
  }
 }
 assert.deepEqual(errors, []);
} catch (error) { errors.push(String(error)); throw error; } finally { await browser.close(); await writeFile(`${out}/report.json`, JSON.stringify({ reports, errors }, null, 2)); }
