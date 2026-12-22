// O básico que não pode quebrar: entrar, abrir o "+", concluir tarefa, lançar gasto, marcar hábito,
// registrar o ciclo e nada encostado no topo. Cliques de verdade, então um botão coberto também falha.
// Uso: npm run test:tela                 (sobe o Vite sozinho)
//      npm run test:tela -- gasto ciclo  (só os casos cujo nome contém esses trechos)
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..', '..');
const AUTH_URL = 'https://cltymialatksylhzsitz.supabase.co';
const PARALLEL = 3;
const CASE_LIMIT = 40000;
const PHONE = { width: 390, height: 844 };
const NARROW = { width: 320, height: 640 };
const SMALL_PHONE = { width: 375, height: 667 };
const DESKTOP = { width: 1366, height: 800 };
const AREAS = ['inicio', 'planejar', 'financas', 'habitos'];

let BASE;
// O aceite dos termos vem do próprio app: quando a versão deles mudar, este teste acompanha.
const loadConsent = () => import(pathToFileURL(path.join(ROOT, 'src/js/services/account-consent.js')).href);
const cases = [];
const add = (name, viewport, run) => cases.push({ name, viewport, run });

async function openPreview(page, route = 'inicio') {
  await page.goto(`${BASE}/?preview#${route}`);
  await page.locator(`.main[data-route="${route}"]`).waitFor();
}
const MENU_AREAS = { inicio: ['Hoje'], planejar: ['Planejar', 'Semana'], financas: ['Finanças', 'Resumo'], habitos: ['Cuidados', 'Hábitos'] };
// No celular as áreas ficam só no menu ☰; no computador, no menu lateral.
const goTo = async (page, route) => {
  if (page.viewportSize().width >= 900) await page.locator(`.nav [data-route="${route}"]`).click();
  else {
    const [area, sub] = MENU_AREAS[route];
    await page.locator('.nav-menu-open').click();
    await page.locator('.nav-menu-head').waitFor();
    assert.equal(await page.locator('#dlg').evaluate((el) => getComputedStyle(el).borderRadius), '0px', 'o menu voltou a ter cantos soltos');
    const link = page.locator('.nav-menu-page').filter({ hasText: new RegExp(`^${sub}$`) });
    if (!sub) await page.locator('.nav-menu-area').filter({ hasText: area }).click();
    else {
      if (!(await link.isVisible())) await page.getByLabel(`Páginas de ${area}`).click();
      await link.click();
    }
    await page.locator('#dlg').waitFor({ state: 'detached' });
  }
  await page.locator(`.main[data-route="${route}"]`).waitFor();
};
async function capture(page, text) {
  await page.locator('.capture-fab').click();
  await page.locator('#capture-input').fill(text);
  await page.locator('.capture-submit').click();
  // A janela continua aberta e com o campo vazio, para anotar várias coisas seguidas.
  await page.locator('.capture-submit:disabled').waitFor();
  assert.equal(await page.locator('#capture-input').inputValue(), '');
  await page.keyboard.press('Escape');
  await page.locator('#dlg').waitFor({ state: 'detached' });
}
const spentCents = (page) =>
  page.locator('.main [data-action="fin-go"] .money').first().getAttribute('data-cents').then(Number);

for (const [device, viewport] of [['celular', PHONE], ['computador', DESKTOP]]) {
  add(`"+" abre em todas as áreas (${device})`, viewport, async (page) => {
    await openPreview(page);
    for (const route of AREAS) {
      await goTo(page, route);
      await page.locator('.capture-fab').click();
      // No computador o "+" pode abrir direto o formulário da área; o que não pode é não abrir nada.
      await page.locator('#dlg').waitFor({ timeout: 5000 });
      assert.ok(await page.locator('#dlg button:visible').count(), `janela vazia em ${route}`);
      await page.keyboard.press('Escape');
      await page.locator('#dlg').waitFor({ state: 'detached' });
    }
  });
}

add('concluir tarefa e desfazer', PHONE, async (page) => {
  await openPreview(page);
  const check = (label) => page.getByRole('checkbox', { name: `${label}: Revisar orçamento mensal` });
  await check('Concluir').click();
  await check('Concluir').waitFor({ state: 'detached' });
  await page.locator('[data-action="undo"]').click();
  await check('Concluir').waitFor();
});

add('concluir compromisso da agenda em Hoje', PHONE, async (page) => {
  await openPreview(page);
  await page.evaluate(async () => {
    const { ui } = await import('/src/js/app/state.js');
    const { render } = await import('/src/js/app/render.js');
    const { today } = await import('/src/js/utils/dates.js');
    const event = { accountIdentity: 'ana@gmail.com', accountLabel: 'ana@gmail.com', calendarId: 'primary', calendarName: 'ana@gmail.com', day: today(), allDay: false };
    ui.googleCalendar.accounts = [{ id: 'teste', service: { isConnected: () => true }, error: '', calendars: [], events: [{ ...event, id: 'daily', title: 'Daily do time', time: '10:15' }, { ...event, id: 'status', title: 'Status da semana', time: '10:30' }] }];
    render();
  });
  const check = (label) => page.getByRole('checkbox', { name: `${label}: Daily do time` });
  await check('Concluir').click();
  await check('Concluir').waitFor({ state: 'detached' });
  await page.getByRole('checkbox', { name: 'Concluir: Status da semana' }).waitFor();
  await page.locator('[data-action="undo"]').click();
  await check('Concluir').waitFor();
});

