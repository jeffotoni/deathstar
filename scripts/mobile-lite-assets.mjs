/** Read-only asset inventory. Literal references are not runtime usage counts. */
import { readdir, readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
async function files(directory) {
 const result = [];
 for (const entry of await readdir(directory, { withFileTypes: true })) {
  const name = path.join(directory, entry.name);
  if (entry.isDirectory()) result.push(...await files(name)); else if (entry.isFile()) result.push(name);
 }
 return result;
}
const source = (await Promise.all((await files('src')).filter(p => /\.(ts|css)$/.test(p)).map(p => readFile(p, 'utf8')))).join('\n');
const assets = [];
for (const name of await files('public')) {
 const data = await readFile(name); let dimensions = null;
 if (data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) dimensions = [data.readUInt32BE(16), data.readUInt32BE(20)];
 else if (data.toString('ascii', 8, 12) === 'WEBP' && data.toString('ascii', 12, 16) === 'VP8X') dimensions = [data.readUIntLE(24, 3) + 1, data.readUIntLE(27, 3) + 1];
 const literalSourceReferences = source.split(path.basename(name)).length - 1;
 assets.push({ path: name, format: path.extname(name), bytes: data.length, dimensions,
  rgbaBaseBytesEstimate: dimensions ? dimensions[0] * dimensions[1] * 4 : null,
  estimateScope: 'RGBA8 decoded base image only; excludes mipmaps, cubemaps, alignment and driver allocation; not measured GPU memory',
  literalSourceReferences, runtimeUses: null, transferredBytes: null,
  sha256: createHash('sha256').update(data).digest('hex') });
}
await mkdir('artifacts/mobile-lite', { recursive: true });
await writeFile('artifacts/mobile-lite/assets.json', JSON.stringify(assets, null, 2));
console.log(JSON.stringify({ assets: assets.length, diskBytes: assets.reduce((n, a) => n + a.bytes, 0), output: 'artifacts/mobile-lite/assets.json' }));
