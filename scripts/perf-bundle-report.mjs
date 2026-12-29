import { gzipSync } from 'node:zlib';
import { build } from 'vite';

const report = {
  name: 'stellar-bundle-module-report',
  generateBundle(_options, bundle) {
    const modules = new Map();
    let entry = null;
    for (const output of Object.values(bundle)) {
      if (output.type !== 'chunk') continue;
      if (output.isEntry) entry = output;
      for (const [id, details] of Object.entries(output.modules)) {
        const normalized = id.replaceAll('\\', '/');
        const dependency = normalized.match(/\/node_modules\/(?:\.pnpm\/[^/]+\/node_modules\/)?((?:@[^/]+\/)?[^/]+)/)?.[1] ?? 'application';
        const current = modules.get(dependency) ?? { inputSourceBytes: 0, modules: 0 };
        current.inputSourceBytes += details.originalLength;
        current.modules++;
        modules.set(dependency, current);
      }
    }
    const top = [...modules.entries()].map(([dependency, value]) => ({ dependency, ...value }))
      .sort((a, b) => b.inputSourceBytes - a.inputSourceBytes).slice(0, 30);
    console.log(JSON.stringify({
      entry: entry ? { file: entry.fileName, bytes: Buffer.byteLength(entry.code), gzipBytes: gzipSync(entry.code).byteLength, modules: Object.keys(entry.modules).length } : null,
      transformedModules: [...modules.values()].reduce((sum, item) => sum + item.modules, 0),
      topRenderedModuleGroups: top,
      note: 'inputSourceBytes sums Rollup originalLength per transformed module; it is source volume, not byte ownership of the minified entry.',
    }, null, 2));
  },
};

await build({
  base: '/',
  build: {
    outDir: 'dist-local',
    emptyOutDir: true,
    rollupOptions: { plugins: [report] },
  },
});
