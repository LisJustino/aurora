// O site montado, como vai para o ar: página inicial, documentos, entrada no app e a troca de versão.
const assert = require('node:assert/strict');
const { execSync } = require('node:child_process');
const { resolve } = require('node:path');
const {
  DATABASE_URL,
  DATABASE_KEY,
  prepare,
  waitTitle,
  areaTitle,
  press,
  enter,
  comeBack,
  path,
} = require('../support/fake-account.cjs');
const runCases = require('./run-cases.cjs');
/** No celular o campo de escrever abre pelo botão no fim da tela. */
const openCapture = async (page) => {
  const text = page.locator('#capture-text');
  if (await text.isVisible()) return;
  // No computador, o campo fica dentro do "+".
  const isWide = page.viewportSize().width >= 992;
  await page.locator(isWide ? '.app .tab-add' : '#capture-open').click();
  await text.waitFor();
};

const ROOT = resolve(__dirname, '..', '..');
let site;

async function serve() {
  const env = {
    ...process.env,
    CF_PAGES_BRANCH: 'teste',
    VITE_SUPABASE_PREVIEW_URL: DATABASE_URL,
    VITE_SUPABASE_PREVIEW_ANON_KEY: DATABASE_KEY,
  };
  execSync('npm run --silent build', { cwd: ROOT, env, stdio: 'pipe' });
  const { servePages } = await import('../support/pages-server.mjs');
  site = await servePages({ folder: resolve(ROOT, 'dist') });
  return site;
}

const seen = (page, selector) => page.locator(selector).and(page.locator(':visible')).first();
/** Conta nova do Google: aceite, que já pede o nome, os passos que faltam e o dia. */
async function firstAccess(page) {
  await press(page, 'Continuar com Google');
  await waitTitle(page, 'Falta pouco.');
  await page.locator('#name').fill('Jo');
  await page.locator('[name=age]').check();
  await page.locator('[name=terms]').check();
  await press(page, 'Continuar');
  await waitTitle(page, 'O que entra no seu dia?');
  await press(page, 'Continuar');
  await waitTitle(page, 'O que falta fazer hoje?');
  await press(page, 'Ver o meu dia');
}

const FILES = /^\/assets\//;
const setMissing = (files) => {
  site.missing = files;
};
/** Abre uma página com arquivos faltando. Só o aviso fica à vista, nada da página sem estilo. */
async function openIncomplete(page, url, notice = 'Atualizando o aurora') {
  // Ela para de carregar, então o fim do carregamento não chega.
  await page.goto(url, { waitUntil: 'commit' });
  await page.waitForFunction((expected) => {
    const titles = [...document.querySelectorAll('h1')].map((h1) => h1.innerText);
    return titles.length === 1 && titles[0] === expected;
  }, notice);
}

/** Adianta o relógio até a página parar de tentar sozinha. */
async function waitButton(page) {
  const button = page.getByRole('button', { name: 'Tentar de novo' });
  for (let turns = 0; !(await button.count()); turns++) {
    assert.ok(turns < 60, 'a página não parou de tentar');
    await page.clock.runFor(16_000);
    await page.waitForTimeout(150);
  }
  await waitTitle(page, 'Não deu para abrir');
  return button;
}

