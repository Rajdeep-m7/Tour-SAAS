import { build } from 'esbuild';

// Bundles the api into one file. Workspace packages ship TypeScript source, so they are
// bundled in; everything else in node_modules stays external.
await build({
  entryPoints: ['src/server.ts'],
  outfile: 'dist/server.js',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  sourcemap: true,
  packages: 'external',
  alias: { '@': './src' },
  // Keep workspace packages in the bundle (they are not published, only symlinked).
  external: [],
  banner: {
    js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
  },
});
