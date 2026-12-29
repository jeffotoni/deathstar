import test from 'node:test';
import assert from 'node:assert/strict';
import { PerformanceDiagnostics, percentile, readPerformanceTestOptions } from '../src/core/PerformanceDiagnostics';

test('performance A/B options remain inactive and neutral without ?perf', () => {
  assert.deepEqual(readPerformanceTestOptions(''), {
    enabled: false, resolutionScale: 1, glow: true, particleScale: 1, simpleAtmosphere: false,
  });
  assert.equal(readPerformanceTestOptions('?perfScale=.5&perfGlow=off').enabled, false);
});

test('performance A/B options are independent and bounded when enabled', () => {
  assert.deepEqual(readPerformanceTestOptions('?perf&perfScale=.65'), {
    enabled: true, resolutionScale: .65, glow: true, particleScale: 1, simpleAtmosphere: false,
  });
  assert.deepEqual(readPerformanceTestOptions('?perf&perfGlow=off'), {
    enabled: true, resolutionScale: 1, glow: false, particleScale: 1, simpleAtmosphere: false,
  });
  assert.deepEqual(readPerformanceTestOptions('?perf&perfParticles=.35'), {
    enabled: true, resolutionScale: 1, glow: true, particleScale: .35, simpleAtmosphere: false,
  });
  assert.equal(readPerformanceTestOptions('?perf&perfAtmosphere=simple').simpleAtmosphere, true);
  assert.equal(readPerformanceTestOptions('?perf&perfScale=.1&perfParticles=9').resolutionScale, .4);
  assert.equal(readPerformanceTestOptions('?perf&perfScale=.1&perfParticles=9').particleScale, 1);
});

test('frame-time percentile returns bounded nearest-rank values', () => {
  assert.equal(percentile([], .95), 0);
  assert.equal(percentile([10, 20, 30, 40, 50], .5), 30);
  assert.equal(percentile([10, 20, 30, 40, 50], .99), 50);
});

test('starting a measurement clears only frame samples and retains boot marks', () => {
  const diagnostics = new PerformanceDiagnostics({} as never, {} as never, readPerformanceTestOptions('?perf'));
  diagnostics.mark('boot-engine-ready');
  diagnostics.frame(100, .016, () => ({}));
  diagnostics.frame(116, .016, () => ({}));
  assert.equal(diagnostics.frameSampleCount, 1);
  const bootMarks = diagnostics.startupMarks;
  diagnostics.startMeasurement();
  assert.equal(diagnostics.frameSampleCount, 0);
  assert.equal(diagnostics.startupMarks['boot-engine-ready'], bootMarks['boot-engine-ready']);
  diagnostics.frame(200, .016, () => ({}));
  diagnostics.frame(216, .016, () => ({}));
  assert.equal(diagnostics.frameSampleCount, 1);
});
