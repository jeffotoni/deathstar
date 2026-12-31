import type { AbstractEngine, Scene } from '@babylonjs/core';
import { BUILD_ID } from '../config';

declare global { interface Window { __STELLAR_PERF_ERRORS__?: string[]; __STELLAR_PERF_DIAGNOSTICS__?: unknown } }

export interface PerformanceTestOptions {
  enabled: boolean;
  resolutionScale: number;
  glow: boolean;
  particleScale: number;
  simpleAtmosphere: boolean;
}

export function readPerformanceTestOptions(search: string): PerformanceTestOptions {
  const params = new URLSearchParams(search);
  const enabled = params.has('perf');
  const rawScale = params.get('perfScale');
  const rawParticles = params.get('perfParticles');
  const scaleValue = rawScale === null ? Number.NaN : Number(rawScale);
  const particleValue = rawParticles === null ? Number.NaN : Number(rawParticles);
  return {
    enabled,
    resolutionScale: enabled && Number.isFinite(scaleValue) ? Math.max(.4, Math.min(1, scaleValue)) : 1,
    glow: !(enabled && params.get('perfGlow') === 'off'),
    particleScale: enabled && Number.isFinite(particleValue) ? Math.max(.1, Math.min(1, particleValue)) : 1,
    simpleAtmosphere: enabled && params.get('perfAtmosphere') === 'simple',
  };
}

export function percentile(values: readonly number[], fraction: number) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * fraction) - 1))];
}

