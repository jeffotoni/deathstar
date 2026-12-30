/** Production-rendered touch controls. No preview server is started.
 * Locked: normal progression. Ready/recharge: existing weaponTest mode.
 * MOBILE_PHASE=before captures baseline; MOBILE_FULL=1 expands the matrix. */
import { chromium } from '@playwright/test';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const phase=process.env.MOBILE_PHASE || 'after', out=process.env.MOBILE_OUT || `artifacts/mobile-control-polish/${phase}`;
await mkdir(out,{recursive:true});
const matrix=process.env.MOBILE_LANDSCAPE_ONLY?[[667,375,true],[844,390,true],[932,430,true]]:process.env.MOBILE_FULL?[[375,667,true],[390,844,true],[430,932,true],[667,375,true],[844,390,true],[932,430,true],[1280,720,false]]:[[390,844,true],[844,390,true],[1280,720,false]];
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const reports=[],errors=[];
const rects=async(page,selectors)=>page.evaluate(selectors=>Object.fromEntries(selectors.map(selector=>{
 const e=document.querySelector(selector),r=e.getBoundingClientRect(),s=getComputedStyle(e);
 return [selector,{x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom,background:s.background,border:s.border,borderRadius:s.borderRadius,font:s.font,display:s.display,text:e.textContent}];
})),selectors);
try {
 for(const [width,height,mobile] of matrix) for(const locale of phase==='before'?['pt-BR']:['en-US','pt-BR']) {
  const page=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1});
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.route('http://stellar.local/**',async route=>{
   const p=decodeURIComponent(new URL(route.request().url()).pathname);
   try{await route.fulfill({body:await readFile(path.resolve('dist-local','.'+(p==='/'?'/index.html':p))),contentType:({'.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.mp3':'audio/mpeg','.wav':'audio/wav'})[path.extname(p)]||'text/html'});}catch{errors.push(`404 ${p}`);await route.fulfill({status:404});}
  });
  const prefix=`${width}x${height}-${locale}`,shot=name=>page.screenshot({path:`${out}/${prefix}-${name}.png`});
  await page.goto('http://stellar.local/?renderer=webgl');await page.waitForSelector('#start',{timeout:90000});
  await page.locator(`#menu [data-locale="${locale}"]`).click();
  await page.locator('#menu-help').click();await page.waitForSelector('#ui.help-open');await shot('help');
  const help=await rects(page,['.controls-help-panel','#controls-help-close','.controls-help-grid']);
  const bindings=await page.locator('.controls-help-grid > span').evaluateAll(es=>es.map(e=>({key:e.querySelector('kbd').textContent,top:e.getBoundingClientRect().top,detail:e.querySelector('small')?getComputedStyle(e.querySelector('small')).display:null})));
  assert(bindings.some(b=>b.key==='R'),'R preserved');assert.equal(bindings.length,17,'all shortcuts preserved');
  if(mobile&&phase!=='before') {
   assert(bindings.filter(b=>b.detail!==null).every(b=>b.detail==='none'),'no mobile unlock prose');
   const weaponKeys=bindings.filter(b=>['LMB / Z','RMB / X','R'].includes(b.key));
   assert(Math.max(...weaponKeys.map(b=>b.top))<Math.min(...bindings.filter(b=>!weaponKeys.includes(b)).map(b=>b.top)),'weapons grouped first');
   await page.locator('.controls-help-grid').evaluate(e=>e.scrollTop=e.scrollHeight);
   const close=await page.locator('#controls-help-close').boundingBox();assert(close.y>=0&&close.y+close.height<=height,'close remains accessible after scrolling');
   await shot('help-scrolled');
  }
  await page.locator('#controls-help-close').click();await page.locator('#start').click();
  await page.waitForFunction(()=>document.querySelector('#intro').classList.contains('hidden')&&document.querySelector('#ui').classList.contains('in-flight'),null,{timeout:60000});
  await shot('locked');
  const fixed=await rects(page,['#touch-fire','#touch-joystick','.radar-panel','#touch-pause','.touch-actions','.mobile-readouts']);
  const weapons=await rects(page,['#touch-fire','#touch-plasma','#touch-burst']);
  if(mobile&&phase!=='before') {
   for(const [key,b] of Object.entries(weapons)) {
    assert(b.w>=44&&b.h>=44&&Math.abs(b.w-b.h)<1,`${key} circular touch target`);
    assert.equal(b.borderRadius,'50%');
    assert(b.x>=0&&b.y>=0&&b.right<=width&&b.bottom<=height,`${key} contained`);
    if(key!=='#touch-fire') assert(Math.abs(b.w/weapons['#touch-fire'].w-.8)<.03,'special weapon approximately 80%');
   }
  }
  const inspectContent=async state=>{
   if(!mobile)return;
   const boxes=await page.locator('.touch-weapon').evaluateAll(es=>es.map(e=>({id:e.id,children:[...e.querySelectorAll('.touch-weapon-glyph,small,.touch-weapon-countdown,.touch-lock:not(.hidden)')].filter(c=>c.textContent.trim()||c.querySelector('svg')).map(c=>{const r=c.getBoundingClientRect();return {class:c.className,tag:c.tagName,x:r.x,y:r.y,right:r.right,bottom:r.bottom};})})));
   if(phase!=='before') for(const b of boxes)for(let i=0;i<b.children.length;i++)for(let j=i+1;j<b.children.length;j++) {
    const a=b.children[i],c=b.children[j];assert(!(a.x<c.right&&a.right>c.x&&a.y<c.bottom&&a.bottom>c.y),`${b.id} ${state}: icon/name/countdown/lock separated ${JSON.stringify({a,c})}`);
   }
  };
  await inspectContent('locked');
  if(mobile) {
   await page.goto('http://stellar.local/?renderer=webgl&weaponTest=1');await page.waitForSelector('#start',{timeout:90000});
   await page.locator('#start').click();await page.waitForSelector('#touch-plasma.ready',{timeout:60000});
   await shot('ready');await inspectContent('ready');
   const cdp=await page.context().newCDPSession(page), points=[];
   for(const [index,id] of ['#touch-joystick','#touch-fire','#touch-plasma','#touch-burst'].entries()){
    const b=await page.locator(id).boundingBox();points.push({id:index+1,x:b.x+b.width*.5,y:b.y+b.height*.5,radiusX:3,radiusY:3});
   }
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points});
   await page.waitForSelector('#touch-plasma.recharging',{timeout:10000});await page.waitForSelector('#touch-burst.recharging',{timeout:10000});
   await shot('recharging-pressed');await inspectContent('recharging');
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await page.waitForSelector('#touch-plasma.ready',{timeout:15000});await page.waitForSelector('#touch-burst.ready',{timeout:15000});
   await page.waitForTimeout(500);assert(await page.locator('#touch-plasma').evaluate(e=>e.classList.contains('ready')),'plasma releases after multitouch');
  }
  reports.push({width,height,mobile,locale,help,bindings,fixed,weapons});await page.close();console.log(prefix,'passed');
 }
 assert.deepEqual(errors,[]);
} finally {await browser.close();await writeFile(`${out}/report.json`,JSON.stringify({phase,reports,errors},null,2));console.log(JSON.stringify({phase,cases:reports.length,errors}));}
