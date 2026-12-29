import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const baseUrl = process.env.WEAPON_HUD_URL ?? 'http://127.0.0.1:5176';
const outputDir = '/private/tmp/stellar-weapon-hud';
fs.mkdirSync(outputDir, { recursive: true });
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--no-first-run', '--enable-webgl', '--ignore-gpu-blocklist'],
});

try {
  for (const locale of ['en-US', 'pt-BR']) {
    for (const device of ['desktop', 'mobile-portrait', 'mobile-landscape']) {
      const mobile = device !== 'desktop';
      const viewport = device === 'desktop' ? { width: 1440, height: 900 } : device === 'mobile-portrait' ? { width: 390, height: 844 } : { width: 844, height: 390 };
      const context = await browser.newContext({
        viewport,
        deviceScaleFactor: 1,
        isMobile: mobile,
        hasTouch: mobile,
      });
      const page = await context.newPage();
      const pageErrors = [];
      const consoleErrors = [];
      page.on('pageerror', error => pageErrors.push(error.message));
      page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });
      await page.goto(`${baseUrl}/?weaponTest=1&renderer=webgl`, { waitUntil: 'networkidle', timeout: 60000 });
      await page.locator(`#ui [data-locale="${locale}"]`).first().click();
      await page.locator('#start').click();
      await page.waitForFunction(() => document.querySelector('#ui')?.classList.contains('in-flight'), null, { timeout: 15000 });
      await page.waitForFunction(() => document.querySelector('#weapon-test-badge')?.classList.contains('hidden') === false);
      const layout = await page.evaluate(() => {
        const panel = document.querySelector('.weapons');
        const panelRect = panel.getBoundingClientRect();
        const rows = [...document.querySelectorAll('.weapons .weapon')].map(row => {
          const rect = row.getBoundingClientRect();
          return {
            id: row.id,
            display: getComputedStyle(row).display,
            width: Math.round(rect.width),
            height: Math.round(rect.height),
            insideViewport: rect.left >= 0 && rect.top >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight,
            contentFits: row.scrollWidth <= row.clientWidth + 1,
            shortcut: row.querySelector('kbd')?.textContent,
            shortcutDisplay: getComputedStyle(row.querySelector('kbd')).display,
            label: row.querySelector('.weapon-name')?.textContent,
            status: row.querySelector('.weapon-status')?.textContent,
          };
        });
        const parents = [];
        for (let node = panel.parentElement; node && parents.length < 5; node = node.parentElement) {
          const rect = node.getBoundingClientRect();
          const style = getComputedStyle(node);
          parents.push({ name: node.id || node.className || node.tagName, x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), position: style.position, transform: style.transform });
        }
        const panelStyle = getComputedStyle(panel);
        const heading = document.querySelector('.weapon-panel-heading');
        return { panel: { x: Math.round(panelRect.x), y: Math.round(panelRect.y), width: Math.round(panelRect.width), height: Math.round(panelRect.height), left: panelStyle.left, right: panelStyle.right, transform: panelStyle.transform, offsetParent: panel.offsetParent?.id, headingVisible: getComputedStyle(heading).display !== 'none' }, parents, rows, badge: document.querySelector('#weapon-test-badge')?.textContent };
      });
      assert.equal(layout.rows.length, 3, `${locale} ${device}: all three weapon rows exist`);
      assert.ok(layout.rows.every(row => row.display !== 'none' && row.insideViewport && row.contentFits), `${locale} ${device}: HUD rows visible and unclipped: ${JSON.stringify(layout)}`);
      assert.ok(layout.panel.headingVisible, `${locale} ${device}: weapon panel heading is visible`);
      assert.ok(layout.rows.every(row => row.shortcutDisplay !== 'none'), `${locale} ${device}: weapon shortcuts are visible`);
      if (device === 'mobile-portrait') assert.ok(layout.panel.width >= viewport.width - 30 && layout.rows.every(row => row.width >= 105), `${locale} ${device}: all three weapon cards have usable width: ${JSON.stringify(layout)}`);
      if (device === 'mobile-landscape') assert.ok(layout.panel.width >= 250 && layout.rows.every(row => row.width >= 250), `${locale} ${device}: all three weapon rows have usable width: ${JSON.stringify(layout)}`);
      assert.ok(layout.rows.every(row => row.status === 'PRONTO' || row.status === 'READY'), `${locale} ${device}: all test-mode weapons are ready: ${JSON.stringify(layout)}`);
      const suffix = `${locale === 'en-US' ? 'en' : 'pt-br'}-${device}`;
      await page.screenshot({ path: `${outputDir}/weapon-hud-${suffix}.png`, fullPage: false });
      if (device === 'desktop') {
        await page.keyboard.down('x');
        await page.waitForFunction(() => document.querySelector('#plasma-weapon')?.classList.contains('recharging'), null, { timeout: 2000 });
        const cooldown = await page.evaluate(() => ({
          status: document.querySelector('#plasma-status')?.textContent,
          progress: document.querySelector('#plasma-progress')?.style.width,
        }));
        assert.match(cooldown.status, locale === 'en-US' ? /^RECHARGE 0\./ : /^RECARGA 0\./);
        assert.ok(Number.parseFloat(cooldown.progress) < 100, `${locale}: cooldown progress bar is visibly recovering`);
        const cooldownPath = `${outputDir}/weapon-hud-cooldown-${locale === 'en-US' ? 'en' : 'pt-br'}.png`;
        await page.screenshot({ path: cooldownPath, fullPage: false });
        await page.keyboard.up('x');
        console.log(JSON.stringify({ locale, device, cooldown, screenshot: cooldownPath }));
      }
      await page.keyboard.press('h');
      await page.waitForFunction(() => document.querySelector('#ui')?.classList.contains('help-open'));
      const helpText = await page.locator('#controls-help').innerText();
      assert.match(helpText, /LMB \/ Z/);
      assert.match(helpText, /RMB \/ X/);
      assert.match(helpText, /02:25/);
      assert.match(helpText, /04:00/);
      await page.screenshot({ path: `${outputDir}/weapon-help-${suffix}.png`, fullPage: false });
      assert.equal(pageErrors.length, 0, `${locale} ${device}: browser page errors: ${pageErrors.join(' | ')}`);
      console.log(JSON.stringify({ locale, device, layout, consoleErrors, helpIncludesUnlockRules: true, screenshots: [`${outputDir}/weapon-hud-${suffix}.png`, `${outputDir}/weapon-help-${suffix}.png`] }));
      await context.close();
    }
  }

  for (const locale of ['en-US', 'pt-BR']) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    await page.goto(`${baseUrl}/?renderer=webgl`, { waitUntil: 'networkidle', timeout: 60000 });
    await page.locator(`#ui [data-locale="${locale}"]`).first().click();
    await page.locator('#start').click();
    await page.waitForFunction(() => document.querySelector('#ui')?.classList.contains('in-flight'), null, { timeout: 15000 });
    await page.waitForFunction(() => document.querySelector('#plasma-status')?.textContent.includes('02:25'));
    await page.waitForFunction(() => document.querySelector('#burst-status')?.textContent.includes('04:00'));
    const locked = await page.evaluate(() => ({
      plasma: document.querySelector('#plasma-status')?.textContent,
      burst: document.querySelector('#burst-status')?.textContent,
      plasmaLocked: !document.querySelector('#plasma-lock')?.classList.contains('hidden'),
      burstLocked: !document.querySelector('#burst-lock')?.classList.contains('hidden'),
    }));
    assert.deepEqual(locked, { plasma: '02:25', burst: '04:00', plasmaLocked: true, burstLocked: true });
    const suffix = locale === 'en-US' ? 'en' : 'pt-br';
    const lockedPath = `${outputDir}/weapon-hud-locked-${suffix}-desktop.png`;
    await page.screenshot({ path: lockedPath });
    console.log(JSON.stringify({ locale, device: 'desktop', mode: 'normal', locked, screenshot: lockedPath }));
    await context.close();
  }
} finally {
  await browser.close();
}