add('topo do celular: ☰ e foto seguem as margens do conteúdo', PHONE, async (page) => {
  await openPreview(page);
  const edges = await page.evaluate(() => {
    const box = (selector) => document.querySelector(selector).getBoundingClientRect();
    const content = box('.home-hero');
    const menu = box('.nav-menu-open path');
    return { left: menu.left - 1 - content.left, right: box('.header-account-trigger .profile-menu-avatar').right - content.right };
  });
  assert.ok(Math.abs(edges.left) <= 1.5 && Math.abs(edges.right) <= 1, JSON.stringify(edges));
});

add('criar tarefa pelo "+"', PHONE, async (page) => {
  await openPreview(page);
  await capture(page, 'comprar pilhas hoje');
  await page.locator('.main').getByText(/comprar pilhas/i).first().waitFor();
});

add('criar várias tarefas de uma vez', PHONE, async (page) => {
  await openPreview(page, 'planejar');
  await page.locator('.capture-fab').click();
  await page.getByRole('button', { name: 'Tarefa', exact: true }).first().click();
  await page.locator('#dlg [data-action="task-bulk"]').click();
  await page.locator('#dlg textarea').first().fill('Comprar pão\nLigar para a Ana');
  await page.locator('#dlg .btn.primary').click();
  await page.locator('#dlg [data-action="taskbulk-apply"]').click();
  await page.locator('#dlg').waitFor({ state: 'detached' });
});
add('lançar gasto pelo "+"', PHONE, async (page) => {
  await openPreview(page, 'financas');
  const before = await spentCents(page);
  await goTo(page, 'inicio');
  await capture(page, 'gastei 35 no mercado');
  await goTo(page, 'financas');
  assert.equal((await spentCents(page)) - before, 3500, 'o gasto do mês deve subir R$ 35,00');
});

