// Starts the BUILT server (dist/server.js) and checks it answers. Catches what tests cannot:
// a bundle that builds but cannot start (for example a workspace package left external).
import { spawn } from 'node:child_process';

const port = 8300 + Math.floor(Math.random() * 500);
const child = spawn(process.execPath, ['dist/server.js'], {
  env: { ...process.env, PORT: String(port), NODE_ENV: 'development', JWT_SECRET: 'k'.repeat(40), MONGO_URI: '' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let log = '';
child.stdout.on('data', (d) => (log += d));
child.stderr.on('data', (d) => (log += d));

const fail = (msg) => {
  child.kill();
  console.error(`SMOKE FAILED: ${msg}\n${log}`);
  process.exit(1);
};
child.on('exit', (code) => code && fail(`server exited early with code ${code}`));

for (let i = 0; i < 30; i++) {
  await new Promise((r) => setTimeout(r, 250));
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/health`);
    const body = await res.json();
    if (res.status === 200 && body.status === 'ok') {
      const guarded = await fetch(`http://127.0.0.1:${port}/api/team/members`);
      if (guarded.status !== 401) fail(`/api/team/members should be 401 without a session, got ${guarded.status}`);
      child.kill();
      console.log(`SMOKE OK: built server answered health and guarded /api/team/members (port ${port})`);
      process.exit(0);
    }
  } catch {
    /* not up yet */
  }
}
fail('server did not answer /api/health in time');
