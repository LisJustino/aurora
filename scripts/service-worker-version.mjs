import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { relative, resolve, sep } from 'node:path';

const CACHE_NAME_LINE = /^const CACHE_NAME = 'aurora-static-([a-z0-9-]+)';$/m;

async function listFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(
    entries.map((entry) => {
      const path = resolve(directory, entry.name);
      return entry.isDirectory() ? listFiles(path) : [path];
    }),
  );
  return files.flat();
}

// Resume o conteúdo do build. O mesmo build gera a mesma versão; qualquer
// mudança em JS, CSS, HTML ou ícones gera outra e faz o navegador instalar
// um service worker novo na próxima abertura do app.
export async function buildVersion(outputDirectory, workerSource) {
  const hash = createHash('sha256');
  hash.update(workerSource);
  const files = (await listFiles(outputDirectory))
    .map((path) => relative(outputDirectory, path).split(sep).join('/'))
    .filter((path) => path !== 'service-worker.js')
    .sort();
  for (const path of files) {
    hash.update(`\0${path}\0`);
    hash.update(await readFile(resolve(outputDirectory, path)));
  }
  return hash.digest('hex').slice(0, 12);
}

export function stampServiceWorker(source, version) {
  if (!/^[a-z0-9]+$/.test(version)) throw new Error('Versão do service worker inválida.');
  const match = source.match(CACHE_NAME_LINE);
  if (!match) throw new Error('CACHE_NAME do service worker não encontrado.');
  return source.replace(CACHE_NAME_LINE, `const CACHE_NAME = 'aurora-static-${match[1]}-${version}';`);
}