for (const [device, viewport] of [['celular', PHONE], ['celular estreito', NARROW], ['computador', DESKTOP]]) {
  add(`importar extrato do banco (${device})`, viewport, async (page) => {
    await openPreview(page, 'financas');
    if (viewport === DESKTOP) await page.locator('.area-tab[data-area-tab="contas"]').click();
    else {
      assert.equal(await page.locator('.nav').isVisible(), false, 'a barra de baixo voltou');
      await page.locator('.capture-fab').click();
    }
    await page.locator('[data-action="fin-import-open"]:visible').first().click();
    const item = (day, value, memo) => `<STMTTRN><DTPOSTED>202612${day}<TRNAMT>${value}<MEMO>${memo}</STMTTRN>`;
    const ofx = [
      item('10', '-87.40', 'Compra no débito - PADARIA SÃO JOÃO'),
      item('11', '-23.90', 'Compra no débito - UBER *TRIP'),
      item('12', '-40.00', 'Pix enviado - ZULEICA PRADO - •••.123.456-•• - BANCO'),
      item('14', '-15.00', 'Pix enviado - ZULEICA PRADO - •••.123.456-•• - BANCO'),
      item('15', '-500.00', 'Pagamento de fatura'),
    ].join('');
    // Como o banco manda: acentos em Windows-1252.
    const buffer = Buffer.from(ofx.replaceAll('•', '*'), 'latin1');
    await page.locator('input[data-change="fin-import"]').setInputFiles({ name: 'extrato.ofx', mimeType: 'application/octet-stream', buffer });
    const row = (name) => page.locator('.imp > li').filter({ has: page.locator('.import-row-label').filter({ hasText: name }) });
    await row('Padaria São João').waitFor();
    const category = (name, at = 0) => row(name).nth(at).locator('select').inputValue();
    assert.equal(await category('Padaria São João'), 'Alimentação');
    assert.equal(await category('Uber'), 'Transporte');
    assert.match(await category('Pagamento de fatura'), /^cartao:/);
    const waiting = page.locator('.imp-group').first();
    assert.equal(await waiting.locator('.imp > li').count(), 2, 'só os dois Pix esperam categoria');
    await row('Zuleica').first().locator('select').evaluate((el) => {
      el.value = 'Moradia';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.waitForFunction(() => [...document.querySelectorAll('.imp-group:first-of-type select')].every((el) => el.value === 'Moradia'));
    assert.equal(await page.locator('#dlg .dlg-body').evaluate((el) => el.scrollWidth > el.clientWidth), false, 'a prévia rola para o lado');
    const overflow = await page.locator('.imp > li').evaluateAll((items) => items.filter((li) => [...li.children].some((el) => el.offsetWidth && el.getBoundingClientRect().right > li.getBoundingClientRect().right)).length);
    assert.equal(overflow, 0, 'a categoria passa da borda do cartão');
    if (process.env.AURORA_SHOTS) await page.screenshot({ path: `${process.env.AURORA_SHOTS}/extrato-${device.replace(' ', '-')}.png` });
    await page.locator('[data-action="imp-apply"]').click();
    await page.getByText('5 lançamentos importados').first().waitFor();
  });
}

for (const [device, viewport] of [['celular', PHONE], ['computador', DESKTOP]]) {
  add(`abas e páginas de Finanças abrem e voltam (${device})`, viewport, async (page) => {
    await openPreview(page, 'financas');
    const title = (name) => page.getByRole('heading', { level: 1, name, exact: true }).waitFor();
    const check = async (name) => {
      assert.ok((await page.locator('.area-page').innerText()).length > 40, `${name} abriu vazia`);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${name} rola para o lado`);
    };
    const tab = (id) => page.locator(`.area-tab[data-area-tab="${id}"]`);
    const current = (id) => page.locator(`.area-tab[data-area-tab="${id}"][aria-current="page"]`).waitFor();
    const top = async () => Math.round((await page.locator('.area-tabs').boundingBox()).y);
    assert.equal(await page.locator('.area-tab').count(), 4);
    const firstTop = await top();
    for (const id of ['extrato', 'orcamento', 'contas', 'resumo']) {
      await tab(id).click();
      await current(id);
      await check(id);
      assert.ok(Math.abs((await top()) - firstTop) <= 1, `a fileira de abas muda de lugar em ${id}`);
    }
    // Cada detalhe abre pela aba de origem; metade volta pelo botão da tela, metade pelo Voltar do aparelho.
    const details = [
      ['resumo', '[href*="tela=relatorios"]', 'Relatórios e previsão'],
      ['resumo', '[data-action="fin-go"][data-t="gastos"]', 'Gastos do mês'],
      ['resumo', '[data-action="fin-go"][data-t="cartoes"]', 'Cartões'],
      ['contas', '[href*="tela=cartoes"]', 'Cartões', 'resumo'],
      ['orcamento', '[href*="tela=limites"]', 'Orçamento e limites'],
      ['orcamento', '[href*="tela=fixos"]', 'Fixos e parcelas'],
      ['orcamento', '[href*="tela=objetivos"]', 'Objetivos'],
    ];
    for (const [index, [from, link, name, parent = from]] of details.entries()) {
      await tab(from).click();
      await current(from);
      await page.locator(`.area-page ${link}`).first().click();
      await title(name);
      await check(name);
      const byDevice = index % 2;
      if (byDevice) await page.goBack();
      else await page.locator('.area-back').click();
      await current(byDevice ? from : parent);
    }
    await tab('resumo').click();
    await page.getByRole('button', { name: 'Definir orçamento' }).click();
    await title('Orçamento e limites');
  });
}

// Menu ☰: abre em qualquer tela do celular, cada área mostra as próprias páginas e o Voltar volta para onde estava.
for (const [size, viewport] of [['celular', PHONE], ['celular estreito', NARROW]]) {
  add(`menu com todas as áreas (${size})`, viewport, async (page) => {
    await openPreview(page, 'inicio');
    const menu = page.locator('#dlg[data-dialog-type="nav-menu"]');
    const open = async () => {
      await page.locator('.nav-menu-open').click();
      await menu.locator('.nav-menu-head').waitFor();
    };
    const area = (name) => menu.getByLabel(`Páginas de ${name}`);
    const pages = [
      ['Finanças', 'Cartões', 'Cartões'],
      ['Finanças', 'Fixos e parcelas', 'Fixos e parcelas'],
      ['Planejar', 'Rotinas', 'Rotinas'],
      ['Cuidados', 'Constância', 'Constância'],
    ];
    for (const [group, item, title] of pages) {
      await open();
      await area(group).click();
      assert.equal(await menu.locator('details[open]').count(), 1, 'uma área aberta por vez');
      await menu.locator('.nav-menu-page').filter({ hasText: item }).click();
      await page.getByRole('heading', { level: 1, name: title, exact: true }).waitFor();
      assert.equal(await page.locator('#dlg').count(), 0, 'o menu fecha ao escolher');
      await page.goBack();
      await page.locator('.main[data-route="inicio"]').waitFor();
    }
    // O nome da área abre a tela principal dela, mesmo depois de outra página ter ficado aberta.
    for (const [group, title, tab] of [['Finanças', 'Finanças', 'Resumo'], ['Planejar', 'Planejar', 'Semana'], ['Cuidados', 'Cuidados', 'Hábitos']]) {
      await open();
      await menu.locator('.nav-menu-area').filter({ hasText: group }).click();
      await page.getByRole('heading', { level: 1, name: title, exact: true }).waitFor();
      await page.locator('.area-tab[aria-current="page"]').filter({ hasText: tab }).waitFor();
      await page.goBack();
      await page.locator('.main[data-route="inicio"]').waitFor();
    }
    // Fecha pelo X, por fora e pelo Voltar do aparelho, sem trocar de tela.
    const closers = [
      () => menu.locator('.dlg-close').click(),
      () => page.mouse.click(viewport.width - 12, viewport.height / 2),
      () => page.goBack(),
    ];
    for (const close of closers) {
      await open();
      await close();
      await menu.waitFor({ state: 'detached' });
      await page.locator('.main[data-route="inicio"]').waitFor();
    }
    // Fechar e Ajustes não saem da tela quando a lista rola.
    await open();
    await area('Finanças').click();
    await menu.locator('nav').evaluate((el) => { el.scrollTop = el.scrollHeight; });
    for (const fixed of ['.dlg-close', '.nav-menu-foot a']) {
      const box = await menu.locator(fixed).boundingBox();
      assert.ok(box.y >= 0 && box.y + box.height <= viewport.height, `${fixed} saiu da tela`);
    }
    await menu.locator('.dlg-close').click();
    await menu.waitFor({ state: 'detached' });
    // Já dentro de uma área, ela vem aberta e com a página atual marcada.
    await goTo(page, 'financas');
    await open();
    await menu.locator('details[open] .nav-menu-page[aria-current="page"]').filter({ hasText: 'Resumo' }).waitFor();
    assert.equal(await menu.locator('.nav-menu').evaluate((el) => el.scrollWidth > el.clientWidth), false, 'o menu rola para o lado');
  });
}

// Preparar a semana: o convite só aparece no domingo, nada muda até fechar, e o mais importante vai para Hoje.
for (const [size, viewport] of [['no celular', PHONE], ['a 320 px', NARROW], ['no computador', DESKTOP]]) {
  add(`preparar a semana ${size}`, viewport, async (page) => {
    await page.clock.install({ time: new Date('2026-12-27T10:00:00-03:00') });
    await openPreview(page, 'inicio');
    await page.locator('[data-action="week-prep-start"]').click();
    const step = (n) => page.locator(`.week-prep [data-step="${n}"], .week-prep[data-step="${n}"]`).first().waitFor();
    const next = () => page.locator('.week-prep-foot .btn').first().click();
    const fits = async (n) =>
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `passo ${n} rola para o lado`);
    for (const n of [1, 2, 3]) {
      await step(n);
      await fits(n);
      await next();
    }
    await step(4);
    await fits(4);
    await page.locator('.week-prep-pick').filter({ hasText: 'Escrever outra' }).click();
    await next();
    await page.getByText('Escreva o que mais importa.').first().waitFor();
    await page.locator('.week-prep-other').fill('Terminar o relatório');
    await next();
    await page.locator('.week-prep.is-done').waitFor();
    await page.locator('[data-action="week-prep-week"]').click();
    await page.locator('.area-tab[data-area-tab="semana"][aria-current="page"]').waitFor();
    await goTo(page, 'inicio');
    await page.getByText('Terminar o relatório').first().waitFor();
    assert.equal(await page.locator('.week-invite').count(), 0, 'o convite deve sumir depois de fechar a semana');
  });
}

// Planejar e Cuidados: mesma fileira de abas no mesmo lugar, e cada link do fim da aba abre e volta.
for (const [device, viewport] of [['celular', PHONE], ['computador', DESKTOP]]) {
  for (const [route, label, tabs] of [
    ['planejar', 'Planejar', ['semana', 'mes', 'ano', 'listas']],
    ['habitos', 'Cuidados', ['habitos', 'diario', 'ciclo']],
  ]) {
    add(`abas e páginas de ${label} abrem e voltam (${device})`, viewport, async (page) => {
      await openPreview(page, route);
      const current = (id) => page.locator(`.area-tab[data-area-tab="${id}"][aria-current="page"]`).waitFor();
      const fits = async (name) =>
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${name} rola para o lado`);
      const top = async () => Math.round((await page.locator('.area-tabs').boundingBox()).y);
      assert.deepEqual(await page.locator('.area-tab').evaluateAll((items) => items.map((item) => item.dataset.areaTab)), tabs);
      const firstTop = await top();
      for (const id of tabs) {
        await page.locator(`.area-tab[data-area-tab="${id}"]`).click();
        await current(id);
        await fits(id);
        assert.ok(Math.abs((await top()) - firstTop) <= 1, `a fileira de abas muda de lugar em ${id}`);
        const links = await page.locator('.area-links a').evaluateAll((items) => items.map((item) => item.getAttribute('href')));
        for (const [index, href] of links.entries()) {
          await page.locator(`.area-links a[href="${href}"]`).click();
          await page.locator('.area-back').waitFor();
          assert.ok(page.url().includes(href.split('?')[1]), `${href} não ficou no endereço`);
          await fits(href);
          if (index % 2) await page.goBack();
          else await page.locator('.area-back').click();
          await current(id);
        }
      }
      // O Voltar do aparelho desfaz a troca de aba.
      await page.locator(`.area-tab[data-area-tab="${tabs[0]}"]`).click();
      await current(tabs[0]);
      await page.goBack();
      await current(tabs.at(-1));
    });
  }
}

add('marcar hábito em Hoje e ver em Cuidados', PHONE, async (page) => {
  await openPreview(page);
  const habit = page.getByRole('checkbox', { name: 'Marcar: Dormir antes das 23h' });
  const id = await habit.getAttribute('data-id');
  await habit.click();
  await habit.waitFor({ state: 'detached' });
  await goTo(page, 'habitos');
  await page.locator(`.habit-row.is-done[data-habit-id="${id}"]`).waitFor();
});

add('registrar sintoma no ciclo', PHONE, async (page) => {
  await openPreview(page, 'habitos');
  await page.locator('.area-tab[data-area-tab="ciclo"]').click();
  await page.locator('.area-tab[data-area-tab="ciclo"][aria-current="page"]').waitFor();
  const cramp = page.locator('.main [data-action="cyc-quick"][data-c="pain"][data-v="cramp"]').first();
  const before = await cramp.getAttribute('aria-pressed');
  const after = String(before !== 'true');
  await cramp.click();
  await page.locator(`.main [data-action="cyc-quick"][data-c="pain"][data-v="cramp"][aria-pressed="${after}"]`).first().waitFor();
  // Sai e volta: a marca precisa ter ficado guardada, não só pintada.
  await goTo(page, 'inicio');
  await goTo(page, 'habitos');
  await page.locator('.area-tab[data-area-tab="ciclo"]').click();
  assert.equal(await cramp.getAttribute('aria-pressed'), after);
});

for (const [device, viewport] of [['celular estreito', NARROW], ['celular pequeno', SMALL_PHONE], ['celular', PHONE], ['computador', DESKTOP]]) {
  add(`topo sem nada encostado (${device})`, viewport, async (page) => {
    await openPreview(page);
    for (const route of AREAS) {
      await goTo(page, route);
      for (const scrolled of [false, true]) {
        const problems = await page.evaluate(measureHeader, scrolled);
        assert.deepEqual(problems, [], `${route}${scrolled ? ' rolado' : ''}: ${problems.join('; ')}`);
      }
    }
  });
}

// Roda dentro da página: compara a caixa de cada item visível do topo, usando o texto real, não o bloco.
add('lembretes vêm desligados e abrem as opções ao ligar', PHONE, async (page) => {
  await page.goto(`${BASE}/?preview#config`);
  const reminders = page.locator('.settings-link[data-settings-tab="lembretes"]');
  assert.match(await reminders.innerText(), /Desligados/);
  await reminders.click();
  const main = page.locator('#settings-reminders-on');
  assert.equal(await main.getAttribute('aria-pressed'), 'false');
  assert.equal(await page.locator('#settings-reminders-bills').count(), 0);
  await main.click();
  await page.locator('#settings-reminders-bills[aria-pressed="true"]').waitFor();
  assert.equal(await page.locator('#settings-reminders-hide').getAttribute('aria-pressed'), 'true');
  await page.locator('#settings-reminders-habits').click();
  await page.locator('#settings-reminders-habits[aria-pressed="true"]').waitFor();
  assert.equal(await page.locator('.reminder-time').count(), 3);
  await page.locator('.settings-back').click();
  assert.match(await reminders.innerText(), /Ligados/);
});

add('Ajustes: cada item do menu abre a própria seção e volta para a lista', PHONE, async (page) => {
  await page.goto(`${BASE}/?preview#config`);
  await page.locator('.settings-link').first().waitFor();
  const tabs = await page.locator('.settings-link').evaluateAll((links) => links.map((link) => link.dataset.settingsTab));
  assert.equal(tabs.length, 8);
  for (const tab of tabs) {
    const link = page.locator(`.settings-link[data-settings-tab="${tab}"]`);
    await link.click();
    await page.locator('#settings-content section').first().waitFor();
    await page.locator('.settings-back').click();
    await link.waitFor();
  }
  assert.equal(await page.locator('.settings-signout').count(), 0);
});

// Finge ser o app do celular: guarda o que o Aurora pede ao sistema e responde como ele.
const fakeApp = (platform) => {
  const plugins = {
    Filesystem: ['rmdir', 'writeFile'],
    Share: ['share'],
    LocalNotifications: ['checkPermissions', 'requestPermissions', 'getPending', 'cancel', 'schedule', 'createChannel'],
    AuroraAppleSignIn: ['authorize'],
    App: ['getLaunchUrl'],
    StatusBar: ['setStyle', 'setBackgroundColor'],
  };
  window.nativeCalls = [];
  let pending = [];
  if (platform === 'ios') window.webkit = { messageHandlers: { bridge: { postMessage() {} } } };
  else window.androidBridge = { postMessage() {} };
  window.Capacitor = {
    isNativePlatform: () => true,
    PluginHeaders: Object.entries(plugins).map(([name, methods]) => ({
      name,
      methods: [
        ...methods.map((method) => ({ name: method, rtype: 'promise' })),
        { name: 'addListener' },
        { name: 'removeListener' },
      ],
    })),
    nativeCallback: () => '1',
    nativePromise: async (plugin, method, options) => {
      window.nativeCalls.push({ plugin, method, options: JSON.parse(JSON.stringify(options || {})) });
      if (method === 'writeFile') return { uri: `file:///cache/${options.path}` };
      if (/Permissions$/.test(method)) return { display: 'granted' };
      if (method === 'getPending') return { notifications: pending };
      if (method === 'schedule') pending = options.notifications;
      if (method === 'share' && window.cancelShare) throw new Error('Share canceled');
      return {};
    },
  };
};

add('no app do celular: salvar arquivo abre a janela do sistema', PHONE, async (page) => {
  await page.addInitScript(fakeApp, 'android');
  await page.goto(`${BASE}/?preview#inicio`);
  const result = await page.evaluate(async () => {
    const { downloadFile } = await import('/src/js/utils/download.js');
    const saved = await downloadFile('backup.json', '{"nome":"João"}', 'application/json');
    window.cancelShare = true;
    return { saved, canceled: await downloadFile('b.json', '{}', 'application/json'), calls: window.nativeCalls };
  });
  assert.equal(result.saved, true);
  assert.equal(result.canceled, false, 'fechar a janela não conta como salvo');
  const write = result.calls.find((call) => call.method === 'writeFile').options;
  assert.equal(Buffer.from(write.data, 'base64').toString('utf8'), '{"nome":"João"}');
  assert.deepEqual(result.calls.find((call) => call.method === 'share').options.files, [`file:///cache/${write.path}`]);
});

add('no app Android: a lista de bancos só entra depois da primeira letra', PHONE, async (page) => {
  await page.addInitScript(fakeApp, 'android');
  await openPreview(page, 'financas');
  await page.locator('.area-tab[data-area-tab="contas"]').click();
  await page.locator('.main [data-action="acct-new"]').first().click();
  const bank = page.locator('#dlg [data-dlg="bank"]');
  await bank.waitFor();
  assert.equal(await bank.getAttribute('list'), null, 'campo vazio não abre a lista inteira');
  await bank.fill('Nu');
  assert.equal(await bank.getAttribute('list'), 'finance-bank-options');
  await bank.fill('');
  assert.equal(await bank.getAttribute('list'), null);
});

add('no app do celular: os lembretes são trocados sem repetir', PHONE, async (page) => {
  await page.addInitScript(fakeApp, 'android');
  await page.goto(`${BASE}/?preview#inicio`);
  const calls = await page.evaluate(async () => {
    const { replaceNativeReminders } = await import('/src/js/services/reminder-local.js');
    const item = (minutes) => ({
      title: `Aviso ${minutes}`,
      body: 'Texto',
      url: '/financas',
      fire_at: new Date(Date.now() + minutes * 60000).toISOString(),
    });
    window.nativeCalls = [];
    await replaceNativeReminders([-5, ...Array.from({ length: 80 }, (_, index) => index + 1)].map(item));
    await replaceNativeReminders([item(7)]);
    return window.nativeCalls;
  });
  const [first, second] = calls.filter((call) => call.method === 'schedule').map((call) => call.options.notifications);
  assert.equal(first.length, 60, 'o iPhone aceita no máximo 64');
  assert.equal(first[0].title, 'Aviso 1', 'aviso que já passou fica de fora');
  assert.equal(calls.find((call) => call.method === 'cancel').options.notifications.length, 60);
  assert.deepEqual(second.map(({ title, extra }) => [title, extra.url]), [['Aviso 7', '/financas']]);
});

add('Entrar com Apple aparece só no app do iPhone', PHONE, async (page) => {
  const count = async () => {
    await page.goto(`${BASE}/entrar`);
    await page.locator('[data-oauth-provider="google"]').waitFor();
    return page.locator('[data-oauth-provider="apple"]').count();
  };
  assert.equal(await count(), 0);
  await page.addInitScript(fakeApp, 'ios');
  assert.equal(await count(), 1);
  assert.equal(await page.locator('.au-back').isVisible(), false, 'o app não tem página inicial para voltar');
});

async function measureHeader(scrolled) {
  const main = document.querySelector('.main');
  main.style.minHeight = '2400px';
  scrollTo(0, scrolled ? 400 : 0);
  const root = document.documentElement;
  const deadline = Date.now() + 3000;
  while ((root.dataset.scrolled === 'true') !== scrolled && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  // Espera as animações do topo pararem antes de medir.
  await Promise.race([
    Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => {}))),
    new Promise((resolve) => setTimeout(resolve, 1500)),
  ]);
  const visible = (element) => {
    for (let node = element; node && node !== document.body; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.clipPath === 'inset(50%)') return false;
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) < 0.05) return false;
    }
    return element.getClientRects().length > 0;
  };
  const pieces = [
    ['símbolo', '.topbar .brand svg'],
    ['nome da tela', '.content-head-title'],
    ['marca', '.topbar .brand .wordmark'],
    ['novidades', '.header-news'],
    ['busca', '.header-search'],
    ['tema', '.header-theme'],
    ['aparência', '.look-menu-trigger'],
    ['conta', '.header-account-trigger'],
  ];
  const boxes = [];
  for (const [name, selector] of pieces) {
    const element = [...document.querySelectorAll(selector)].find(visible);
    if (!element) continue;
    const range = document.createRange();
    range.selectNodeContents(element);
    const box = name === 'nome da tela' || name === 'marca' ? range.getBoundingClientRect() : element.getBoundingClientRect();
    if (box.width) boxes.push({ name, left: box.left, right: box.right, top: box.top, bottom: box.bottom });
  }
  const problems = [];
  if (!boxes.some(({ name, left, right }) => name === 'símbolo' && right - left >= 16)) problems.push('o sol da marca sumiu ou encolheu');
  if (innerWidth >= 900 && !boxes.some(({ name }) => name === 'busca')) problems.push('a busca sumiu');
  if (root.scrollWidth > innerWidth) problems.push(`a tela rola ${root.scrollWidth - innerWidth} px para o lado`);
  boxes.forEach((a, index) => {
    if (a.left < 0 || a.right > innerWidth) problems.push(`${a.name} sai da tela`);
    for (const b of boxes.slice(index + 1)) {
      const x = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (x > 1 && y > 1) problems.push(`${a.name} sobre ${b.name} (${Math.round(x)} px)`);
    }
  });
  return problems;
}

