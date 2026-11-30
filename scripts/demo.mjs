// Starts the local backend and the Vite UI together.
import { spawn } from 'node:child_process';
const run = (cmd, args) => spawn(cmd, args, { stdio: 'inherit', shell: process.platform === 'win32' });
const children = [run('node', ['server/index.mjs']), run('npx', ['vite', '--host', '0.0.0.0'])];
const stop = () => children.forEach(c => c.kill());
process.on('SIGINT', stop); process.on('SIGTERM', stop);
children.forEach(c => c.on('exit', stop));
