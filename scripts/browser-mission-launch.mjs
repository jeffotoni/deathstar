/** Real production-rendered launch sequence, without starting a preview server.
 * LAUNCH_PHASE=before captures the baseline; LAUNCH_FULL=1 expands the matrix.
 * Mobile runs are emulated, not physical-device validation. */
import { chromium } from '@playwright/test';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const phase = process.env.LAUNCH_PHASE || 'after';
const out = `artifacts/mission-launch-polish/${phase}`;
await mkdir(out, { recursive: true });
const matrix = process.env.LAUNCH_VERIFY
  ? [[320,568,true],[375,667,true],[667,375,true],[844,390,true],[932,430,true],[390,844,true],[1280,720,false],[1920,1080,false]]
  : process.env.LAUNCH_FULL
  ? [[1280,720,false],[1366,768,false],[1440,900,false],[1920,1080,false],[2560,1440,false],[3440,1440,false],[320,568,true],[375,667,true],[390,844,true],[430,932,true],[667,375,true],[844,390,true],[932,430,true],[768,1024,true],[1024,768,true]]
  : [[1280,720,false],[390,844,true],[844,390,true]];
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const reports = [], errors = [];
try {
 for (const [width,height,mobile] of matrix) for (const locale of ['en-US','pt-BR']) {
  const page = await browser.newPage({ viewport: {width,height}, isMobile:mobile, hasTouch:mobile, deviceScaleFactor:1 });
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if(m.type()==='error') errors.push(m.text()); });
  await page.route('http://stellar.local/**', async route => {
   const pathname = decodeURIComponent(new URL(route.request().url()).pathname);
   try {
    const body = await readFile(path.resolve('dist-local','.'+(pathname==='/'?'/index.html':pathname)));
    await route.fulfill({body, contentType: ({'.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.mp3':'audio/mpeg','.wav':'audio/wav'})[path.extname(pathname)] || 'text/html'});
   } catch { errors.push(`404 ${pathname}`); await route.fulfill({status:404}); }
  });
  const prefix = `${width}x${height}-${locale}`;
  const shot = name => page.screenshot({path:`${out}/${prefix}-${name}.png`});
  const sample = selector => page.locator(selector).first().evaluate(e => {
   const r = e.getBoundingClientRect(), s = getComputedStyle(e);
   return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom,font:s.fontSize,background:s.background,border:s.borderWidth,shadow:s.boxShadow};
  });
  await page.goto('http://stellar.local/?renderer=webgl');
  await page.waitForSelector('#start',{timeout:90000});
  await page.locator(`#menu [data-locale="${locale}"]`).click();
  const menu = await sample('#start'); await shot('menu');
  await page.locator('#menu-help').click(); await page.waitForSelector('#ui.help-open');
  const help = await sample('.controls-help-panel'); await shot('help');
  await page.locator('#controls-help-close').click();
  await page.evaluate(() => {
   window.__launchSamples = [];
   const intro=document.querySelector('#intro'), countdown=document.querySelector('#countdown');
   const observer=new MutationObserver(() => {
    const p=parseFloat(intro.style.getPropertyValue('--launch-progress')) || 0;
    const last=window.__launchSamples.at(-1);
    if(!last || last.text!==countdown.textContent || p-last.progress>=5)
     window.__launchSamples.push({text:countdown.textContent,progress:p,time:performance.now()});
   });
   observer.observe(intro,{subtree:true,childList:true,attributes:true,attributeFilter:['style']});
   window.__stopLaunchProbe=()=>observer.disconnect();
  });
  await page.locator('#start').click(); await page.waitForSelector('#intro:not(.hidden)');
  await page.waitForTimeout(650); await shot('transmission');
  const content = {};
  for(const selector of ['.launch-briefing','#intro .eyebrow','#intro h2','#intro p','#countdown','#intro .tiny-label']) content[selector] = await sample(selector);
  if(phase!=='before') {
   for(const [selector,r] of Object.entries(content)) assert(r.x>=-1&&r.y>=-1&&r.right<=width+1&&r.bottom<=height+1,`${prefix} ${selector} contained`);
   assert.equal(content['.launch-briefing'].border,'0px');
   assert.equal(content['.launch-briefing'].shadow,'none');
   // The decorative radial pseudo-element deliberately extends beyond the
   // content box. Check actual scrolling, not its decorative overflow bounds.
   assert.equal(await page.locator('.launch-briefing').evaluate(e=>{e.scrollTop=100;return e.scrollTop;}),0,'no internal scroll');
   assert.match(await page.locator('.launch-briefing').evaluate(e=>getComputedStyle(e,'::before').backgroundImage),/radial-gradient/);
  }
  for(const value of ['3','2','1','launch']) {
   // The localized launch word is read from the real is-launch state below.
   await page.waitForFunction(v => v==='launch' ? document.querySelector('#countdown').classList.contains('is-launch') : document.querySelector('#countdown').textContent===v, ['3','2','1'].includes(value)?value:'launch',{timeout:30000,polling:30});
   await shot(['3','2','1'].includes(value)?`countdown-${value}`:'launch');
  }
  await page.waitForSelector('#intro.hidden',{state:'attached',timeout:30000});
  const samples=await page.evaluate(()=>{window.__stopLaunchProbe();return window.__launchSamples;});
  const sequence=samples.filter(s=>s.progress>0);
  assert(sequence.every((s,i)=>!i||s.progress>=sequence[i-1].progress),'monotonic real progress');
  assert(samples.some(s=>s.progress===100),'real countdown completes');
  await shot('gameplay');
  if(mobile) await page.locator('#touch-pause').click(); else await page.keyboard.press('Escape');
  await page.waitForSelector('#ui.pause-open');
  const pause=await sample('.pause-panel'); await shot('pause');
  reports.push({width,height,mobile,locale,menu,help,pause,content,samples});
  await page.close(); console.log(prefix,'passed');
 }
 assert.deepEqual(errors,[],'browser errors');
} finally {
 await browser.close();
 await writeFile(`${out}/report.json`,JSON.stringify({phase,reports,errors},null,2));
 console.log(JSON.stringify({phase,cases:reports.length,errors}));
}
