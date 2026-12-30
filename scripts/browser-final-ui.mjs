/** Real Chromium/WebGL screenshots of dist-local, without owning preview port 5176.
 * UI_QUICK=1 limits the matrix; UI_ROTATIONS=1 records all four complete turns.
 * Output stays under ignored artifacts/. This is emulation, not a phone test. */
import { chromium } from '@playwright/test';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const out=process.env.UI_OUT || 'artifacts/final-ui';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const reports=[],errors=[],requests=[];
const matrix=process.env.UI_QUICK?[[1280,720,false],[390,844,true],[844,390,true]]:[[1280,720,false],[1366,768,false],[1440,900,false],[1920,1080,false],[2560,1440,false],[3440,1440,false],[320,568,true],[375,667,true],[390,844,true],[430,932,true],[667,375,true],[844,390,true],[932,430,true],[768,1024,true],[1024,768,true]];
try {
for(const [width,height,mobile] of matrix.filter(v=>(!process.env.UI_ONLY_MOBILE||v[2])&&(!process.env.UI_ONLY_DESKTOP||!v[2]))){
 const page=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1});
 page.setDefaultTimeout(15000); console.log('viewport',width,height);
 await page.addInitScript(()=>{
   const probe=window.__menuAudioProbe={starts:[],stops:[],contexts:0};
   const contexts=new Set(),original=AudioContext.prototype.createBufferSource;
   AudioContext.prototype.createBufferSource=function(){
     contexts.add(this);probe.contexts=contexts.size;
     const source=original.call(this),start=source.start,stop=source.stop;
     source.start=function(...args){if(this.loop&&this.buffer?.duration>50)probe.starts.push({time:performance.now(),duration:this.buffer.duration,state:this.context.state});return start.apply(this,args);};
     source.stop=function(...args){if(this.loop&&this.buffer?.duration>50)probe.stops.push({time:performance.now(),at:args[0]});return stop.apply(this,args);};
     return source;
   };
 });
 page.on('pageerror',e=>errors.push({width,height,message:e.message}));
 page.on('console',m=>{if(m.type()==='error')errors.push({width,height,console:m.text()});});
 await page.route('http://stellar.local/**',async route=>{
  const p=decodeURIComponent(new URL(route.request().url()).pathname);
  try{const body=await readFile(path.resolve('dist-local','.'+(p==='/'?'/index.html':p)));await route.fulfill({body,contentType:({'.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.m4a':'audio/mp4','.mp3':'audio/mpeg','.wav':'audio/wav'})[path.extname(p)]||'text/html'});}catch{requests.push(p);await route.fulfill({status:404});}
 });
 await page.goto('http://stellar.local/?renderer=webgl'+(process.env.UI_ROTATIONS?'&debug':''));
 await page.waitForSelector('#start',{timeout:90000});
 const shot=async name=>{await page.mouse.move(1,1);await page.screenshot({path:`${out}/${width}x${height}-${name}.png`});};
 const rect=async selector=>page.locator(selector).first().evaluate(e=>{const r=e.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom};});
 const contained=r=>r.x>=-1&&r.y>=-1&&r.right<=width+1&&r.bottom<=height+1;
 for(const locale of ['en-US','pt-BR']){
  await page.locator(`#menu [data-locale="${locale}"]`).click();await page.waitForTimeout(200);
  console.log('menu',locale);await shot(`menu-${locale}`);
  const bar=await page.locator('.cinematic-menu__top-controls').evaluate(e=>[...e.querySelectorAll('button,.menu-online,.menu-profile')].filter(x=>x.getBoundingClientRect().width).map(x=>{const r=x.getBoundingClientRect();return{id:x.id||x.textContent,x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom};}));
  assert(bar.every(contained),`bar contained ${width}`);assert(bar.every(b=>Math.abs(b.h-bar[0].h)<1),'uniform bar heights');assert(bar.every(b=>Math.abs(b.y-bar[0].y)<1),'single row');
  if(mobile){
    const cards=await page.locator('#menu .ship-option').evaluateAll(es=>es.map(e=>({height:e.getBoundingClientRect().height})));
    assert(cards.every(c=>c.height<=101 && c.height>=70),'compact mobile cards independent of intrinsic images');
    assert(cards.every(c=>Math.abs(c.height-cards[0].height)<1),'equal mobile rows');
    assert(!(await page.locator('#menu').evaluate(e=>e.scrollWidth>e.clientWidth+1)),'no horizontal menu overflow');
  }
  if(!mobile || width>height){
    for(const selector of ['.cinematic-menu__brand-logo','#start','#menu-help','.cinematic-menu__settings','.cinematic-menu__ship-preview-region','.cinematic-menu__ship-selector'])assert(contained(await rect(selector)),selector+' contained');
    if(mobile)assert((await rect('.cinematic-menu__ship-preview-region')).y>=bar[0].bottom,'preview clears lobby');
  }
  reports.push({width,height,mobile,locale,bar,settingsBorder:await page.locator('.cinematic-menu__settings').evaluate(e=>getComputedStyle(e).borderWidth)});
  if(!mobile&&width===1280&&locale==='pt-BR'){
   for(const [selector,name] of [['#start','start'],['.cinematic-menu__settings > summary','settings'],['#menu-help','controls'],['#menu .ship-option:not(.active)','ship']]){
    const before=await rect(selector);await page.locator(selector).first().hover();await page.waitForTimeout(200);assert.deepEqual(await rect(selector),before,'no hover layout shift');await page.screenshot({path:`${out}/${name}-hover.png`});
   }
   await page.locator('#menu-offline').click();assert.match(await page.locator('#fullscreen-hint-text').textContent(),/Em breve/);await shot('offline');await page.locator('#fullscreen-hint-close').click();
  }
  await page.locator('#menu-help').click();await page.waitForSelector('#ui.help-open');
  assert(contained(await rect('#controls-help-close')),'HELP close contained');
  assert.equal(await page.locator('.weapon-test-help').count(),0);
  assert(!(await page.locator('#help-invert-y-info').isVisible()),'HELP tooltip hidden until requested');
  const beforeY=await page.locator('#help-invert-y').isChecked();
  await page.locator('[data-info="help-invert-y-info"]').click();await shot(`tooltip-${locale}`);
  const info=await rect('[data-info="help-invert-y-info"]'), tooltip=await rect('#help-invert-y-info');
  assert(tooltip.y>=info.bottom,'HELP tooltip opens below its trigger');
  assert(contained(tooltip),'HELP tooltip contained');
  assert(await page.locator('#help-invert-y-info').evaluate(e=>{const r=e.getBoundingClientRect();return [.25,.5,.75].every(y=>e.contains(document.elementFromPoint(r.x+r.width*.5,r.y+r.height*y)));}),'tooltip paints above the controls content');
  assert.equal(await page.locator('#help-invert-y').isChecked(),beforeY,'info does not toggle flight preference');
  await page.locator('[data-info="help-invert-y-info"]').click();await page.mouse.move(1,1);
  await shot(`help-${locale}`);
  if(!mobile&&width===1280&&locale==='pt-BR'){
    await page.locator('.controls-help-grid kbd').first().hover();await page.screenshot({path:`${out}/keycap-hover.png`});
    await page.locator('#controls-help-fullscreen').click();await page.waitForTimeout(250);
    reports.push({fullscreen:await page.evaluate(()=>!!document.fullscreenElement)});
    if(await page.evaluate(()=>!!document.fullscreenElement))await page.locator('#controls-help-fullscreen').click();
  }

  await page.locator('#controls-help-close').click();
  if(mobile){
    await page.locator('#menu').evaluate(e=>e.scrollTop=0);
    const summary=page.locator('.cinematic-menu__settings > summary');
    await summary.click();assert(contained(await rect('.cinematic-menu__settings-body')),'mission settings contained');await shot(`settings-${locale}`);await summary.click();
    for(const card of await page.locator('#menu .ship-option').all()){await card.scrollIntoViewIfNeeded();const b=await card.boundingBox();assert(b.y>=-1&&b.y+b.height<=height+1,'each mobile card reachable');}
    await shot(`cards-scrolled-${locale}`);await page.locator('#menu').evaluate(e=>e.scrollTop=0);
  }
 }
 if(process.env.UI_ROTATIONS && [1280,1920].includes(width)){
  for(const ship of ['lego','classic','joy','fran']){
   await page.locator(`#menu [data-ship="${ship}"]`).click();
   const start=await page.evaluate(()=>window.__STELLAR_ABYSS_RENDER_LAB__.menuPreview().time),samples=[];
   for(let i=0;i<=12;i++){
    await page.waitForFunction(t=>window.__STELLAR_ABYSS_RENDER_LAB__.menuPreview().time>=t,start+i*1.25,{timeout:90000,polling:500});
    const f=await page.evaluate(()=>window.__STELLAR_ABYSS_RENDER_LAB__.menuPreview());
    const xs=f.bounds.map(v=>v[0]),ys=f.bounds.map(v=>v[1]);
    const b={x:Math.min(...xs),right:Math.max(...xs),y:Math.min(...ys),bottom:Math.max(...ys)};
    assert(b.x>=f.preview.x-1&&b.right<=f.preview.right+1&&b.y>=f.preview.y-1&&b.bottom<=f.preview.bottom+1,`${ship} swept bounds`);
    samples.push({time:f.time,bounds:b,preview:f.preview});if(i%6===0)await shot(`${ship}-turn-${i}`);
   }reports.push({width,height,ship,samples});
  }
 }
 if(process.env.UI_LAYOUT_ONLY){await page.close();continue;}
 await page.waitForFunction(()=>window.__menuAudioProbe.starts.length===1,null,{timeout:20000});
 reports.push({width,height,audioBeforeLaunch:await page.evaluate(()=>window.__menuAudioProbe)});
 assert.equal((await page.evaluate(()=>window.__menuAudioProbe)).contexts,1,'one AudioContext');
 await page.locator('#start').click();await page.waitForSelector('#intro:not(.hidden)');
 await page.waitForTimeout(1700);await shot('launch');
 await page.waitForFunction(()=>/^[123]$/.test(document.querySelector('#countdown').textContent),null,{timeout:15000});await shot('countdown');
 const launch=await page.locator('.launch-briefing').evaluate(e=>({border:getComputedStyle(e).borderWidth,background:getComputedStyle(e).background,ring:getComputedStyle(document.querySelector('#countdown')).background}));reports.push({width,height,launch});
 assert.equal(launch.border,'0px','launch keeps translucent background without a frame');
 assert((await page.evaluate(()=>window.__menuAudioProbe)).stops.length>=1,'menu audio fades on launch');
 await page.waitForFunction(()=>document.querySelector('#ui').classList.contains('in-flight')&&document.querySelector('#intro').classList.contains('hidden'),null,{timeout:90000,polling:500});
 if(mobile)await page.locator('#touch-pause').click();else await page.keyboard.press('Escape');
 await page.waitForSelector('#ui.pause-open');
 for(const locale of ['en-US','pt-BR']){
  await page.locator(`#pause [data-locale="${locale}"]`).click();await page.locator('.pause-panel').evaluate(e=>e.scrollTop=0);
  assert(!(await page.locator('#pause-invert-y-info').isVisible()),'pause tooltip hidden until requested');
  await shot(`pause-${locale}`);
  const panel=await rect('.pause-panel');assert(contained(panel),'pause contained');
  const geometry=await page.locator('.pause-panel').evaluate(e=>({height:e.clientHeight,scroll:e.scrollHeight,cards:[...e.querySelectorAll('.ship-option')].map(x=>{const r=x.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height};})}));
  assert(geometry.cards.every(c=>Math.abs(c.h-geometry.cards[0].h)<1),'same card height');
  if(mobile)assert(geometry.cards.every(c=>c.h<=88),'restore compact touch pause cards');
  if(!mobile)assert(geometry.scroll<=geometry.height+1,'no desktop pause scroll');
  reports.push({width,height,mobile,locale,pause:geometry});
  if(mobile&&locale==='pt-BR'){
    if(!(await page.locator('#pause-audio').evaluate(e=>e.open)))await page.locator('#pause-audio > summary').click();
    for(const slider of await page.locator('#pause input[data-audio]').all()){await slider.scrollIntoViewIfNeeded();const b=await slider.boundingBox();assert(b.y>=-1&&b.y+b.height<=height+1,'audio slider reachable');}
    await shot('pause-audio');
  }
  await page.locator('#restart-pause').scrollIntoViewIfNeeded();assert(contained(await rect('#restart-pause')),'restart reachable');
 }
 if(width===1280){
  await page.locator('#pause [data-ship="fran"]').click();await page.locator('#pause-help').hover();await page.screenshot({path:out+'/pause-hover.png'});
 }
 await page.locator('#resume').click();await page.waitForFunction(()=>!document.querySelector('#ui').classList.contains('pause-open'));
 await page.close();
}
}finally{await browser.close();await writeFile(`${out}/report.json`,JSON.stringify({reports,errors,missing:requests},null,2));console.log(JSON.stringify({output:out,reports:reports.length,errors,missing:requests}));}

if(errors.length || requests.length) process.exitCode=1;
