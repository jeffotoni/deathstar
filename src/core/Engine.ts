import { AbstractEngine, Engine, WebGPUEngine } from '@babylonjs/core';
import { readPerformanceTestOptions } from './PerformanceDiagnostics';
import { isTouchDevice, resolveGraphicsQuality, type GraphicsQualitySettings } from './GraphicsQuality';

/**
 * Keep CSS and internal render dimensions at the same aspect ratio while
 * avoiding the previous mobile undersampling. Touch devices may use up to 2x
 * CSS resolution, bounded by a 2 MP budget; desktop keeps its prior scaling.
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
  if (isTouchDevice()) {
    const pixelBudgetRatio = Math.sqrt(profile.pixelBudget / (cssWidth * cssHeight));
    const renderRatio = Math.max(profile.minRenderRatio, Math.min(profile.maxRenderRatio, dpr, pixelBudgetRatio));
    engine.setHardwareScalingLevel(1 / (renderRatio * readPerformanceTestOptions(location.search).resolutionScale));
  } else {
    engine.setHardwareScalingLevel(Math.max(1, dpr / 1.5));
  }
  engine.resize();
}

/** Mobile starts with a bounded pixel budget and scales only after sustained frame-time evidence. */
export class AdaptiveRenderQuality {
  private elapsed = 0;
  private slowWindows = 0;
  private fastWindows = 0;
  private readonly profile: GraphicsQualitySettings;
  private readonly mobile = isTouchDevice();
  private readonly diagnosticsFreeze = readPerformanceTestOptions(location.search).enabled;
  constructor(private readonly engine: AbstractEngine) { this.profile = resolveGraphicsQuality(location.search, engine); }
  update(dt: number, fps: number) {
    if (!this.mobile || this.diagnosticsFreeze) return false;
    this.elapsed += Math.min(dt, .1);
    if (this.elapsed < 2) return false;
    this.elapsed = 0;
    if (fps > 0 && fps < 29) { this.slowWindows++; this.fastWindows = 0; }
    else if (fps >= 38) { this.fastWindows++; this.slowWindows = 0; }
    else { this.slowWindows = 0; this.fastWindows = 0; }
    const resolutionScale = readPerformanceTestOptions(location.search).resolutionScale;
    const currentRatio = 1 / Math.max(.01, this.engine.getHardwareScalingLevel() * resolutionScale);
    if (this.slowWindows >= 2 && currentRatio > this.profile.minRenderRatio) {
      const nextRatio = Math.max(this.profile.minRenderRatio, currentRatio / 1.12);
      this.engine.setHardwareScalingLevel(1 / (nextRatio * resolutionScale));
      this.engine.resize(); this.slowWindows = 0; return true;
    }
    if (this.fastWindows >= 8 && currentRatio < this.profile.maxRenderRatio) {
      const nextRatio = Math.min(this.profile.maxRenderRatio, currentRatio * 1.06);
      this.engine.setHardwareScalingLevel(1 / (nextRatio * resolutionScale));
      this.engine.resize(); this.fastWindows = 0; return true;
    }
    return false;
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
