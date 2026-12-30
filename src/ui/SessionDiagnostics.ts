import { getLocale } from '../localization/i18n';

/** Local-only exports; no dependency on a healthy render loop or secure HTTP. */
export function mountSessionDiagnostics(parent: HTMLElement) {
  if (!new URLSearchParams(location.search).has('perf')) return;
  const pt = getLocale() === 'pt-BR';
  const section = document.createElement('details'); section.className = 'session-diagnostics';
  const summary = document.createElement('summary'); summary.textContent = pt ? 'Diagnóstico local' : 'Local diagnostics';
  const manual = document.createElement('textarea'); manual.readOnly = true; manual.hidden = true;
  manual.setAttribute('aria-label', 'Diagnostics JSON');
  section.append(summary);
  const api = () => window.__STELLAR_PERF_DIAGNOSTICS__ as {
    snapshot(): unknown; recoverSession(): unknown; recoverFailure(): unknown; startMeasurement(): void;
  };
  const start = document.createElement('button'); start.type = 'button';
  start.textContent = pt ? 'Iniciar medição' : 'Start measurement';
  start.onclick = () => {
    api().startMeasurement();
    start.textContent = pt ? 'Reiniciar medição' : 'Restart measurement';
  };
  section.append(start);
  const exports = [
    [pt ? 'Exportar diagnóstico' : 'Export Diagnostics', () => api().snapshot()],
    [pt ? 'Exportar última sessão' : 'Export Last Session', () => api().recoverSession()],
    [pt ? 'Exportar última falha' : 'Export Last Failure', () => api().recoverFailure()],
  ] as const;
  for (const [label, read] of exports) {
    const button = document.createElement('button'); button.type = 'button'; button.textContent = label;
    button.onclick = async () => {
      const json = JSON.stringify(read(), null, 2);
      // Always keep a copyable fallback: Safari downloads can fail silently.
      manual.value = json; manual.hidden = false;
      const file = new File([json], 'stellar-diagnostics.json', { type: 'application/json' });
      try {
        if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return; }
        const url = URL.createObjectURL(file); const link = document.createElement('a');
        link.href = url; link.download = file.name; link.click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
      } catch { manual.focus(); manual.select(); }
    };
    section.append(button);
  }
  const copy = document.createElement('button'); copy.type = 'button'; copy.textContent = pt ? 'Copiar diagnóstico' : 'Copy Diagnostics';
  copy.onclick = async () => {
    manual.value = JSON.stringify(api().snapshot(), null, 2); manual.hidden = false;
    try { await navigator.clipboard.writeText(manual.value); } catch { manual.focus(); manual.select(); }
  };
  section.append(copy, manual); parent.append(section);
}
