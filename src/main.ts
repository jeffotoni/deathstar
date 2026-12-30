import './style.css';
import './readability.css';
import { createEngine } from './core/Engine';
import { t } from './localization/i18n';
import { readPerformanceTestOptions } from './core/PerformanceDiagnostics';

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const ui = document.querySelector<HTMLDivElement>('#ui')!;
const perfOptions = readPerformanceTestOptions(location.search);
if (perfOptions.enabled) {
  performance.mark('stellar:jsEntry');
  window.__STELLAR_PERF_ERRORS__ = [];
  const recordError = (message: string) => {
    const errors = window.__STELLAR_PERF_ERRORS__!;
    errors.push(message.slice(0, 2000));
    if (errors.length > 100) errors.splice(0, errors.length - 100);
  };
  window.addEventListener('error', event => {
    const target = event.target as (EventTarget & { src?: string; href?: string }) | null;
    recordError(event.message || `resource error: ${target?.src ?? target?.href ?? 'unknown target'}`);
  });
  window.addEventListener('unhandledrejection', event => recordError(String(event.reason)));
  canvas.addEventListener('webglcontextlost', () => recordError('webglcontextlost'));
  canvas.addEventListener('webglcontextrestored', () => recordError('webglcontextrestored'));
  const originalConsoleError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    recordError(args.map(value => value instanceof Error ? value.message : String(value)).join(' '));
    originalConsoleError(...args);
  };
}

function mountPerformancePanel() {
  if (!perfOptions.enabled) return;
  type DiagnosticsApi = {
    snapshot: () => { fpsAverage: number; render: { width: number; height: number }; measurement: { active: boolean; elapsedMs: number }; sampleCount: number };
    exportJson: () => string;
    download: () => boolean;
    startMeasurement: () => void;
  };
  const api = window.__STELLAR_PERF_DIAGNOSTICS__ as DiagnosticsApi | undefined;
  if (!api) return;
  const panel = document.createElement('aside');
  panel.className = 'perf-diagnostics-panel';
  panel.setAttribute('aria-label', 'Diagnóstico de performance');
  const status = document.createElement('div');
  status.className = 'perf-diagnostics-status';
  status.textContent = 'Medição ainda não iniciada';
  const start = document.createElement('button');
  start.type = 'button';
  start.textContent = 'INICIAR MEDIÇÃO';
  start.addEventListener('click', () => {
    api.startMeasurement();
    start.textContent = 'REINICIAR MEDIÇÃO';
    updateStatus();
  });
  const exportButton = document.createElement('button');
  exportButton.type = 'button';
  exportButton.textContent = 'EXPORTAR JSON';
  exportButton.addEventListener('click', () => {
    if (!api.download()) showManualJson();
  });
  const manualButton = document.createElement('button');
  manualButton.type = 'button';
  manualButton.textContent = 'EXIBIR JSON PARA CÓPIA';
  const manual = document.createElement('textarea');
  manual.className = 'perf-diagnostics-json';
  manual.setAttribute('aria-label', 'JSON de diagnóstico para cópia manual');
  manual.readOnly = true;
  manual.hidden = true;
  const showManualJson = () => {
    manual.value = api.exportJson();
    manual.hidden = false;
    manualButton.textContent = 'ATUALIZAR JSON PARA CÓPIA';
    manual.focus();
    manual.select();
  };
  manualButton.addEventListener('click', showManualJson);
  panel.append(status, start, exportButton, manualButton, manual);
  document.body.append(panel);
  const updateStatus = () => {
    const data = api.snapshot();
    const elapsed = data.measurement.elapsedMs / 1000;
    const fps = data.sampleCount > 0 ? `${data.fpsAverage.toFixed(1)} FPS` : 'FPS aguardando amostras';
    status.textContent = data.measurement.active
      ? `${fps} · ${data.render.width}×${data.render.height} · ${elapsed.toFixed(1)} s · ${data.sampleCount} amostras`
      : `Resolução ${data.render.width}×${data.render.height} · toque em iniciar`;
  };
  window.setInterval(updateStatus, 500);
}
ui.innerHTML = `<div class="centered"><div class="eyebrow">${t('brand.name')} / ${t('brand.sub')}</div><h2>${t('boot.title')}</h2><p>${t('boot.text')}</p></div>`;
try {
  if (perfOptions.enabled) performance.mark('stellar:engineInitStart');
  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
  const { engine, backend } = await createEngine(canvas);
  if (perfOptions.enabled) performance.mark('stellar:engineInitEnd');
  const status = ui.querySelector('p');
  if (status) status.textContent = `${t('boot.text')} · ${backend}`;
  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
  if (perfOptions.enabled) performance.mark('stellar:gameChunkLoadStart');
  const { Game } = await import('./core/Game');
  if (perfOptions.enabled) performance.mark('stellar:gameChunkLoadEnd');
  if (perfOptions.enabled) performance.mark('stellar:sceneConstructionStart');
  new Game(engine, canvas, backend);
  if (perfOptions.enabled) performance.mark('stellar:gameConstructed');
  mountPerformancePanel();
} catch (error) {
  if (perfOptions.enabled) window.__STELLAR_PERF_ERRORS__?.push(error instanceof Error ? error.message : String(error));
  console.error(error);
  ui.innerHTML = `<div class="centered"><h2>${t('boot.error')}</h2><p id="error-detail"></p><button class="primary" onclick="location.reload()">${t('boot.retry')}</button></div>`;
  document.querySelector('#error-detail')!.textContent = error instanceof Error ? error.message : String(error);
}
