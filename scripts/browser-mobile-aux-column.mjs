/** Portrait-only auxiliary layout regression. Serves dist-local without a preview. */
import { chromium } from '@playwright/test';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const phase=process.env.AUX_PHASE||'after',out=`artifacts/mobile-aux-column/${phase}`;
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const results=[],errors=[];
const baseline=phase==='after'?JSON.parse(await readFile('artifacts/mobile-aux-column/before/report.json','utf8')).results:[];
try {
 for(const [mobile,locale] of [[true,'pt-BR'],[true,'en-US'],[false,'pt-BR']]) {
  const page=await browser.newPage({viewport:{width:mobile?390:1280,height:mobile?844:720},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1});
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.route('http://stellar.local/**',async route=>{
   const p=decodeURIComponent(new URL(route.request().url()).pathname);
   try{await route.fulfill({body:await readFile(path.resolve('dist-local','.'+(p==='/'?'/index.html':p))),contentType:({'.js':'application/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.mp3':'audio/mpeg'})[path.extname(p)]||'text/html'});}catch{errors.push(`404 ${p}`);await route.fulfill({status:404});}
  });
  await page.goto('http://stellar.local/?renderer=webgl&weaponTest=1');await page.waitForSelector('#start',{timeout:90000});
  await page.locator(`#menu [data-locale="${locale}"]`).click();await page.locator('#start').click();
  await page.waitForFunction(()=>document.querySelector('#intro').classList.contains('hidden')&&document.querySelector('#ui').classList.contains('in-flight'),null,{timeout:60000});
  for(const [width,height] of mobile?[[390,844],[844,390],[375,667],[667,375],[430,932],[932,430],[320,568],[390,844]]:[[1280,720],[1920,1080]]) {
   await page.setViewportSize({width,height});await page.waitForTimeout(400);
   const data=await page.evaluate(()=>{
    const box=e=>{const r=e.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom};};
    const nodes=[...document.querySelectorAll('#touch-actions > button')];
    return {buttons:nodes.map(e=>({id:e.id,...box(e),hit:e.contains(document.elementFromPoint(e.getBoundingClientRect().x+e.clientWidth/2,e.getBoundingClientRect().y+e.clientHeight/2))})),fixed:Object.fromEntries(['.radar-panel','#touch-fire','#touch-plasma','#touch-burst','#touch-joystick','#touch-pause','.mobile-readouts','.weapons','.combat-stats'].map(s=>[s,box(document.querySelector(s))]))};
   });
   const b=baseline.find(x=>x.width===width&&x.height===height&&x.locale===locale&&x.mobile===mobile);
   if(b){assert.deepEqual(data.fixed,b.data.fixed,'radar, weapons and other HUD positions unchanged');if(!mobile)assert.deepEqual(data.buttons,b.data.buttons,'desktop auxiliary layout unchanged');}
   if(mobile&&phase==='after') {
    assert(data.buttons.every(b=>b.w>=44&&b.h>=44&&b.hit),'six usable touch targets');
    assert.deepEqual(data.buttons.map(b=>b.id),['touch-roll-left','touch-roll-right','touch-shield','touch-boost','touch-dodge','touch-target']);
    const byId=Object.fromEntries(data.buttons.map(button=>[button.id,button]));
    if(width<height){
     const right=['touch-target','touch-boost','touch-dodge','touch-shield'].map(id=>byId[id]);
     assert(right.every(b=>b.x===right[0].x),'auxiliary actions use one right column');
     assert(right.every((b,i)=>i===0||b.y>right[i-1].y),'portrait auxiliary order is target, boost, dodge, shield');
     assert(right[0].y>=data.fixed['.radar-panel'].bottom+7,'auxiliary column stays below radar');
     const gaps=right.slice(1).map((b,i)=>b.y-right[i].bottom);assert(Math.max(...gaps)-Math.min(...gaps)<.1,'uniform portrait spacing');
     assert(byId['touch-roll-left'].y<byId['touch-joystick'].y&&byId['touch-roll-right'].y<byId['touch-joystick'].y,'roll buttons stay above joystick');
     assert(byId['touch-roll-left'].x<byId['touch-roll-right'].x,'roll buttons keep left/right order');
    } else {
     assert(byId['touch-roll-left'].y<byId['touch-joystick'].y&&byId['touch-roll-right'].y<byId['touch-joystick'].y,'landscape roll buttons stay above joystick');
     assert(byId['touch-roll-left'].x<byId['touch-roll-right'].x,'landscape roll buttons keep left/right order');
     assert(byId['touch-target'].x>byId['touch-dodge'].x&&byId['touch-shield'].x===byId['touch-target'].x,'shield occupies target column');
     assert(byId['touch-shield'].y>byId['touch-target'].y,'shield sits below target');
    }
    for(const a of data.buttons)for(const s of ['.radar-panel','#touch-fire','#touch-plasma','#touch-burst']){const b=data.fixed[s];assert(!(a.x<b.right&&a.right>b.x&&a.y<b.bottom&&a.bottom>b.y),`${a.id} clears ${s}`);}
   }
   await page.screenshot({path:`${out}/${width}x${height}-${locale}.png`});results.push({width,height,locale,mobile,data});
  }
  if(mobile&&phase==='after'){
   const cdp=await page.context().newCDPSession(page),points=[];
   for(const [i,id] of ['#touch-joystick','#touch-fire','#touch-plasma','#touch-boost'].entries()){const b=await page.locator(id).boundingBox();points.push({id:i+1,x:b.x+b.width/2,y:b.y+b.height/2});}
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points});
   await page.waitForSelector('#touch-boost.active',{timeout:10000});await page.waitForSelector('#touch-plasma.recharging',{timeout:10000});
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await page.waitForFunction(()=>!document.querySelector('#touch-boost').classList.contains('active'));
   await page.waitForSelector('#touch-plasma.ready',{timeout:10000});
  }
  await page.close();console.log(locale,mobile?'mobile':'desktop','passed');
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();await writeFile(`${out}/report.json`,JSON.stringify({phase,results,errors},null,2));console.log(JSON.stringify({phase,cases:results.length,errors}));}
