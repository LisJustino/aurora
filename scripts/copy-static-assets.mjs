import { cp, copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { keepLiveFiles, liveSite, pagesWithFiles } from './live-files.mjs';
import { buildVersion, stampServiceWorker } from './service-worker-version.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const output = resolve(root, 'dist');

await mkdir(output, { recursive: true });
await Promise.all([
  cp(resolve(root, 'icons'), resolve(output, 'icons'), { recursive: true }),
  copyFile(resolve(root, '_headers'), resolve(output, '_headers')),
  copyFile(resolve(root, '_redirects'), resolve(output, '_redirects')),
]);

// Os três vão dentro da página, para serem sempre da mesma versão que ela. O primeiro vem antes de tudo o que ela pede,
// para saber quando falta algo.
const inline = async (path) => `<script>${await readFile(resolve(root, path), 'utf8')}</script>`;
const reopen = await inline('src/js/reopen.js');
const guard = await inline('src/js/site/guard.js');
const appearance = await inline('public/loading-appearance.js');
for (const name of await pagesWithFiles(output)) {
  const page = await readFile(resolve(output, name), 'utf8');
  if (!page.includes('<meta charset="UTF-8">')) throw new Error(`Não achei em ${name} o lugar de src/js/reopen.js.`);
  const whole = page
    .replace('<meta charset="UTF-8">', (tag) => `${tag}\n  ${reopen}`)
    .replace('<script src="/loading-appearance.js"></script>', () => appearance)
    .replace('<script src="/src/js/site/guard.js"></script>', () => guard);
  await writeFile(resolve(output, name), whole);
}

// Cada deploy com conteúdo novo muda o service worker, e o app instalado
// percebe a atualização quando volta a ser aberto.
const workerSource = await readFile(resolve(root, 'service-worker.js'), 'utf8');
const version = await buildVersion(output, workerSource);
await writeFile(resolve(output, 'service-worker.js'), stampServiceWorker(workerSource, version));

const site = liveSite(process.env);
if (site) {
  const { kept, failed } = await keepLiveFiles({ site, folder: output });
  console.log(`${kept.length} arquivos da versão que está em ${site} vieram junto.`);
  if (failed.length) console.warn(`Não vieram: ${failed.join(', ')}`);
}
