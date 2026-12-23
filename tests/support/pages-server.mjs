// O site montado em dist, servido com as regras de _redirects e _headers, como no ar.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';

const TYPES = {
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};
const lines = (text) => text.split('\n').filter((line) => line.trim() && !line.startsWith('#'));

function readHeaders(text) {
  const blocks = [];
  for (const line of lines(text)) {
    if (!/^\s/.test(line)) blocks.push({ path: line.trim().replace(/\*$/, ''), headers: [] });
    else if (line.includes(': ')) blocks.at(-1).headers.push(line.trim().split(/: (.*)/s, 2));
  }
  return blocks;
}

/** @param {{ folder: string, port?: number }} options */
export async function servePages({ folder, port = 0 }) {
  const site = {
    base: '',
    folder,
    /** Muda o nome dos arquivos, como um deploy com conteúdo novo faz. */
    version: '',
    /** O que ainda não chegou, como no minuto depois de um envio. @type {RegExp | null} */
    missing: null,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
  const read = (path) => readFile(join(site.folder, path));
  const rules = async () =>
    lines(String(await read('_redirects'))).map((line) => {
      const [from, to, status] = line.trim().split(/\s+/);
      return { from, to, status: Number(status) };
    });

  async function find(path) {
    const names = path.endsWith('/') ? [`${path}index.html`] : [path, `${path}.html`];
    for (const name of names) {
      const body = await read(name).catch(() => null);
      if (body) return { name, body };
    }
    return null;
  }

  async function answer(path) {
    const rule = (await rules()).find(({ from }) => from === path);
    if (rule && rule.status !== 200) return { status: rule.status, headers: { location: rule.to } };
    const file = site.missing?.test(path) ? null : await find(rule ? rule.to : path);
    const { name, body } = file || { name: '/404.html', body: await read('404.html') };
    const headers = { 'content-type': TYPES[extname(name)] || 'application/octet-stream' };
    for (const block of readHeaders(String(await read('_headers'))))
      if (path.startsWith(block.path)) Object.assign(headers, Object.fromEntries(block.headers));
    // Em 127.0.0.1 não há https para onde mandar.
    delete headers['Strict-Transport-Security'];
    // O Cloudflare não deixa guardar o que não achou, mesmo onde _headers manda guardar.
    if (!file) headers['Cache-Control'] = 'no-store';
    const renames = site.version && name.endsWith('.html');
    return {
      status: file ? 200 : 404,
      headers,
      body: renames ? String(body).replaceAll('"/assets/', `"/assets/${site.version}/`) : body,
    };
  }

  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url, 'http://127.0.0.1');
    const path = decodeURIComponent(pathname).replace(`/assets/${site.version}/`, '/assets/');
    const { status, headers, body } = await answer(path);
    response.writeHead(status, headers).end(body);
  });
  await new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(undefined)));
  site.base = `http://127.0.0.1:${/** @type {import('node:net').AddressInfo} */ (server.address()).port}`;
  return site;
}
