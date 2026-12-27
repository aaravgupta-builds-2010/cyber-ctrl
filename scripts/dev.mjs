import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const vitePkgDir = path.dirname(require.resolve('vite/package.json'));
const viteBin = path.join(vitePkgDir, 'bin', 'vite.js');
const apiScript = path.resolve('scripts/dev-api.mjs');
const isPreview = process.argv.includes('--preview');

const children = [];
let shuttingDown = false;

function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (!child.killed) {
      child.kill('SIGTERM');
    }
  }
  process.exit(exitCode);
}

const apiProc = spawn(
  process.execPath,
  ['--env-file-if-exists=.env.local', apiScript],
  { stdio: 'inherit' },
);
children.push(apiProc);

const viteArgs = isPreview ? [viteBin, 'preview', '--port', '4173', '--strictPort'] : [viteBin];
const viteProc = spawn(process.execPath, viteArgs, { stdio: 'inherit' });
children.push(viteProc);

for (const child of children) {
  child.on('exit', (code) => {
    if (!shuttingDown) {
      shutdown(code ?? 0);
    }
  });
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
