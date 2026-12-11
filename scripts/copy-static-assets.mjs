import { cp, copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildVersion, stampServiceWorker } from './service-worker-version.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const output = resolve(root, 'dist');
const outputAssets = resolve(output, 'src', 'assets');

await mkdir(output, { recursive: true });
await mkdir(outputAssets, { recursive: true });
await Promise.all([
  cp(resolve(root, 'icons'), resolve(output, 'icons'), { recursive: true }),
  cp(resolve(root, 'src', 'fonts'), resolve(output, 'src', 'fonts'), { recursive: true }),
  cp(resolve(root, 'src', 'assets', 'tutorials'), resolve(output, 'src', 'assets', 'tutorials'), { recursive: true }),
  copyFile(resolve(root, '404.html'), resolve(output, '404.html')),
  copyFile(resolve(root, '_headers'), resolve(output, '_headers')),
  copyFile(resolve(root, '_redirects'), resolve(output, '_redirects')),
  copyFile(resolve(root, 'src', 'assets', 'landing-desktop.webp'), resolve(outputAssets, 'landing-desktop.webp')),
  copyFile(resolve(root, 'src', 'assets', 'landing-mobile.webp'), resolve(outputAssets, 'landing-mobile.webp')),
  copyFile(resolve(root, 'src', 'assets', 'landing-desktop-dark.webp'), resolve(outputAssets, 'landing-desktop-dark.webp')),
  copyFile(resolve(root, 'src', 'assets', 'landing-mobile-dark.webp'), resolve(outputAssets, 'landing-mobile-dark.webp')),
]);

// Cada deploy com conteúdo novo muda o service worker, e o app instalado
// percebe a atualização quando volta a ser aberto.
const workerSource = await readFile(resolve(root, 'service-worker.js'), 'utf8');
const version = await buildVersion(output, workerSource);
await writeFile(resolve(output, 'service-worker.js'), stampServiceWorker(workerSource, version));
