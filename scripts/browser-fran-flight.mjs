import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';

const backend = process.env.FRAN_BACKEND ?? 'webgl';
const output = `docs/evidence/project-fran/${backend}`;
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const cases = [
  { name: 'desktop', viewport: { width:1440, height:900 }, isMobile:false, hasTouch:false },
  { name: 'portrait', viewport: { width:390, height:844 }, isMobile:true, hasTouch:true },
  { name: 'landscape', viewport: { width:844, height:390 }, isMobile:true, hasTouch:true },
];
const results=[];
try {
  await mkdir(output,{recursive:true});
  for (const {name,...options} of cases) {
    const context=await browser.newContext(options);
    const page=await context.newPage();
    const errors=[], httpErrors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('response',response=>{if(response.status()>=400) httpErrors.push({status:response.status(),url:response.url()});});
    // Test-only access for read-only assertions; selection and flight use the UI.
    await page.route('**/src/main.ts*',async route=>{
      const response=await route.fetch();
      const source=(await response.text()).replace('new Game(engine, canvas, backend)','(window.__franGame = new Game(engine, canvas, backend))');
      await route.fulfill({response,body:source});
    });
    try {
      await page.goto(`${process.env.SMOKE_URL ?? 'http://127.0.0.1:5175'}/?renderer=${backend}`,{waitUntil:'networkidle'});
      await page.waitForFunction(()=>Boolean(window.__franGame));
      await page.locator('#menu [data-ship="fran"]').click();
      await page.waitForFunction(()=>window.__franGame.player.variant==='fran');
      const menuSource=await page.locator('#menu [data-ship="fran"] img').getAttribute('src');
      assert.ok(menuSource.endsWith('images/ships/fran.png'));
      await page.screenshot({path:`${output}/${name}-menu.png`});
      await page.locator('#start').click();
      await page.waitForFunction(()=>window.__franGame.state==='playing',{},{timeout:30000});
      await page.waitForTimeout(1000);
      const observation=await page.evaluate(()=>new Promise(resolve=>{
        const g=window.__franGame, intervals=[];let previous=performance.now();
        const observer=g.scene.onAfterRenderObservable.add(()=>{
          const now=performance.now();intervals.push(now-previous);previous=now;
          if(intervals.length<120)return;
          g.scene.onAfterRenderObservable.remove(observer);
          const sorted=[...intervals].sort((a,b)=>a-b),mean=intervals.reduce((a,b)=>a+b,0)/intervals.length;
          resolve({samples:intervals.length,meanFrameMs:mean,p95FrameMs:sorted[Math.floor(sorted.length*.95)],observedFps:1000/mean,
            totalMeshes:g.scene.meshes.length,activeMeshes:g.scene.getActiveMeshes().length,materials:g.scene.materials.length,
            modelMeshes:g.player.visual.getChildMeshes().filter(m=>m.name.startsWith('fran ')).map(m=>m.name),
            renderer:window.__STELLAR_ABYSS_RENDER_DIAGNOSTICS__});
        });
      }));
      assert.equal(observation.modelMeshes.length,6,'Fran factory must reach the actual gameplay scene');
      await page.screenshot({path:`${output}/${name}-flight.png`});
      if(name==='desktop') {
        await page.keyboard.down('ArrowRight');await page.waitForTimeout(300);await page.keyboard.up('ArrowRight');
        await page.screenshot({path:`${output}/${name}-turn.png`});
        await page.mouse.move(options.viewport.width/2,options.viewport.height/2);
        await page.mouse.down();await page.waitForTimeout(170);
        await page.screenshot({path:`${output}/${name}-lasers.png`});await page.mouse.up();
        await page.keyboard.press('v');
      } else { await page.locator('#touch-shield').tap(); }
      await page.screenshot({path:`${output}/${name}-shield.png`});
      if(name==='desktop')await page.keyboard.press('Escape');
      else await page.locator('#touch-pause').tap();
      await page.locator('#pause').waitFor({state:'visible'});
      const pauseSource=await page.locator('#pause [data-ship="fran"] img').getAttribute('src');
      assert.equal(pauseSource,menuSource);
      const state=()=>page.evaluate(()=>{
        const g=window.__franGame,p=g.player;
        return {position:p.position.asArray(),orientation:p.root.rotationQuaternion.asArray(),speed:p.speed,hull:p.health.hull,
          shield:p.health.shield,visible:p.shieldVisible,time:g.progression.time,score:g.progression.score,laserCooldown:g.laserCooldown};
      });
      const before=await state();
      await page.locator('#pause [data-ship="joy"]').click();
      await page.locator('#pause [data-ship="fran"]').click();
      assert.deepEqual(await state(),before,'paused model switching preserves runtime state');
      await page.screenshot({path:`${output}/${name}-pause.png`});
      const firing=await page.evaluate(()=>({salvos:window.__franGame.laserSalvos,emitted:window.__franGame.laserShotsEmitted,dropped:window.__franGame.laserShotsDropped}));
      if(name==='desktop'){assert.ok(firing.salvos>0);assert.equal(firing.emitted,firing.salvos*14);assert.equal(firing.dropped,0);}
      await page.locator('#resume').click();
      await page.waitForFunction(()=>window.__franGame.state==='playing');
      results.push({name,observation,firing,menuSource,pauseSource,statePreserved:true,errors,httpErrors});
      assert.equal(errors.length,0,JSON.stringify(errors));
    } catch(error) {
      results.push({name,failed:String(error),errors,httpErrors});
      await page.screenshot({path:`${output}/${name}-failure.png`}).catch(()=>{});
      throw error;
    } finally {await writeFile(`${output}/runtime.json`,JSON.stringify(results,null,2));await context.close();}
  }
} finally {await browser.close();}
console.log(JSON.stringify(results.map(({name,observation,firing,errors,httpErrors})=>({name,backend:observation.renderer.backend,frames:observation.samples,firing,errors,httpErrors})),null,2));
