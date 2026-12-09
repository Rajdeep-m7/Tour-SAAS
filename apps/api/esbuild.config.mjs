import { build } from 'esbuild';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

// Real npm dependencies stay external (node loads them from node_modules). Workspace packages
// (@toursaas/*) ship TypeScript source, which node cannot load, so they are bundled in.
const external = Object.keys({ ...pkg.dependencies }).filter((name) => !name.startsWith('@toursaas/'));

await build({
  entryPoints: ['src/server.ts'],
  outfile: 'dist/server.js',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  sourcemap: true,
  external,
  alias: { '@': './src' },
  banner: {
    js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
  },
});
