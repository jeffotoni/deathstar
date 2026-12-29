import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';

const baseUrl = process.env.HUD_URL ?? 'http://127.0.0.1:5176';
const output = 'artifacts/hud-flight';
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--no-first-run', '--enable-webgl', '--ignore-gpu-blocklist'],
});
const failures = [];

async function capture(name, viewport, mobile, locale) {
  const context = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('pageerror', error => failures.push(`${name}: ${error.message}`));
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.locator(`[data-locale="${locale}"]`).first().click();
  await page.locator('#start').click();
  await page.waitForFunction(() => document.querySelector('#ui')?.classList.contains('in-flight'), undefined, { timeout: 25000 });
  await page.waitForTimeout(900);

  const state = await page.evaluate(() => {
    const ui = document.querySelector('#ui');
    const rect = (selector) => {
      const element = document.querySelector(selector);
      if (!element || getComputedStyle(element).display === 'none') return null;
      const box = element.getBoundingClientRect();
      return { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height), right: Math.round(box.right), bottom: Math.round(box.bottom) };
    };
    return {
      touch: ui?.classList.contains('touch-enabled'),
      locale: document.documentElement.lang,
      radar: rect('.radar-panel'),
      controls: ['#touch-joystick', '#touch-fire', '#touch-plasma', '#touch-burst', '#touch-roll-left', '#touch-roll-right', '#touch-shield', '#touch-boost', '#touch-dodge', '#touch-target', '#touch-pause'].map(selector => [selector, rect(selector)]),
      auxiliary: ['.audio-toggle', '.controls-help-toggle', '.pause-toggle', '.customize-toggle', '.fullscreen-toggle'].map(selector => [selector, getComputedStyle(document.querySelector(selector)).display]),
      weaponsDisplay: getComputedStyle(document.querySelector('.weapons')).display,
    };
  });
  console.log(`${name} layout probe: ${JSON.stringify(state)}`);
  if (mobile) {
    assert.equal(state.touch, true, `${name}: touch layout enabled`);
    assert.ok(state.radar, `${name}: radar remains visible`);
    assert.ok(state.radar.x >= 0 && state.radar.y >= 0 && state.radar.right <= viewport.width && state.radar.bottom <= viewport.height, `${name}: radar stays within the viewport`);
    for (const [selector, box] of state.controls) {
      assert.ok(box, `${name}: ${selector} is visible`);
      assert.ok(box.width >= 44 && box.height >= 44, `${name}: ${selector} meets touch target size`);
      assert.ok(box.x >= 0 && box.y >= 0 && box.right <= viewport.width && box.bottom <= viewport.height, `${name}: ${selector} stays inside the viewport`);
    }
    const activeBoxes = state.controls.filter(([, box]) => box);
    activeBoxes.push(['.radar-panel', state.radar]);
    for (let i = 0; i < activeBoxes.length; i++) for (let j = i + 1; j < activeBoxes.length; j++) {
      const [leftName, left] = activeBoxes[i]; const [rightName, right] = activeBoxes[j];
      const overlap = left.x < right.right && left.right > right.x && left.y < right.bottom && left.bottom > right.y;
      assert.equal(overlap, false, `${name}: ${leftName} does not overlap ${rightName}`);
    }
    assert.equal(state.weaponsDisplay, 'none', `${name}: desktop weapon panel is hidden`);
  } else {
    assert.equal(state.touch, false, `${name}: desktop layout active`);
    assert.notEqual(state.weaponsDisplay, 'none', `${name}: desktop weapon panel remains visible`);
    assert.ok(state.auxiliary.every(([, display]) => display === 'none'), `${name}: flight auxiliary buttons are hidden`);
  }
  await page.screenshot({ path: `${output}/${name}.png`, fullPage: false });
  console.log(`${name}: ${JSON.stringify(state)}`);
  await context.close();
}

try {
  await capture('desktop-1920x1080-en', { width: 1920, height: 1080 }, false, 'en-US');
  await capture('desktop-1440x900-ptbr', { width: 1440, height: 900 }, false, 'pt-BR');
  await capture('mobile-landscape-en', { width: 844, height: 390 }, true, 'en-US');
  await capture('mobile-portrait-ptbr', { width: 390, height: 844 }, true, 'pt-BR');
  assert.deepEqual(failures, [], 'no browser page errors');
} finally {
  await browser.close();
}