add('buscar pelo menu', PHONE, async (page) => {
  await openPreview(page);
  assert.equal(await page.locator('.header-search').isVisible(), false, 'a lupa voltou ao topo');
  await page.locator('.nav-menu-open').click();
  await page.locator('.nav-menu-search').click();
  await page.locator('#dlg[data-dialog-type="search"] input').first().fill('orçamento');
  await page.locator('#global-search-results').getByText('Revisar orçamento mensal').first().waitFor();
});

add('o "+" sai ao descer e volta ao subir', PHONE, async (page) => {
  await openPreview(page, 'financas');
  const fab = page.locator('.capture-fab');
  await page.mouse.move(200, 400);
  await page.mouse.wheel(0, 300);
  await fab.waitFor({ state: 'hidden' });
  await page.mouse.wheel(0, -100);
  await fab.waitFor({ state: 'visible' });
  await goTo(page, 'inicio');
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await fab.waitFor({ state: 'visible' });
  const covered = await page.evaluate(() => {
    const plus = document.querySelector('.capture-fab').getBoundingClientRect();
    return [...document.querySelectorAll('.main :is(button, a, input)')].filter((el) => {
      const box = el.getBoundingClientRect();
      // Item dentro de uma parte fechada ("Feitas") tem medida, mas não aparece.
      return el.checkVisibility() && box.width && box.bottom > plus.top && box.top < plus.bottom && box.right > plus.left && box.left < plus.right;
    }).map((el) => el.textContent.trim() || el.getAttribute('aria-label'));
  });
  assert.deepEqual(covered, [], 'no fim da página o + cobre algum botão');
});

