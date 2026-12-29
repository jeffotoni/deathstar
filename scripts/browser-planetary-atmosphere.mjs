import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const phase=process.env.ATMOSPHERE_PHASE ?? 'after';
const backend=process.env.ATMOSPHERE_BACKEND ?? 'webgl';
const output=`docs/evidence/planetary-atmosphere/${phase}/${backend}`;
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const errors=[],httpErrors=[],frames=[];
let lifecycle,inventory,pixelComparison;
try {
  await mkdir(output,{recursive:true});
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)httpErrors.push({status:r.status(),url:r.url()});});
  await page.route('**/src/main.ts*',async route=>{
    const response=await route.fetch();
    await route.fulfill({response,body:(await response.text()).replace('new Game(engine, canvas, backend)','(window.__atmosphereGame = new Game(engine, canvas, backend))')});
  });
  await page.goto(`${process.env.SMOKE_URL ?? 'http://127.0.0.1:5175'}/?renderer=${backend}&debug`,{waitUntil:'networkidle'});
  await page.waitForFunction(()=>Boolean(window.__atmosphereGame));
  await page.locator('#start').click();
  await page.waitForFunction(()=>window.__atmosphereGame.state==='playing');
  await page.evaluate(()=>{
    const g=window.__atmosphereGame;
    g.engine.stopRenderLoop();
    // Controlled render comparison, not evidence of travel. Leave celestial
    // positions, radii and gameplay data untouched; only move the test camera.
    const allowed=new Set(['Náris','Náris atmosphere','Náris cloud systems','deep space panorama','starfield']);
    for(const mesh of g.scene.meshes)mesh.setEnabled(allowed.has(mesh.name));
    const planet=g.scene.getMeshByName('Náris');planet.rotation.set(-.02,1.92,-.4);
    const clouds=g.scene.getMeshByName('Náris cloud systems');clouds.rotation.set(0,0,0);
    document.querySelector('#ui').style.display='none';
    window.__atmosphereOriginal={cloudMaterial:clouds.material,atmosphereMaterial:g.scene.getMeshByName('Náris atmosphere').material};
    // WebGPU submits its command buffers at endFrame. A bare scene.render()
    // after stopping the loop can produce an empty screenshot with no error.
    window.__renderAtmosphereFrame=()=>{g.engine.beginFrame();g.scene.render();g.engine.endFrame();};
  });
  const modes=[['distant',9000],['approach',5200],['orbital',1520]];
  for(const [name,distance] of modes){
    const snapshot=await page.evaluate(async ({distance,name})=>{
      const g=window.__atmosphereGame,V=g.camera.position.constructor;
      const planet=g.scene.getMeshByName('Náris'),a=g.scene.getMeshByName('Náris atmosphere'),c=g.scene.getMeshByName('Náris cloud systems');
      const center=planet.getAbsolutePosition();
      g.camera.position.copyFrom(center.add(new V(0,.12,-1).normalize().scale(distance)));
      g.camera.setTarget(center.add(new V(0,name==='orbital'?1170:0,0)));
      await g.scene.whenReadyAsync();window.__renderAtmosphereFrame();
      const describe=mesh=>({name:mesh.name,position:mesh.position.asArray(),rotation:mesh.rotation.asArray(),scaling:mesh.scaling.asArray(),vertices:mesh.getTotalVertices(),indices:mesh.getTotalIndices(),
        material:mesh.material.name,materialClass:mesh.material.getClassName(),alpha:mesh.material.alpha,alphaMode:mesh.material.alphaMode,backFaceCulling:mesh.material.backFaceCulling,disableDepthWrite:mesh.material.disableDepthWrite,
        disableLighting:mesh.material.disableLighting,emissive:mesh.material.emissiveColor?.asArray(),textureHasAlpha:mesh.material.diffuseTexture?.hasAlpha,alphaFromDiffuse:mesh.material.useAlphaFromDiffuseTexture,
        compiledDefines:mesh.subMeshes?.[0]?.effect?.defines??null});
      return {name,distance,camera:g.camera.position.asArray(),target:g.camera.getTarget().asArray(),fov:g.camera.fov,renderer:window.__STELLAR_ABYSS_RENDER_DIAGNOSTICS__,meshes:[planet,a,c].map(describe)};
    },{distance,name});
    await page.screenshot({path:`${output}/${name}.png`});frames.push(snapshot);
    if(name==='approach'){
      for(const [label,clouds,atmosphere] of [['no-atmosphere',true,false],['no-clouds',false,true],['surface-only',false,false]]){
        await page.evaluate(({clouds,atmosphere})=>{const g=window.__atmosphereGame;g.scene.getMeshByName('Náris cloud systems').setEnabled(clouds);g.scene.getMeshByName('Náris atmosphere').setEnabled(atmosphere);window.__renderAtmosphereFrame();},{clouds,atmosphere});
        await page.screenshot({path:`${output}/${label}.png`});
      }
      await page.evaluate(()=>{const g=window.__atmosphereGame;g.scene.getMeshByName('Náris cloud systems').setEnabled(true);g.scene.getMeshByName('Náris atmosphere').setEnabled(true);window.__renderAtmosphereFrame();});
    }
  }
  if(phase==='after') {
    const baseline=JSON.parse(await readFile('docs/evidence/planetary-atmosphere/before/webgl/runtime.json','utf8'));
    for(let i=0;i<frames.length;i++) {
      for(const key of ['camera','target','fov','distance'])assert.deepEqual(frames[i][key],baseline.frames[i][key],`same ${key} for before/after`);
      for(let j=0;j<frames[i].meshes.length;j++)for(const key of ['position','rotation','scaling','vertices','indices'])assert.deepEqual(frames[i].meshes[j][key],baseline.frames[i].meshes[j][key],`preserve ${key}`);
    }
    assert.equal(frames[0].meshes[2].textureHasAlpha,true);
    assert.ok(frames[0].meshes[2].compiledDefines.includes('#define ALPHAFROMDIFFUSE'));
    const images=await Promise.all(['approach','no-atmosphere'].map(async name=>(await readFile(`${output}/${name}.png`)).toString('base64')));
    pixelComparison=await page.evaluate(async images=>{
      const pixels=await Promise.all(images.map(async encoded=>{
        const image=new Image();image.src=`data:image/png;base64,${encoded}`;await image.decode();
        const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
        const context=canvas.getContext('2d');context.drawImage(image,0,0);
        return context.getImageData(0,0,image.width,image.height).data;
      }));
      let darker=0,brighter=0,maxIncrease=0;
      for(let i=0;i<pixels[0].length;i+=4){
        const changes=[0,1,2].map(c=>pixels[0][i+c]-pixels[1][i+c]);
        if(changes.some(d=>d < -2))darker++;
        if(changes.some(d=>d > 2))brighter++;
        maxIncrease=Math.max(maxIncrease,...changes);
      }
      return {darkerPixels:darker,brighterPixels:brighter,maxChannelIncrease:maxIncrease,pixelCount:pixels[0].length/4};
    },images);
    assert.ok(pixelComparison.brighterPixels>20,'atmosphere must actually reach the framebuffer');
    assert.ok(pixelComparison.darkerPixels/pixelComparison.pixelCount<.001,'atmosphere must not darken the scene');
    inventory=await page.evaluate(()=>[...window.__atmosphereGame.world.planetVisuals].map(([name,v])=>({name,position:v.mesh.position.asArray(),material:v.mesh.material.name,atmosphere:v.atmosphere?.material.name??null})));
    assert.equal(inventory.find(v=>v.name==='moon')?.atmosphere,null);
    assert.equal(inventory.find(v=>v.name==='Náris moonlet')?.atmosphere,null);
    lifecycle=await page.evaluate(()=>{
      const g=window.__atmosphereGame,id='fronteira-perdida';
      if(g.world.regionResources.has(id))return {skipped:'region already loaded'};
      const count=()=>({meshes:g.scene.meshes.length,materials:g.scene.materials.length,textures:g.scene.textures.length});
      const before=count(),cycles=[],originalMaterials=new Set(g.scene.materials);
      for(let i=0;i<3;i++) {
        g.world.ensureRegionLoaded(id);
        const shaders=g.world.regionResources.get(id).materials.filter(m=>m.getClassName()==='ShaderMaterial').length;
        const loaded=count();g.world.disposeRegion(id);
        const retained=g.scene.materials.filter(m=>!originalMaterials.has(m)).map(m=>({name:m.name,type:m.getClassName()}));
        cycles.push({loaded,unloaded:count(),shaders,retained});
      }
      return {before,cycles};
    });
    if(lifecycle.cycles)for(const cycle of lifecycle.cycles){
      assert.equal(cycle.shaders,1);
      assert.equal(cycle.unloaded.meshes,lifecycle.before.meshes);
      assert.equal(cycle.unloaded.textures,lifecycle.before.textures);
      assert.ok(cycle.retained.every(m=>m.type!=='ShaderMaterial'),'new atmosphere materials must be released');
      // Report unrelated pre-existing retained materials explicitly; never
      // confuse atmosphere cleanup with a clean bill for the whole universe.
      if(cycle.retained.length)console.warn('REGIONAL LIFECYCLE DEBT',JSON.stringify(cycle.retained));
    }
    // Complement the controlled views with normal gameplay, restoring the full
    // scene through a fresh navigation rather than leaving diagnostic isolation on.
    await page.goto(`${process.env.SMOKE_URL ?? 'http://127.0.0.1:5175'}/?renderer=${backend}`,{waitUntil:'networkidle'});
    await page.locator('#start').click();
    await page.waitForFunction(()=>window.__atmosphereGame.state==='playing');
    await page.waitForTimeout(1000);
    await page.screenshot({path:`${output}/gameplay.png`});
  }
  assert.equal(errors.length,0,JSON.stringify(errors));
} finally {await writeFile(`${output}/runtime.json`,JSON.stringify({phase,backend,frames,inventory,lifecycle,pixelComparison,errors,httpErrors},null,2));await browser.close();}
console.log(JSON.stringify({phase,backend,frames:frames.length,errors,httpErrors}));
