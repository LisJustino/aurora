import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const guard = await readFile(new URL('../public/landing-guard.js', import.meta.url), 'utf8');
const entryHtml = await readFile(new URL('../index.html', import.meta.url), 'utf8');

function storage(keys) {
  return { get length() { return keys.length; }, key: (index) => keys[index] ?? null };
}

function run({ path = '/', search = '', hash = '', local = [], session = [], prerendered = true, native = false }) {
  const appended = [];
  const app = {
    innerHTML: prerendered ? '<div data-prerendered>' : '<main class="app-skeleton">',
    querySelector: (selector) => (selector === '[data-prerendered]' && prerendered ? {} : null),
    appendChild: (node) => appended.push(node),
  };
  const template = (name) => ({ content: { cloneNode: () => name } });
  const elements = {
    app,
    'app-skeleton': prerendered ? template('carregamento') : null,
    'app-home-skeleton': template('inicio'),
  };
  const dataset = {};
  runInNewContext(guard, {
    URLSearchParams,
    document: { documentElement: { dataset }, getElementById: (id) => elements[id] ?? null },
    window: {
      Capacitor: { isNativePlatform: () => native },
      location: { pathname: path, search, hash },
      localStorage: storage(local),
      sessionStorage: storage(session),
    },
  });
  return { shown: appended.at(-1) ?? 'sem troca', callback: dataset.auroraAuthCallback === 'true' };
}

const token = ['sb-projeto-auth-token'];
assert.equal(run({}).shown, 'sem troca', 'quem não entrou continua vendo a landing');
assert.equal(run({ local: token }).shown, 'inicio', 'com sessão salva, "/" já mostra a estrutura do Início');
assert.equal(run({ path: '/inicio', local: token }).shown, 'inicio');
assert.equal(run({ path: '/inicio/', local: token }).shown, 'inicio');
assert.equal(run({ path: '/index.html', local: token }).shown, 'inicio');
assert.equal(run({ session: token }).shown, 'inicio', 'a sessão só desta aba também conta');
assert.equal(run({ path: '/planejar', local: token }).shown, 'carregamento', 'outras áreas continuam com o carregamento');
assert.equal(run({ path: '/entrar' }).shown, 'carregamento');
assert.equal(run({ path: '/inicio' }).shown, 'carregamento', 'sem sessão o Início não mostra a estrutura de quem entrou');
assert.equal(run({ native: true }).shown, 'carregamento', 'o app instalado pela loja nunca mostra a landing');
assert.equal(run({ native: true, local: token }).shown, 'inicio');
assert.equal(run({ local: ['outra-chave'] }).shown, 'sem troca');
const callback = run({ search: '?code=abc', local: token });
assert.equal(callback.shown, 'carregamento', 'o retorno do login continua com o carregamento');
assert.equal(callback.callback, true);
assert.equal(run({ hash: '#type=recovery', local: token }).shown, 'carregamento');
assert.equal(run({ prerendered: false, local: token }).shown, 'inicio', 'sem a landing pré-renderizada (desenvolvimento) também funciona');
assert.equal(run({ prerendered: false }).shown, 'sem troca');
assert.equal(run({ prerendered: false, path: '/planejar', local: token }).shown, 'sem troca');

// A estrutura vem do HTML, sem nenhum dado da conta, e fica antes do #app para o guard encontrá-la.
const template = entryHtml.match(/<template id="app-home-skeleton">([\s\S]*?)<\/template>/)?.[1];
assert.ok(template, 'o HTML de entrada precisa ter a estrutura do Início');
assert.ok(entryHtml.indexOf('id="app-home-skeleton"') < entryHtml.indexOf('<div id="app">'));
assert.match(template, /^<main class="app-skeleton home-skeleton" role="status" aria-busy="true">/);
assert.match(template, /<span class="sr">Carregando o In&#237;cio&#8230;<\/span>/);
assert.doesNotMatch(template, /<script|\$\{|data-id|Bom dia|Boa tarde|Boa noite/);

console.log('landing-guard: landing, carregamento e estrutura do Início verificados.');