add('limite soma as subcategorias', PHONE, async (page) => {
  await openPreview(page, 'financas');
  await page.locator('.area-tab[data-area-tab="orcamento"]').click();
  await page.locator('.area-page [href*="tela=limites"]').first().click();
  const row = page.locator('li[data-cat-name="Compras"]').first();
  if (!(await row.isVisible())) await page.locator('details').filter({ has: page.locator('#budget-other-list') }).locator('summary').click();
  await row.locator('button').click();
  assert.ok(await page.locator('[data-dlg="subs"]').isChecked(), 'limite novo já vem somando');
  await page.locator('#dlg [data-dlg="limit"]').fill('300,00');
  await page.locator('#dlg button[type="submit"]').click();
  await page.locator('#dlg').waitFor({ state: 'detached' });
  await page.locator('li[data-cat-name="Compras"]').getByText('com subcategorias').waitFor();
  await page.locator('li[data-cat-name="Alimentação"] button').first().click();
  assert.equal(await page.locator('[data-dlg="subs"]').isChecked(), false, 'limite que já existia fica como estava');
});

add('entrar na conta', PHONE, async (page, { allowError }) => {
  const now = new Date().toISOString();
  const { createLegalConsentMetadata } = await loadConsent();
  const user = {
    id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', role: 'authenticated',
    email: 'pessoa@example.com', email_confirmed_at: now, created_at: now, updated_at: now,
    app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: { name: 'Pessoa', ...createLegalConsentMetadata() }, identities: [],
  };
  const tables = {
    user_settings: [{ enabled_areas: { habits: true }, preferences: { onboardingComplete: true, introSeen: true } }],
    tasks: [{
      id: '00000000-0000-4000-8000-000000000201', title: 'Tarefa da conta', is_completed: false,
      due_date: new Date().toLocaleDateString('en-CA'), priority: 'normal', sort_order: 1, focus_seconds: 0,
    }],
  };
  const TABLES = ['profiles', 'user_settings', 'task_lists', 'tags', 'tasks', 'subtasks', 'task_tag_assignments',
    'weekly_reflections', 'daily_checkins', 'habits', 'habit_logs', 'water_logs', 'gym_templates',
    'gym_template_exercises', 'gym_logs', 'finance_accounts', 'finance_recurrences', 'finance_transactions',
    'finance_budgets', 'finance_goals', 'cycle_periods', 'cycle_days', 'weight_logs', 'trash_records'];
  await page.route(`${AUTH_URL}/**`, (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const reply = (status, body) => route.fulfill({
      status,
      contentType: 'application/json',
      headers: {
        'access-control-allow-origin': BASE,
        'access-control-allow-headers': request.headers()['access-control-request-headers'] || '*',
        'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS',
      },
      body: JSON.stringify(body),
    });
    if (request.method() === 'OPTIONS') return reply(200, {});
    if (pathname === '/auth/v1/token') {
      if (request.postDataJSON().password !== 'senha-de-teste') {
        return reply(400, { code: 'invalid_credentials', msg: 'Invalid login credentials' });
      }
      return reply(200, {
        access_token: 'e2e-access-token', refresh_token: 'e2e-refresh-token', token_type: 'bearer',
        expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user,
      });
    }
    if (pathname === '/auth/v1/user') return reply(200, user);
    if (pathname === '/rest/v1/rpc/load_relational_account') {
      return reply(200, Object.fromEntries(TABLES.map((table) => [table, tables[table] || []])));
    }
    if (pathname === '/rest/v1/rpc/apply_relational_changes') {
      return reply(200, request.postDataJSON().p_changes.map(({ table, rows }) => ({
        table, rows: rows.map((row) => ({ ...row, updated_at: now })),
      })));
    }
    if (pathname === '/functions/v1/google-calendar') return reply(200, { connections: [], events: [] });
    if (request.method() === 'GET') return reply(200, tables[pathname.split('/').pop()] || []);
    return reply(200, { ok: true });
  });
  allowError(/status of 400/);
  await page.goto(`${BASE}/entrar`);
  await page.locator('#account-email').fill(user.email);
  await page.locator('#account-password').fill('senha-errada');
  await page.locator('.account-form button[type="submit"]').click();
  await page.locator('.account-form').getByText(/senha|incorret/i).last().waitFor();
  assert.equal(await page.locator('.app').count(), 0, 'senha errada não entra');
  await page.locator('#account-password').fill('senha-de-teste');
  await page.locator('.account-form button[type="submit"]').click();
  await page.locator('.main[data-route="inicio"]').getByText('Tarefa da conta').first().waitFor();
});

