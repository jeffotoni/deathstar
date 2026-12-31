import { AbstractEngine, Engine, WebGPUEngine } from '@babylonjs/core';
import { readPerformanceTestOptions } from './PerformanceDiagnostics';
import { renderRatioBounds, RenderRatioController, resolveGraphicsQuality, type GraphicsQualitySettings } from './GraphicsQuality';

// Updated only by the existing resize path; no DOM reads or budget allocation per frame.
const resolutionBounds = new WeakMap<AbstractEngine, ReturnType<typeof renderRatioBounds>>();

/**
 * Keep CSS and internal render dimensions at the same aspect ratio while
 * respecting the selected mobile pixel budget; desktop keeps its prior scaling.
 */
export function resizeEngine(engine: AbstractEngine, canvas: HTMLCanvasElement) {
  const bounds = canvas.getBoundingClientRect();
  const cssWidth = Math.max(1, Math.round(canvas.clientWidth || bounds.width || window.innerWidth));
  const cssHeight = Math.max(1, Math.round(canvas.clientHeight || bounds.height || window.innerHeight));
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const profile = resolveGraphicsQuality(location.search, engine);
  const perfQuery = new URLSearchParams(location.search);
  if (perfQuery.has('perf') && perfQuery.get('perfDpr') === '1') {
    engine.setHardwareScalingLevel(1); engine.resize(); return;
  }
  if (profile.mobile) {
    const bounds = renderRatioBounds(profile, cssWidth, cssHeight, dpr);
    resolutionBounds.set(engine, bounds);
    const renderRatio = bounds.maximum;
    engine.setHardwareScalingLevel(1 / (renderRatio * readPerformanceTestOptions(location.search).resolutionScale));
  } else {
    engine.setHardwareScalingLevel(Math.max(1, dpr / 1.5));
  }
  engine.resize();
}

/** Mobile starts with a bounded pixel budget and scales only after sustained frame-time evidence. */
export class AdaptiveRenderQuality {
  private readonly controller = new RenderRatioController();
  private readonly profile: GraphicsQualitySettings;
  private readonly diagnosticsFreeze = readPerformanceTestOptions(location.search).enabled;
  constructor(private readonly engine: AbstractEngine) { this.profile = resolveGraphicsQuality(location.search, engine); }
  update(dt: number, fps: number) {
    if (!this.profile.mobile || this.diagnosticsFreeze) return false;
    const bounds = resolutionBounds.get(this.engine);
    if (!bounds) return false;
    const { minimum, maximum } = bounds;
    const current = 1 / this.engine.getHardwareScalingLevel();
    const next = this.controller.update(dt, fps, current, minimum, maximum);
    if (Math.abs(next - current) < .001) return false;
    this.engine.setHardwareScalingLevel(1 / next);
    this.engine.resize();
    return true;
  }
}

export async function createEngine(canvas: HTMLCanvasElement): Promise<{ engine: AbstractEngine; backend: string }> {
  const diagnostics = readPerformanceTestOptions(location.search).enabled;
  const antialias = !(diagnostics && new URLSearchParams(location.search).get('perfAA') === 'off');
  const requestedRenderer = new URLSearchParams(location.search).get('renderer')?.toLowerCase() ?? 'auto';
  const forceWebGPU = requestedRenderer === 'webgpu';
  if (requestedRenderer !== 'webgl') {
    let gpu: WebGPUEngine | undefined;
    try {
      if (diagnostics) performance.mark('stellar:webgpuSupportCheckStart');
      const supported = await WebGPUEngine.IsSupportedAsync;
      if (diagnostics) performance.mark('stellar:webgpuSupportCheckEnd');
      if (!supported) {
        if (forceWebGPU) throw new Error('WebGPU is not supported by this browser or graphics adapter.');
      } else {
        if (diagnostics) performance.mark('stellar:webgpuInitStart');
        gpu = new WebGPUEngine(canvas, { antialias, adaptToDeviceRatio: false, premultipliedAlpha: true });
        await gpu.initAsync();
        resizeEngine(gpu, canvas);
        if (diagnostics) performance.mark('stellar:webgpuInitEnd');
        return { engine: gpu, backend: 'WebGPU' };
      }
    } catch (error) {
      if (forceWebGPU) {
        gpu?.dispose();
        throw new Error(`WebGPU was forced but could not be initialized: ${error instanceof Error ? error.message : String(error)}`);
      }
      console.warn('WebGPU indisponível. Inicializando WebGL2.', error);
      gpu?.dispose();
    }
  }
  if (diagnostics) performance.mark('stellar:webgl2InitStart');
  const engine = new Engine(canvas, antialias, { stencil: true, alpha: true, premultipliedAlpha: true, disableWebGL2Support: false }, false);
  if (engine.webGLVersion < 2) {
    engine.dispose();
    throw new Error('Este jogo precisa de WebGL2 ou WebGPU. Ative a aceleração gráfica do navegador.');
  }
  resizeEngine(engine, canvas);
  if (diagnostics) performance.mark('stellar:webgl2InitEnd');
  return { engine, backend: 'WebGL2' };
}
