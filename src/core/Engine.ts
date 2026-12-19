import { AbstractEngine, Engine, WebGPUEngine } from '@babylonjs/core';

const MOBILE_MAX_RENDER_PIXELS = 2_000_000;

function isTouchViewport() {
  return navigator.maxTouchPoints > 0 || 'ontouchstart' in window || matchMedia('(pointer: coarse)').matches;
}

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
  if (isTouchViewport()) {
    const pixelBudgetRatio = Math.sqrt(MOBILE_MAX_RENDER_PIXELS / (cssWidth * cssHeight));
    const renderRatio = Math.max(1, Math.min(2, dpr, pixelBudgetRatio));
    engine.setHardwareScalingLevel(1 / renderRatio);
  } else {
    engine.setHardwareScalingLevel(Math.max(1, dpr / 1.5));
  }
  engine.resize();
}

export async function createEngine(canvas: HTMLCanvasElement): Promise<{ engine: AbstractEngine; backend: string }> {
  if (new URLSearchParams(location.search).get('renderer') !== 'webgl') {
    let gpu: WebGPUEngine | undefined;
    try {
      if (await WebGPUEngine.IsSupportedAsync) {
        gpu = new WebGPUEngine(canvas, { antialias: true, adaptToDeviceRatio: false });
        await gpu.initAsync();
        resizeEngine(gpu, canvas);
        return { engine: gpu, backend: 'WebGPU' };
      }
    } catch (error) {
      console.warn('WebGPU indisponível. Inicializando WebGL2.', error);
      gpu?.dispose();
    }
  }
  const engine = new Engine(canvas, true, { stencil: true, disableWebGL2Support: false }, false);
  if (engine.webGLVersion < 2) {
    engine.dispose();
    throw new Error('Este jogo precisa de WebGL2 ou WebGPU. Ative a aceleração gráfica do navegador.');
  }
  resizeEngine(engine, canvas);
  return { engine, backend: 'WebGL2' };
}