add('cadastro por e-mail passa na primeira tentativa', PHONE, async (page, { allowError }) => {
  let sent = null;
  await page.route(`${AUTH_URL}/**`, (route) => {
    const request = route.request();
    if (new URL(request.url()).pathname === '/auth/v1/signup' && request.method() === 'POST') sent = request.postDataJSON();
    return route.fulfill({
      status: request.method() === 'OPTIONS' ? 200 : 422,
      contentType: 'application/json',
      headers: {
        'access-control-allow-origin': BASE,
        'access-control-allow-headers': request.headers()['access-control-request-headers'] || '*',
      },
      body: JSON.stringify({ code: 'weak_password', msg: 'Password is weak' }),
    });
  });
  allowError(/status of 422/);
  await page.goto(`${BASE}/criar-conta`);
  await page.locator('[name="name"]').fill('Pessoa de teste');
  await page.locator('[name="email"]').fill('teste@example.test');
  await page.locator('[name="sex"]').evaluate((select) => {
    select.value = select.options[1].value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.locator('[name="menstrua"]').evaluate((select) => {
    select.value = 'nao';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.locator('[name="ageConfirmed"]').evaluate((input) => input.click());
  await page.locator('[name="password"]').fill('SenhaDeTeste2026');
  await page.locator('[name="confirmPassword"]').fill('SenhaDeTeste2026');
  await page.locator('.account-submit-reason').getByText('Falta na senha: um símbolo').waitFor();
  await page.locator('[name="password"]').fill('SenhaDeTeste@2026');
  await page.locator('[name="confirmPassword"]').fill('SenhaDeTeste@2026');
  for (const name of ['terms', 'privacy']) {
    await page.locator(`.account-terms-label [data-legal-document="${name}"]`).click();
    const content = page.locator('dialog[data-legal-modal] [data-legal-dialog-content]');
    await content.getByRole('heading').first().waitFor();
    await page.waitForTimeout(200);
    await content.evaluate((element) => element.scrollTo(0, element.scrollHeight));
    await page.waitForTimeout(100);
    await page.keyboard.press('Escape');
  }
  await page.locator('.account-terms-hint').getByText('Você leu os dois documentos').waitFor();
  await page.locator('[name="termsAccepted"]').evaluate((input) => input.click());
  await page.locator('.account-form button[type="submit"]').click();
  await page.locator('.account-message').filter({ hasText: /\S/ }).waitFor();
  assert.equal(sent?.email, 'teste@example.test', await page.locator('.account-message').innerText());
});

add('tarefa em aberto continua no Início à noite', PHONE, async (page) => {
  await page.clock.install({ time: new Date('2026-12-22T21:00:00-03:00') });
  await openPreview(page, 'inicio');
  await page.locator('.main .hoje-main').getByText('Revisar orçamento mensal').first().waitFor();
});

async function runCase(browser, { name, viewport, run }) {
  const started = Date.now();
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  const allowed = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  let failure = null;
  let timer;
  try {
    await Promise.race([
      run(page, { allowError: (pattern) => allowed.push(pattern) }),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`passou de ${CASE_LIMIT / 1000} s`)), CASE_LIMIT);
      }),
    ]);
  } catch (error) {
    failure = error.message.replace(/\x1b\[\d+m/g, '').split('\n').slice(0, 6).map((line) => line.slice(0, 200)).join('\n');
  }
  clearTimeout(timer);
  const unexpected = errors.filter((text) => !allowed.some((pattern) => pattern.test(text)));
  if (unexpected.length) failure = `${failure ? `${failure}\n` : ''}erro na página: ${unexpected.slice(0, 3).join(' | ')}`;
  await context.close();
  console.log(`${failure ? 'FALHOU' : 'ok    '}  ${name}  ${((Date.now() - started) / 1000).toFixed(1)} s`);
  if (failure) console.log(failure.replace(/^/gm, '        '));
  return !failure;
}

