// Roda todos os testes de tela em sequência e mostra um resumo no fim.
// Uso: npm run test:e2e            (sobe o Vite numa porta livre)
//      npm run test:e2e -- <url>   (usa um servidor que já está rodando)
//      npm run test:e2e -- <url> planning finance   (só os testes cujo nome contém esses trechos)
const { spawn } = require('node:child_process');
const { createServer } = require('node:net');
const { readdirSync } = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const VITE = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
const TIMEOUT = 180000;

// Ajudantes e testes que precisam de credenciais ou sobem os próprios servidores.
const SKIP = new Set(['run-all.cjs', 'setup.cjs', 'browser-type.cjs', 'ci-smoke.cjs', 'auth-flows.cjs', 'google-calendar.cjs', 'essencial.cjs']);

const args = process.argv.slice(2);
const givenUrl = args.find((arg) => /^https?:\/\//.test(arg));
const filters = args.filter((arg) => arg !== givenUrl);

const tests = readdirSync(__dirname)
  .filter((file) => file.endsWith('.cjs') && !SKIP.has(file))
  .filter((file) => !filters.length || filters.some((part) => file.includes(part)))
  .sort();

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

async function startVite() {
  const port = await freePort();
  const url = `http://127.0.0.1:${port}`;
  const server = spawn(process.execPath, [VITE, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    cwd: ROOT,
    stdio: 'ignore',
  });
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error('O Vite encerrou antes de ficar disponível.');
    try {
      if ((await fetch(url)).ok) return { url, server };
    } catch {
      /* ainda subindo */
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  server.kill();
  throw new Error(`O Vite não respondeu em ${url}.`);
}

function runTest(file, url) {
  return new Promise((resolve) => {
    const started = Date.now();
    let output = '';
    const child = spawn(process.execPath, [path.join(__dirname, file), url], { cwd: ROOT });
    child.stdout.on('data', (chunk) => (output += chunk));
    child.stderr.on('data', (chunk) => (output += chunk));
    const timer = setTimeout(() => {
      output += `\nTempo esgotado (${TIMEOUT / 1000} s).`;
      child.kill();
    }, TIMEOUT);
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ file, ok: code === 0, seconds: (Date.now() - started) / 1000, output });
    });
  });
}

(async () => {
  const vite = givenUrl ? null : await startVite();
  const url = givenUrl || vite.url;
  console.log(`Testes de tela em ${url} (${tests.length})\n`);
  const results = [];
  try {
    for (const file of tests) {
      const result = await runTest(file, url);
      results.push(result);
      console.log(`${result.ok ? 'ok  ' : 'FALHOU'}  ${file}  ${result.seconds.toFixed(1)} s`);
    }
  } finally {
    vite?.server.kill();
  }
  const failed = results.filter((result) => !result.ok);
  for (const result of failed) {
    console.log(`\n── ${result.file}\n${result.output.trim().split('\n').slice(-15).join('\n')}`);
  }
  console.log(`\n${results.length - failed.length} de ${results.length} passaram.`);
  process.exitCode = failed.length ? 1 : 0;
})().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
