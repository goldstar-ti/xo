// Bundles src/main.tsx into dist/assets as ES modules with code splitting, and copies index.html and r.css.
// Imports that start /js/ or /vendor/ are left as they are: the browser loads those files from the same origin,
// so XOR and the current app share one copy of store.js, text.js and the rest.
import { cp, rm } from 'node:fs/promises';

await rm('dist', { recursive: true, force: true });
const result = await Bun.build({
  entrypoints: ['src/main.tsx'],
  outdir: 'dist/assets',
  target: 'browser',
  format: 'esm',
  splitting: true,
  minify: true,
  sourcemap: 'linked',
  naming: { entry: '[name].js', chunk: '[name]-[hash].js', asset: '[name]-[hash].[ext]' },
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [{ name: 'xo-shared', setup(build) { build.onResolve({ filter: /^\/(js|vendor)\// }, (args) => ({ path: args.path, external: true })); } }],
});
if (!result.success) { for (const log of result.logs) console.error(log); process.exit(1); }
await cp('index.html', 'dist/index.html');
await cp('src/r.css', 'dist/assets/r.css');
