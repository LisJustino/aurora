// Os arquivos da versão que está no ar vão junto no envio novo.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { keepLiveFiles, liveSite } from '../scripts/live-files.mjs';
import { servePages } from './support/pages-server.mjs';

const CF_PAGES_URL = 'https://9d81ddc7.projeto.pages.dev';
assert.equal(liveSite({ CF_PAGES_URL, CF_PAGES_BRANCH: 'main' }), 'https://projeto.pages.dev');
assert.equal(liveSite({ CF_PAGES_URL, CF_PAGES_BRANCH: 'teste' }), 'https://teste.projeto.pages.dev');
assert.equal(liveSite({}), '', 'fora do Cloudflare não há versão no ar para olhar');

const font = Buffer.from([0x77, 0x4f, 0x46, 0x32, 0x00, 0xff, 0xfe]);
const live = {
  'index.html': '<script type="module" src="/assets/index-aaaaaaaa.js"></script>',
  'termos.html': '<link rel="stylesheet" href="/assets/termos-bbbbbbbb.css">',
  'assets/index-aaaaaaaa.js':
    'import"./vendor-cccccccc.js";const d=["assets/tela-dddddddd.js"];import("./sumiu-eeeeeeee.js")',
  'assets/tela-dddddddd.js': 'export{}',
  'assets/termos-bbbbbbbb.css': '@font-face{src:url(/assets/letra-ffffffff.woff2)}',
  'assets/letra-ffffffff.woff2': font,
  'assets/vendor-cccccccc.js': 'export{}',
  'assets/index-99999999.js': 'de duas versões atrás',
};
const next = {
  'index.html': '<script type="module" src="/assets/index-11111111.js"></script>',
  'termos.html': '<link rel="stylesheet" href="/assets/termos-22222222.css">',
  'offline.html': '<h1>Sem internet</h1>',
  'assets/index-11111111.js': 'import"./vendor-cccccccc.js"',
  'assets/termos-22222222.css': '',
  'assets/vendor-cccccccc.js': 'export{}',
};
const rules = { '404.html': '', _headers: '', _redirects: '' };

const root = await mkdtemp(join(tmpdir(), 'aurora-live-'));
async function write(name, files) {
  const folder = join(root, name);
  await mkdir(join(folder, 'assets'), { recursive: true });
  for (const [path, body] of Object.entries({ ...rules, ...files })) await writeFile(join(folder, path), body);
  return folder;
}

const site = await servePages({ folder: await write('live', live) });
try {
  const folder = await write('next', next);
  const { kept, failed } = await keepLiveFiles({ site: site.base, folder });
  assert.deepEqual(
    kept.sort(),
    ['index-aaaaaaaa.js', 'letra-ffffffff.woff2', 'tela-dddddddd.js', 'termos-bbbbbbbb.css'],
    'vem o que as páginas no ar usam, e não o que já tinha sido guardado antes',
  );
  assert.deepEqual(failed, ['/assets/sumiu-eeeeeeee.js'], 'um arquivo que falta não impede os outros');
  assert.deepEqual(await readFile(join(folder, 'assets/letra-ffffffff.woff2')), font);
  assert.equal(await readFile(join(folder, 'index.html'), 'utf8'), next['index.html']);

  const alone = await write('alone', next);
  const before = await readdir(join(alone, 'assets'));
  const offline = await keepLiveFiles({ site: 'http://127.0.0.1:1', folder: alone });
  assert.deepEqual(offline, { kept: [], failed: ['/', '/termos'] }, 'sem resposta, o envio segue como antes');
  assert.deepEqual(await readdir(join(alone, 'assets')), before);
} finally {
  await site.close();
  await rm(root, { recursive: true, force: true });
}

console.log('live-files: ok');
