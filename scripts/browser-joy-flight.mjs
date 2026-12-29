import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
try {
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`${process.env.SMOKE_URL ?? 'http://127.0.0.1:5175'}/?renderer=webgl&debug`,{waitUntil:'networkidle'});
  await page.locator('#menu [data-ship="joy"]').click();
  await mkdir('docs/evidence/project-joy',{recursive:true});
  await page.screenshot({path:'docs/evidence/project-joy/menu.png'});
  await page.locator('#start').click();
  await page.locator('#hud').waitFor({state:'visible',timeout:30000});
  await page.waitForTimeout(1500);
  await page.screenshot({path:'docs/evidence/project-joy/flight.png'});
  await page.keyboard.down('ArrowRight');await page.waitForTimeout(500);await page.keyboard.up('ArrowRight');
  await page.screenshot({path:'docs/evidence/project-joy/flight-turn.png'});
  await writeFile('docs/evidence/project-joy/runtime.json',JSON.stringify({errors,diagnostics:await page.evaluate(()=>window.__STELLAR_ABYSS_RENDER_DIAGNOSTICS__)},null,2));
} finally {await browser.close();}
