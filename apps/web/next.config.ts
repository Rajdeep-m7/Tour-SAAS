import type { NextConfig } from 'next';
import { fileURLToPath } from 'node:url';

const config: NextConfig = {
  // Standalone output keeps the production image small in a monorepo. It copies traced files
  // with symlinks, which Windows refuses without admin or Developer Mode, so it is skipped
  // there; Docker/Linux builds get it.
  ...(process.platform === 'win32' ? {} : { output: 'standalone' as const }),
  // The monorepo root, so tracing follows the workspace packages.
  outputFileTracingRoot: fileURLToPath(new URL('../../', import.meta.url)),
  // Workspace packages ship TypeScript source, so Next compiles them.
  transpilePackages: ['@toursaas/contracts'],
  reactStrictMode: true,
  poweredByHeader: false,
  async rewrites() {
    // In development the browser calls /api/* on the web origin and Next forwards it to the api.
    const api = process.env.API_URL ?? 'http://localhost:8000';
    return [{ source: '/api/:path*', destination: `${api}/api/:path*` }];
  },
};

export default config;