const cases = {
  async 'o exemplo da página inicial resolve o dia e começa de novo'(page) {
    const demo = page.locator('#demo');
    await demo.getByRole('heading', { name: 'Faltam 4 coisas' }).waitFor();
    await demo.getByRole('button', { name: 'Amanhã' }).click();
    await demo.getByRole('heading', { name: 'Faltam 3 coisas' }).waitFor();
    // A primeira se resolve no botão, e as outras, no círculo.
    for (const name of ['Conta de luz', 'Ler 10 minutos']) await demo.getByRole('checkbox', { name }).click();
    await demo.getByRole('heading', { name: 'Falta 1 coisa' }).waitFor();
    await demo.locator('.path-now .btn-primary').click();
    await demo.getByRole('heading', { name: 'Dia resolvido' }).waitFor();
    await demo.getByRole('button', { name: 'Começar de novo' }).click();
    await demo.getByRole('heading', { name: 'Faltam 4 coisas' }).waitFor();
    assert.equal(await page.locator('h1').count(), 1);
    await page.getByText('O Ciclo pode ser usado para evitar gravidez?').click();
    await page.getByText('nunca método contraceptivo').waitFor();
  },
  async 'tema e letra escolhidos na página inicial valem nos termos e na entrada'(page, { base }) {
    await page.getByRole('button', { name: 'Acessibilidade' }).click();
    await press(page, 'Escuro');
    await page.locator('.switch-row', { hasText: 'Letra mais legível' }).click();
    const look = () =>
      page.evaluate(() => [document.documentElement.dataset.bsTheme, document.documentElement.dataset.font]);
    for (const [address, title] of [
      ['/terms', 'Termos de Uso'],
      ['/guia-rotina', 'Como organizar sua rotina, tarefas e hábitos'],
      ['/nada-aqui', 'Esta página não existe'],
      ['/entrar', 'Entre no seu dia.'],
    ]) {
      await page.goto(base + address);
      await waitTitle(page, title);
      await page.waitForFunction(() => document.documentElement.dataset.font === 'legible');
      assert.deepEqual(await look(), ['dark', 'legible'], address);
    }
  },
  async 'todas as páginas do site cabem na largura e só pedem o que existe'(page, { base }) {
    const lost = [];
    page.on('response', (response) => {
      if (response.status() >= 400 && !response.url().endsWith('/nada-aqui')) lost.push(response.url());
    });
    for (const address of ['/', '/terms', '/privacy', '/guia-mei', '/guia-rotina', '/excluir-conta', '/nada-aqui']) {
      await page.goto(base + address);
      await page.locator('h1').first().waitFor();
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(over <= 0, `${address} passa ${over}px`);
      const wrong = await page
        .locator('main a[href^="/"], footer a[href^="/"]')
        .evaluateAll((links) => [...new Set(links.map((link) => link.getAttribute('href').split('#')[0]))]);
      for (const href of wrong.filter(Boolean)) {
        const answer = await page.request.get(base + href);
        assert.equal(answer.status(), 200, `${address} aponta para ${href}`);
      }
    }
    assert.deepEqual(lost, []);
  },
  async 'da página inicial ao dia, aos ajustes e de volta'(page, { base }) {
    await seen(page, 'a[href="/entrar"]').click();
    await waitTitle(page, 'Entre no seu dia.');
    await enter(page);
    await page.locator('.topbar .avatar, .account-bar > button').and(page.locator(':visible')).click();
    await page.locator('.account-menu.show').getByRole('link', { name: 'Ajustes' }).click();
    await waitTitle(page, 'Ajustes');
    for (const [address, expected] of [
      ['/ajustes/areas', 'Áreas e menu'],
      ['/ajustes/conta', 'Ajustes'],
      ['/ajustes/aparencia', 'Aparência'],
      ['/ajustes?section=lembretes', 'Avisos e agenda'],
      ['/perfil', 'Perfil'],
      ['/config', 'Ajustes'],
    ]) {
      await page.goto(base + address);
      await waitTitle(page, expected);
    }
  },
  async 'da página inicial a criar conta'(page) {
    await seen(page, 'a[href="/criar-conta"]').click();
    await waitTitle(page, 'Comece por hoje.');
    assert.equal(path(page), '/criar-conta');
  },
  async 'convite aberto por quem ainda não tem conta chega à lista'(page, { base, supabase, user }) {
    const list = user.database.rows('task_lists').find(({ name }) => name === 'Mercado');
    const code = supabase.as(user, 'create_list_invite', { p_list_id: list.id, p_role: 'edit' });
    supabase.google = supabase.addUser({ email: 'nova@exemplo.com', name: '', provider: 'google' });
    await page.goto(`${base}/planejar?convite=${code}`);
    await firstAccess(page);
    await page.getByRole('heading', { name: 'Entrar na lista?' }).waitFor();
    await press(page, 'Entrar na lista');
    await page.locator('.open-list-title', { hasText: 'Mercado' }).waitFor();
    assert.equal(path(page), `/planejar?tela=listas&lista=${list.id}`);
  },
  async 'quem chega em Finanças sem entrar volta para Finanças'(page, { base }) {
    await page.goto(`${base}/financas?tela=contas`);
    await waitTitle(page, 'Entre no seu dia.');
    await enter(page, areaTitle(page, 'Finanças', 'Contas'));
    assert.equal(path(page), '/financas?tela=contas');
  },
  async 'conta nova do Google responde às primeiras perguntas e cai em Hoje'(page, { base, supabase }) {
    supabase.google = supabase.addUser({ email: 'nova@exemplo.com', name: '', provider: 'google' });
    await page.goto(`${base}/entrar`);
    await firstAccess(page);
    await waitTitle(page, 'Dia livre');
    assert.equal(path(page), '/inicio');
    assert.equal(supabase.google.database.rows('profiles')[0].preferred_name, 'Jo');
  },
  async 'quem já entrou chega a Hoje pela raiz e pelo link do Ciclo que não tem'(page, { base, user }) {
    await page.goto(`${base}/entrar`);
    await enter(page);
    await page.goto(`${base}/`);
    await waitTitle(page, 'Faltam 6 coisas');
    user.database.write('profiles', { ...user.database.rows('profiles')[0], sex: 'm' });
    await page.goto(`${base}/ciclo`);
    await waitTitle(page, 'Faltam 6 coisas');
    assert.equal(path(page), '/inicio');
  },
  async 'logo depois de um envio, a página sem os arquivos avisa e abre sozinha'(page, { base }) {
    for (const [route, missing, expected] of [
      ['/', FILES, 'Resolva o dia numa tela só.'],
      ['/entrar', FILES, 'Entre no seu dia.'],
      ['/criar-conta', FILES, 'Comece por hoje.'],
      ['/privacy', /\.css$/, 'Política de Privacidade'],
    ]) {
      // Quem já abriu o site tem os arquivos guardados. Aqui é sempre a primeira visita.
      const visitor = await page.context().browser().newContext({ viewport: page.viewportSize() });
      const first = await visitor.newPage();
      setMissing(missing);
      await openIncomplete(first, base + route);
      setMissing(null);
      await waitTitle(first, expected);
      assert.equal(path(first), route);
      await visitor.close();
    }
  },
  async 'se a versão não chega, a página para de tentar e deixa o botão'(page, { base }) {
    setMissing(FILES);
    await page.clock.install();
    await openIncomplete(page, `${base}/entrar`);
    const button = await waitButton(page);
    setMissing(null);
    await button.click();
    await waitTitle(page, 'Entre no seu dia.');
  },
  async 'sem internet e sem os arquivos, a página espera ela voltar'(page, { base }) {
    await page.addInitScript(() => Object.defineProperty(navigator, 'onLine', { get: () => false }));
    setMissing(FILES);
    await openIncomplete(page, `${base}/entrar`, 'Sem internet');
    setMissing(null);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await waitTitle(page, 'Entre no seu dia.');
  },
  async 'quem deixa o app aberto recebe a versão nova ao voltar, e não no meio de um texto'(page, { base }) {
    await page.goto(`${base}/entrar`);
    await enter(page);
    const isSamePage = () => page.evaluate(() => window.isSamePage === true);
    await page.evaluate(() => {
      window.isSamePage = true;
    });
    await comeBack(page, 10);
    await page.waitForTimeout(300);
    assert.ok(await isSamePage(), 'sem versão nova, a página fica como está');
    site.version = 'nova';
    setMissing(/\.css$/);
    await comeBack(page, 10);
    await page.waitForTimeout(300);
    assert.ok(await isSamePage(), 'a versão nova ainda não chegou inteira');
    setMissing(null);
    // No celular Hoje não tem a caixa de escrever.
    const writes = page.viewportSize().width >= 992;
    if (writes) {
      await openCapture(page);
      await page.locator('#capture-text').fill('comprar');
      await comeBack(page, 10);
      await page.waitForTimeout(300);
      assert.ok(await isSamePage(), 'o texto começado não pode sumir');
      await openCapture(page);
      await page.locator('#capture-text').fill('');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('.sheet'));
    }
    await comeBack(page, 10);
    await page.waitForFunction(() => !window.isSamePage);
    await waitTitle(page, 'Faltam 6 coisas');
  },
};

/** Cada caso começa com o site inteiro, numa versão só. */
const prepareSite = (page, base) => {
  Object.assign(site, { version: '', missing: null });
  return prepare(page, base);
};

runCases({ url: '/', ready: 'h1', cases, prepare: prepareSite, serve });
