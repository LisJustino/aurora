import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { OWN_PATHS, screenFromLocation } from '../src/js/app/navigation.js';
import { pagesFor } from '../src/js/app/pages.js';

const redirects = await readFile(new URL('../_redirects', import.meta.url), 'utf8');
const rules = redirects
  .split('\n')
  .map((line) => line.trim())
  .filter((line) => line && !line.startsWith('#'))
  .map((line) => line.split(/\s+/));
// Cada endereço é de um dos apps, e o servidor concorda com o que este diz que é dele.
const canonicalRoutes = [
  'inicio',
  'planejar',
  'buscar',
  'financas',
  'habitos',
  'ciclo',
  'ajustes',
  'entrar',
  'criar-conta',
  'esqueci-senha',
  'nova-senha',
];
assert.deepEqual(
  rules
    .filter(([, to]) => to === '/app')
    .map(([from, , status]) => `${from} ${status}`)
    .sort(),
  OWN_PATHS.map((path) => `${path} 200`).sort(),
);
for (const route of canonicalRoutes) {
  const page = OWN_PATHS.includes(`/${route}`) ? '/app' : '/';
  assert.ok(
    rules.some(([from, to, status]) => from === `/${route}` && to === page && status === '200'),
    `/${route}: a rota precisa servir a entrada da SPA no Cloudflare Pages.`,
  );
  assert.ok(
    rules.some(([from, to, status]) => from === `/${route}/` && to === `/${route}` && status === '301'),
    `/${route}/: a barra final deve redirecionar para a URL canônica.`,
  );
}
for (const section of [
  'perfil',
  'aparencia',
  'rotina',
  'inicio',
  'areas',
  'dados',
  'privacidade',
  'agendas',
  'ajuda',
  'apoio',
  'conta',
]) {
  assert.ok(
    rules.some(([from, to, status]) => from === `/ajustes/${section}` && to === '/app' && status === '200'),
    `/ajustes/${section}: a seção precisa servir a entrada da SPA no Cloudflare Pages.`,
  );
  assert.ok(
    rules.some(
      ([from, to, status]) => from === `/ajustes/${section}/` && to === `/ajustes/${section}` && status === '301',
    ),
    `/ajustes/${section}/: a barra final deve redirecionar para a URL canônica.`,
  );
}

const redirectTargets = {
  '/agua': '/habitos',
  '/listas': '/planejar?tela=listas',
  '/config': '/ajustes',
  '/perfil': '/ajustes/perfil',
  '/pessoal': '/inicio',
  '/academia': '/inicio',
  '/pages/inicio.html': '/inicio',
  '/pages/planejar.html': '/planejar',
  '/pages/financas.html': '/financas',
  '/pages/habitos.html': '/habitos',
  '/pages/agua.html': '/habitos',
  '/pages/ciclo.html': '/ciclo',
  '/pages/perfil.html': '/ajustes/perfil',
  '/pages/ajustes.html': '/ajustes',
  // A demonstração saiu: endereços antigos levam para a landing.
  '/demonstracao': '/',
  '/demonstracao/': '/',
};
for (const [from, to] of Object.entries(redirectTargets)) {
  assert.ok(
    rules.some(([ruleFrom, ruleTo, status]) => ruleFrom === from && ruleTo === to && status === '301'),
    `${from}: rota legada deve redirecionar 301 para ${to}.`,
  );
}
for (const route of ['/privacy', '/terms', '/guia-mei', '/guia-rotina', '/excluir-conta']) {
  assert.ok(
    !rules.some(([from]) => from === route),
    `${route}: a rota limpa de documento não deve redirecionar para o arquivo .html.`,
  );
  assert.ok(
    rules.some(([from, to, status]) => from === `${route}/` && to === route && status === '301'),
    `${route}/: a barra final deve redirecionar para a URL canônica sem .html.`,
  );
}
assert.ok(
  rules.some(([from, to, status]) => from === '/*' && to === '/404.html' && status === '404'),
  'URLs desconhecidas devem usar a página 404 com status HTTP 404.',
);
assert.ok(
  rules
    .filter(([from]) => from.includes('*'))
    .every(([from, to, status]) => from === '/*' && to === '/404.html' && status === '404'),
  'Não deve haver wildcard da SPA que torne recursos ou páginas desconhecidas em 200.',
);

// Link salvo de uma página do Planejar anterior abre a tela que ficou no lugar dela.
const screenAt = (address) => screenFromLocation(new URL(address, 'https://exemplo.com')).id;
for (const [address, screen] of Object.entries({
  '/planejar': 'calendario',
  '/planejar?tela=mes': 'calendario',
  '/planejar?tela=rotinas': 'calendario',
  '/planejar?tela=listas': 'listas',
  '/planejar?tela=compartilhadas': 'listas',
  '/planejar?tela=modelos': 'listas',
  '/planejar?tela=ano': 'ano',
  '/planejar?tela=preparar': 'semana',
}))
  assert.equal(screenAt(address), screen, address);

// O que a busca oferece abre a tela com aquele nome, também no exemplo, e some quando a área está desligada.
const FINANCE_PAGES = {
  Lançamentos: 'lancamentos',
  'Trazer extrato': 'extrato',
  'Fatura do cartão': 'fatura',
  MEI: 'mei',
};
const pagesWith = (areas) => new Map(pagesFor({ areas, profile: {} }).map(({ title, href }) => [title, href]));
for (const search of ['', '?preview']) {
  globalThis.window = { location: { search } };
  for (const [title, screen] of Object.entries(FINANCE_PAGES)) {
    const href = pagesWith({ finances: true }).get(title);
    assert.equal(screenAt(href), screen, `buscar ${title} abre ${href}`);
    assert.equal(href.includes('preview'), Boolean(search), `${title} continua no exemplo`);
    assert.equal(pagesWith({ finances: false }).has(title), false, `${title} é de Finanças`);
  }
}
delete globalThis.window;

console.log('Cloudflare Pages: cada rota conhecida abre o app dela; recursos inexistentes não são reescritos.');
