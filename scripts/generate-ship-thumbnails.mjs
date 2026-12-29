import { chromium } from '@playwright/test';
import { writeFile, mkdir } from 'node:fs/promises';

const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1000, height: 700 }, deviceScaleFactor: 2 });
const baseUrl = process.env.SMOKE_URL ?? 'http://127.0.0.1:5175';
await page.route('**/src/main.ts*', async route => {
  const response = await route.fetch();
  const source = (await response.text()).replace('new Game(engine, canvas, backend)', '(window.__thumbnailGame = new Game(engine, canvas, backend))');
  await route.fulfill({ response, body: source });
});
try {
  await page.goto(`${baseUrl}/?renderer=webgl`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => Boolean(window.__thumbnailGame));
  for (const [variant, file] of [['lego', 'arthur-comet'], ['classic', 'gael-ray'], ['joy', 'joy'], ['fran', 'fran']]) {
    if (process.env.SHIP && process.env.SHIP !== variant) continue;
    await page.locator(`#menu [data-ship="${variant}"]`).click();
    await page.waitForFunction(variant => window.__thumbnailGame.player.variant === variant, variant);
    await page.evaluate(() => {
      const game = window.__thumbnailGame;
      game.engine.stopRenderLoop();
      game.scene.meshes.forEach(mesh => {
        let node = mesh;
        let isShip = false;
        while (node) { if (node === game.player.root) { isShip = true; break; } node = node.parent; }
        mesh.setEnabled(isShip && !mesh.name.includes('shield') && !mesh.name.includes('muzzle flash'));
      });
      game.player.visual.getChildMeshes().filter(mesh => mesh.name === 'thruster').forEach(mesh => {
        const material = mesh.material;
        if (material && 'emissiveColor' in material && material.emissiveColor) material.emissiveColor.scaleInPlace(0.28);
      });
      game.scene.clearColor.set(0, 0, 0, 0);
      game.scene.effectLayers.slice().forEach(layer => layer.dispose());
      game.camera.position.set(10, 7, 15);
      game.camera.setTarget(new game.camera.position.constructor(0, 0, 0));
      game.player.position.set(0, 0, 0);
      game.player.root.rotationQuaternion = null;
      game.player.root.rotation.set(0.58, 0.12, -0.08);
      game.scene.render();
      document.querySelector('#ui').style.display = 'none';
      document.body.style.background = 'transparent';
      document.documentElement.style.background = 'transparent';
    });
    if (variant === 'joy' || variant === 'fran') {
      const evidenceDir = `docs/evidence/project-${variant}`;
      await mkdir(evidenceDir, { recursive: true });
      const original = await page.evaluate(() => ({ camera: window.__thumbnailGame.camera.position.asArray(), rotation: window.__thumbnailGame.player.root.rotation.asArray() }));
      for (const [name, position] of [['front',[0,2,15]],['side',[15,2,0]],['top',[0,16,.01]],['rear',[0,2,-15]]]) {
        const metrics = await page.evaluate(position => {
          const g=window.__thumbnailGame, V=g.camera.position.constructor;
          g.player.root.rotation.set(0,0,0); g.camera.position.copyFromFloats(...position); g.camera.setTarget(V.Zero()); g.scene.render();
          const meshes=g.player.visual.getChildMeshes().filter(mesh=>mesh.isEnabled());
          return { meshes:meshes.length, vertices:meshes.reduce((n,m)=>n+m.getTotalVertices(),0), triangles:meshes.reduce((n,m)=>n+m.getTotalIndices()/3,0) };
        },position);
        await page.screenshot({ path:`${evidenceDir}/${name}.png`, omitBackground:true });
        await writeFile(`${evidenceDir}/geometry.json`,JSON.stringify(metrics,null,2));
      }
      await page.evaluate(original => {const g=window.__thumbnailGame;g.player.root.rotation.copyFromFloats(...original.rotation);g.camera.position.copyFromFloats(...original.camera);g.camera.setTarget(new g.camera.position.constructor(0,0,0));g.scene.render();},original);
    }
    const canvas = page.locator('#game');
    const box = await canvas.boundingBox();
    if (!box) throw new Error('Babylon canvas is not measurable');
    const screenshot = await page.screenshot({ omitBackground: true, clip: { x: box.x + box.width * .28, y: box.y + box.height * .24, width: box.width * .44, height: box.height * .52 } });
    const trimmed = await page.evaluate(async base64 => {
      const image = new Image();
      image.src = `data:image/png;base64,${base64}`;
      await image.decode();
      const source = document.createElement('canvas');
      source.width = image.naturalWidth; source.height = image.naturalHeight;
      const sourceContext = source.getContext('2d', { willReadFrequently: true });
      if (!sourceContext) throw new Error('Could not inspect thumbnail alpha bounds');
      sourceContext.drawImage(image, 0, 0);
      const { data, width, height } = sourceContext.getImageData(0, 0, source.width, source.height);
      let left = width, top = height, right = -1, bottom = -1;
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        if (data[(y * width + x) * 4 + 3] < 8) continue;
        left = Math.min(left, x); top = Math.min(top, y); right = Math.max(right, x); bottom = Math.max(bottom, y);
      }
      if (right < left || bottom < top) throw new Error('Rendered ship thumbnail is fully transparent');
      const padding = Math.ceil(Math.max(right - left + 1, bottom - top + 1) * 0.035);
      left = Math.max(0, left - padding); top = Math.max(0, top - padding);
      right = Math.min(width - 1, right + padding); bottom = Math.min(height - 1, bottom + padding);
      const output = document.createElement('canvas');
      output.width = right - left + 1; output.height = bottom - top + 1;
      output.getContext('2d')?.drawImage(source, left, top, output.width, output.height, 0, 0, output.width, output.height);
      return { dataUrl: output.toDataURL('image/png'), source: [width, height], bounds: [left, top, right, bottom], output: [output.width, output.height] };
    }, screenshot.toString('base64'));
    await writeFile(`public/images/ships/${file}.png`, Buffer.from(trimmed.dataUrl.split(',')[1], 'base64'));
    console.log(`${file}: source ${trimmed.source.join('x')}, alpha crop ${trimmed.bounds.join(',')}, output ${trimmed.output.join('x')}`);
    await page.evaluate(() => { document.querySelector('#ui').style.display = ''; });
  }
  console.log('Generated ship thumbnails from the live Babylon player meshes.');
} finally { await browser.close(); }
