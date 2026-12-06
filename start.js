import { spawn } from 'node:child_process';

const watchArgs = process.argv.includes('--watch') ? ['--watch'] : [];

const services = [
  { name: 'backend', entry: 'backend/src/server.js' },
  { name: 'frontend', entry: 'frontend/server.js' },
];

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
  process.exitCode = exitCode;
}

for (const svc of services) {
  const child = spawn(process.execPath, [...watchArgs, svc.entry], {
    stdio: ['inherit', 'pipe', 'pipe'],
  });

  child.stdout.on('data', (chunk) => {
    for (const line of chunk.toString().split(/\r?\n/)) {
      if (line) console.log(`[${svc.name}] ${line}`);
    }
  });

  child.stderr.on('data', (chunk) => {
    for (const line of chunk.toString().split(/\r?\n/)) {
      if (line) console.error(`[${svc.name}] ${line}`);
    }
  });

  child.on('exit', (code) => {
    if (!shuttingDown) {
      console.error(`[${svc.name}] exited with code ${code ?? 0}`);
      shutdown(code ?? 0);
    }
  });

  children.push(child);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
