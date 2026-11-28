// Starts vite preview in-process, runs one smoke script against it, then closes the server gracefully.
import { preview } from 'vite';
import { spawn } from 'node:child_process';
const script = process.argv[2];
if (!script) {
  console.error('usage: node scripts/smoke-preview.mjs scripts/<name>.mjs');
  process.exit(2);
}
const server = await preview({ preview: { port: 4173, strictPort: false } });
const origin = server.resolvedUrls.local[0].replace(/\/$/, '');
console.log('preview at', origin);
const code = await new Promise((resolve) => {
  const child = spawn(process.execPath, [script, ...process.argv.slice(3)], {
    stdio: 'inherit',
    env: { ...process.env, SMOKE_ORIGIN: origin },
  });
  child.on('exit', (c) => resolve(c ?? 1));
});
await server.close();
console.log('smoke exit', code);
process.exit(code);