/** Only instantiated by ?perf; keeps a bounded frame-time ring and samples scene counters twice a second. */
export class PerformanceDiagnostics {
  private static readonly RECOVERY_KEY = 'stellar-perf-last-snapshot';
  private readonly frameTimes: number[] = [];
  private frameCursor = 0;
  private totalFrameSamples = 0;
  private lastFrame = 0;
  private sampleElapsed = 0;
  private measurementStartedAt: number | null = null;
  private framesOver33 = 0;
  private framesOver50 = 0;
  private framesOver100 = 0;
  private longestFrame = 0;
  private longTaskCount = 0;
  private longTaskDuration = 0;
  private readonly longTaskObserver?: PerformanceObserver;
  private lastSceneSample: Record<string, unknown> = {};
  private readonly history: Record<string, unknown>[] = [];
  private historyElapsed = 0;
  private lastSavedAt: number | null = null;
  private readonly events: Record<string, unknown>[] = [];
  runtime: () => Record<string, unknown> = () => ({});
  private readonly antialiasInfo: { enabled: boolean | null; defaultFramebufferSamples: number | null };
  private readonly previousSession = this.readArchive('stellar-perf-last-snapshot');
  private completedSession: unknown = null;
  event(name: string, context: Record<string, unknown> = {}) {
    this.events.push({ name: name.slice(0, 2000), realMs: performance.now() - this.startedAt, ...context });
    if (this.events.length > 200) this.events.shift();
  }
  private readArchive(key: string): unknown {
    try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; }
  }
  private archive(key: string) {
    try { localStorage.setItem(key, JSON.stringify(this.snapshot())); } catch { /* Optional storage. */ }
  }
  archiveSession() { this.completedSession = this.snapshot(); this.archive('stellar-perf-session'); }
  archiveFailure() { this.archive('stellar-perf-failure'); }
  recoverFailure() { return this.readArchive('stellar-perf-failure'); }
  recoverSession() { return this.completedSession ?? this.previousSession ?? this.readArchive('stellar-perf-session'); }
  private readonly startedAt = performance.now();
  private readonly marks: Record<string, number> = { diagnosticsStart: this.startedAt };
  constructor(private readonly engine: AbstractEngine, private readonly scene: Scene, readonly options: PerformanceTestOptions) {
    const canvas = engine.getRenderingCanvas?.();
    const gl = engine.isWebGPU ? null : canvas?.getContext('webgl2');
    this.antialiasInfo = { enabled: gl?.getContextAttributes()?.antialias ?? null,
      defaultFramebufferSamples: gl ? gl.getParameter(gl.SAMPLES) as number : null };
    if (typeof PerformanceObserver !== 'undefined') {
      try {
        this.longTaskObserver = new PerformanceObserver(list => {
          for (const entry of list.getEntries()) { this.longTaskCount++; this.longTaskDuration += entry.duration; }
        });
        this.longTaskObserver.observe({ entryTypes: ['longtask'] });
      } catch { /* Long Tasks is not available in every browser. */ }
    }
  }
  get frameSampleCount() { return this.totalFrameSamples; }
  dispose() { this.longTaskObserver?.disconnect(); }
  get startupMarks() { return { ...this.marks }; }
  mark(name: string) {
    const elapsed = performance.now() - this.startedAt;
    this.marks[name] = elapsed;
    performance.mark(`stellar:${name}`);
  }
  startMeasurement() {
    this.frameTimes.length = 0;
    this.frameCursor = 0;
    this.totalFrameSamples = 0;
    this.lastFrame = 0;
    this.sampleElapsed = 0;
    this.framesOver33 = 0; this.framesOver50 = 0; this.framesOver100 = 0; this.longestFrame = 0;
    this.measurementStartedAt = performance.now();
    this.history.length = 0;
    this.historyElapsed = 0;
  }
  frame(now: number, dt: number, extras: () => Record<string, unknown>) {
    if (this.lastFrame > 0) {
      const frameTime = now - this.lastFrame;
      this.longestFrame = Math.max(this.longestFrame, frameTime);
      if (frameTime > 33.3) this.framesOver33++;
      if (frameTime > 50) this.framesOver50++;
      if (frameTime > 100) this.framesOver100++;
      if (this.frameTimes.length < 3600) this.frameTimes.push(frameTime);
      else { this.frameTimes[this.frameCursor] = frameTime; this.frameCursor = (this.frameCursor + 1) % this.frameTimes.length; }
      this.totalFrameSamples++;
    }
    this.lastFrame = now;
    this.sampleElapsed += dt;
    if (this.sampleElapsed >= .5) {
      this.sampleElapsed = 0;
      const active = this.scene.getActiveMeshes();
      let triangles = 0;
      for (let i = 0; i < active.length; i++) triangles += (active.data[i]?.getTotalIndices?.() ?? 0) / 3;
      const engine = this.engine as AbstractEngine & { _drawCalls?: { current?: number } };
      const activeMaterials = new Set(active.data.slice(0, active.length).map(mesh => mesh.material).filter(Boolean));
      const activeTextures = new Set([...activeMaterials].flatMap(material => material!.getActiveTextures()));
      const proceduralTextures = this.scene.textures.filter(texture => texture.getClassName() === 'DynamicTexture');
      this.lastSceneSample = {
        activeMeshes: active.length, totalMeshes: this.scene.meshes.length,
        // Legacy census retained for baseline compatibility; it omits thin-instance multiplicity.
        triangles: Math.round(triangles),
        submittedTriangles: Math.round(this.scene.getActiveIndices() / 3),
        triangleMetric: 'Babylon public active-index counter / 3; submitted geometry, not visible pixels',
        activeMaterials: activeMaterials.size, activeTextures: activeTextures.size,
        materials: this.scene.materials.length, textures: this.scene.textures.length,
        renderTargets: this.scene.textures.filter(texture => texture.isRenderTarget).length,
        proceduralTexturePixels: proceduralTextures.reduce((sum, texture) => { const size = texture.getSize(); return sum + size.width * size.height; }, 0),
        drawCalls: engine._drawCalls?.current ?? null, ...extras(),
      };
      this.history.push({ atMs: Math.round(performance.now() - this.startedAt), frameTimeP95: percentile(this.frameTimes, .95), ...this.lastSceneSample });
      if (this.history.length > 180) this.history.shift();
      this.historyElapsed += .5;
      if (this.historyElapsed >= 5) {
        this.historyElapsed = 0;
        this.persistRecovery();
      }
    }
  }
  private persistRecovery() {
    try {
      localStorage.setItem(PerformanceDiagnostics.RECOVERY_KEY, JSON.stringify({ savedAt: new Date().toISOString(), snapshot: this.snapshot() }));
      this.lastSavedAt = Date.now();
    } catch { /* Storage can be unavailable or quota-limited on mobile. */ }
  }
  recoverLast(): unknown {
    try {
      const raw = localStorage.getItem(PerformanceDiagnostics.RECOVERY_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  }
  snapshot() {
    const values = this.frameTimes;
    const mean = values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
    const memory = (performance as Performance & { memory?: { usedJSHeapSize: number; totalJSHeapSize: number; jsHeapSizeLimit: number } }).memory;
    const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    const scripts = resources.filter(entry => /\.js(?:\?|$)/.test(entry.name) || entry.initiatorType === 'script');
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    return {
      build: BUILD_ID, enabled: true, options: this.options, marks: { ...this.marks },
      sampleCount: this.totalFrameSamples,
      measurement: {
        active: this.measurementStartedAt !== null,
        elapsedMs: this.measurementStartedAt === null ? 0 : Math.max(0, performance.now() - this.measurementStartedAt),
      },
      fpsAverage: mean > 0 ? 1000 / mean : 0,
      frameTimeMs: { p50: percentile(values, .50), p95: percentile(values, .95), p99: percentile(values, .99), mean },
      frameBudget: { framesOver33ms: this.framesOver33, framesOver50ms: this.framesOver50, framesOver100ms: this.framesOver100, longestMs: this.longestFrame },
      longTasks: { count: this.longTaskCount, durationMs: this.longTaskDuration },
      render: { width: this.engine.getRenderWidth(), height: this.engine.getRenderHeight(), dpr: devicePixelRatio, scalingLevel: this.engine.getHardwareScalingLevel(), backend: this.engine.getClassName() },
      antialias: this.antialiasInfo,
      scene: this.lastSceneSample,
      events: [...this.events],
      runtime: this.runtime(),
      history: [...this.history],
      recovery: { storageKey: PerformanceDiagnostics.RECOVERY_KEY, lastSavedAt: this.lastSavedAt },
      boot: {
        userMarks: performance.getEntriesByType('mark').filter(entry => entry.name.startsWith('stellar:')).map(entry => ({ name: entry.name, pageTimeMs: entry.startTime })),
        navigation: navigation ? {
          responseStartMs: navigation.responseStart,
          domContentLoadedMs: navigation.domContentLoadedEventEnd,
          loadEventMs: navigation.loadEventEnd,
          transferBytes: navigation.transferSize,
          encodedBytes: navigation.encodedBodySize,
          decodedBytes: navigation.decodedBodySize,
        } : null,
        scriptResources: scripts.map(entry => ({ name: entry.name, transferBytes: entry.transferSize, encodedBytes: entry.encodedBodySize, decodedBytes: entry.decodedBodySize, durationMs: entry.duration })),
        scriptTransferBytes: scripts.reduce((sum, entry) => sum + entry.transferSize, 0),
        scriptDecodedBytes: scripts.reduce((sum, entry) => sum + entry.decodedBodySize, 0),
      },
      memory: memory ? { usedJSHeapSize: memory.usedJSHeapSize, totalJSHeapSize: memory.totalJSHeapSize, limit: memory.jsHeapSizeLimit } : null,
      errors: [...(window.__STELLAR_PERF_ERRORS__ ?? [])],
      exportedAt: new Date().toISOString(),
    };
  }
  exportJson() { return JSON.stringify(this.snapshot(), null, 2); }
  download() {
    try {
      const url = URL.createObjectURL(new Blob([this.exportJson()], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url; link.download = `stellar-perf-${Date.now()}.json`; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return true;
    } catch (error) {
      window.__STELLAR_PERF_ERRORS__?.push(`JSON download failed: ${String(error)}`);
      return false;
    }
  }
}