(async () => {
  const filters = process.argv.slice(2).map((text) => text.toLowerCase());
  const queue = cases.filter(({ name }) => !filters.length || filters.some((part) => name.toLowerCase().includes(part)));
  if (!queue.length) throw new Error('Nenhum teste com esse nome.');
  const total = queue.length;
  // Configuração de mentira: o teste de entrar responde no lugar do Supabase e nada sai do computador.
  process.env.VITE_SUPABASE_LOCAL_URL = AUTH_URL;
  process.env.VITE_SUPABASE_LOCAL_ANON_KEY = 'aurora-e2e-public-key';
  const { createServer } = await import('vite');
  const server = await createServer({ root: ROOT, server: { host: '127.0.0.1', port: 0, open: false }, logLevel: 'error' });
  let browser;
  let passed = 0;
  try {
    await server.listen();
    BASE = `http://127.0.0.1:${server.httpServer.address().port}`;
    browser = await chromium.launch();
    // A primeira carga compila o app; sem ela, os casos em paralelo disputam essa espera.
    const warm = await browser.newPage();
    await warm.goto(`${BASE}/?preview#inicio`);
    await warm.locator('.main').waitFor({ timeout: 45000 });
    await warm.close();
    await Promise.all(Array.from({ length: PARALLEL }, async () => {
      while (queue.length) if (await runCase(browser, queue.shift())) passed += 1;
    }));
  } finally {
    await browser?.close();
    await server.close();
  }
  console.log(`\n${passed} de ${total} passaram.`);
  process.exit(passed === total ? 0 : 1);
})().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
