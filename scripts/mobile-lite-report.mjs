/** Summarize measured samples without treating emulation or estimates as phone data. */
import { readFile, writeFile } from 'node:fs/promises';
const root = 'artifacts/mobile-lite/comparison';
const rows = JSON.parse(await readFile(`${root}/report.json`, 'utf8'));
const median = values => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const summary = (group, get) => {
 const values = rows.filter(r => r.name.startsWith(group + '-')).map(get).filter(Number.isFinite);
 return values.length ? { median: median(values), minimum: Math.min(...values), maximum: Math.max(...values), samples: values.length } : null;
};
const paths = {
 menuMs: r => r.menuWallMs, launchMs: r => r.launchWallMs,
 fps: r => r.staticRender.fpsAverage,
 frameP50: r => r.staticRender.frameTimeMs.p50, frameP95: r => r.staticRender.frameTimeMs.p95, frameP99: r => r.staticRender.frameTimeMs.p99,
 drawCalls: r => r.staticRender.scene.drawCalls,
 legacyTriangleCensus: r => r.staticRender.scene.triangles,
 submittedTriangles: r => r.staticRender.scene.submittedTriangles,
 activeMeshes: r => r.staticRender.scene.activeMeshes,
 totalMeshes: r => r.staticRender.scene.totalMeshes,
 geometries: r => r.staticRender.scene.geometries,
 totalMaterials: r => r.staticRender.scene.materials,
 totalTextures: r => r.staticRender.scene.textures,
 activeMaterials: r => r.staticRender.scene.activeMaterials,
 activeTextures: r => r.staticRender.scene.activeTextures,
 activeEffects: r => r.staticRender.scene.particlesActive,
 proceduralTexturePixels: r => r.staticRender.scene.proceduralTexturePixels,
 jsHeapBytesSnapshot: r => r.staticRender.memory?.usedJSHeapSize,
 requestedFileBodyBytes: r => r.fileBytes,
 requestedJavaScriptBodyBytes: r => Object.entries(r.files).filter(([name]) => name.endsWith('.js')).reduce((sum, [, bytes]) => sum + bytes, 0),
 combatFrameP95: r => r.combat.frameTimeMs.p95,
 combatFrameP99: r => r.combat.frameTimeMs.p99,
 combatDrawCalls: r => r.combat.scene.drawCalls,
 combatProjectiles: r => r.combat.scene.projectilesActive,
};
const metrics = Object.fromEntries(Object.entries(paths).map(([name, get]) => [name, { before: summary('before', get), after: summary('after', get) }]));
const report = { environment: JSON.parse(await readFile('artifacts/mobile-lite/environment.json', 'utf8')), metrics,
 notes: ['Static initial view is the controlled comparison. Combat entity counts vary; no exact improvement percentage from those samples.', 'FPS is near the computer display/headless cadence in both builds.', 'Legacy triangle census omits thin instances; submittedTriangles is not available in the original baseline.', 'Intercepted file body sizes are not compressed network transfer measurements.', 'Heap snapshots depend on garbage collection; they do not establish absence of leaks.', 'GPU memory and physical-phone results are unavailable.'],
 backends: rows.filter(r => r.name.includes('webgpu') || r.name.includes('desktop-final')).map(r => ({ name: r.name, backend: r.resources?.backend, errors: r.errors })),
};
await writeFile('artifacts/mobile-lite/comparison-summary.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify({ samples: rows.length, errors: rows.flatMap(r => r.errors), output: 'artifacts/mobile-lite/comparison-summary.json' }));

// Summaries retain real durations and distinguish rolling windows from a full
// session average. Interrupted diagnostic runs are never labeled completed.
const stability = [];
for (const file of ['extended/baseline-soak-latest.json', 'extended/lite-soak-interrupted.json', 'final/final-soak.json', 'final/final-normal-progression.json']) {
 let r;
 try { r = JSON.parse(await readFile(`artifacts/mobile-lite/${file}`, 'utf8')); }
 catch (error) { if (error.code === 'ENOENT') continue; throw error; }
 const samples = r.soak.samples, last = samples.at(-1)?.snapshot;
 const range = get => { const values = samples.map(s => get(s.snapshot)).filter(Number.isFinite); return values.length ? { minimum: Math.min(...values), maximum: Math.max(...values) } : null; };
 const stages = [...new Map(samples.flatMap(s => s.snapshot.events || []).filter(e => /^stage /.test(e.name)).map(e => [`${e.session}:${e.name}`, e])).values()];
 stability.push({ name: r.name, file, requestedSeconds: r.soak.requestedSeconds, measuredSeconds: r.soak.elapsedSeconds,
  completed: !r.termination && r.soak.elapsedSeconds >= r.soak.requestedSeconds, termination: r.termination || null,
  automaticRestarts: r.soak.automaticRestarts, samples: samples.length, rollingFps: range(s => s.fpsAverage),
  rollingP95: range(s => s.frameTimeMs.p95), rollingP99: range(s => s.frameTimeMs.p99),
  finalFrameBudget: last?.frameBudget, finalResources: last?.scene, stages,
  unloadedCheckpoints: samples.filter(s => s.snapshot.scene.regions.loaded.length === 0).map(s => ({ seconds: s.wallSeconds, session: s.snapshot.scene.sessionGeneration, materials: s.snapshot.scene.materials, textures: s.snapshot.scene.textures, geometries: s.snapshot.scene.geometries, meshes: s.snapshot.scene.totalMeshes })),
  errors: r.errors, note: 'Headless desktop GPU, emulated mobile. FPS/percentiles use bounded rolling windows, not a full-session average. Scene resources depend on loaded regions and live entities.' });
}
await writeFile('artifacts/mobile-lite/stability-summary.json', JSON.stringify(stability, null, 2));
