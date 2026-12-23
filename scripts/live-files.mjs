// Um envio leva um ou dois minutos para chegar a todos os servidores. Nesse tempo ainda aparece a página da versão que
// estava no ar, e quem está com o app aberto continua nela até recarregar. Os arquivos dela vão junto no site novo.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const FILE = /(?:assets\/|\.\/)([\w.-]+-[\w-]{8}\.\w+)/g;
const MENTIONS_FILES = /\.(?:css|js)$/;
const TIMEOUT = 20_000;

/** O endereço que este envio vai substituir. Fora do Cloudflare não há um. */
export function liveSite({ CF_PAGES_URL: url, CF_PAGES_BRANCH: branch }) {
  if (!url || !branch) return '';
  const project = new URL(url).host.split('.').slice(1).join('.');
  return `https://${branch === 'main' ? '' : `${branch}.`}${project}`;
}

/** Páginas que usam arquivos de /assets, com o nome que elas têm em `folder`. */
export async function pagesWithFiles(folder) {
  const names = (await readdir(folder)).filter((name) => name.endsWith('.html'));
  const pages = await Promise.all(names.map((name) => readFile(resolve(folder, name), 'utf8')));
  return names.filter((_, index) => pages[index].includes('/assets/'));
}

/**
 * Guarda em `folder` o que as páginas de `site` usam e ele ainda não tem.
 * @returns {Promise<{ kept: string[], failed: string[] }>}
 */
export async function keepLiveFiles({ site, folder }) {
  const assets = resolve(folder, 'assets');
  const known = new Set(await readdir(assets));
  const kept = [];
  const failed = [];

  async function read(path) {
    const response = await fetch(site + path, { signal: AbortSignal.timeout(TIMEOUT) }).catch(() => null);
    if (response?.ok) return Buffer.from(await response.arrayBuffer());
    failed.push(path);
    return null;
  }

  // Nome igual é conteúdo igual: o que o site novo já tem não precisa ser aberto.
  const follow = (text) =>
    Promise.all(
      Array.from(text.matchAll(FILE), async ([, name]) => {
        if (known.has(name)) return;
        known.add(name);
        const body = await read(`/assets/${name}`);
        if (!body) return;
        await writeFile(resolve(assets, name), body);
        kept.push(name);
        if (MENTIONS_FILES.test(name)) await follow(String(body));
      }),
    );

  for (const name of await pagesWithFiles(folder)) {
    const page = await read(`/${name.replace(/^index\.html$|\.html$/, '')}`);
    if (page) await follow(String(page));
  }
  return { kept, failed };
}
