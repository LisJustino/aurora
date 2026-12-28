// Entrar na conta, resolver o dia, ficar sem internet e reabrir igual, com o Supabase de mentira no lugar do real.
const assert = require('node:assert/strict');
const {
  DATABASE_URL,
  DATABASE_KEY,
  email,
  password,
  prepare,
  title,
  waitTitle,
  areaTitle,
  press,
  enter,
  setOnline,
  comeBack,
  pull,
  path,
} = require('../support/fake-account.cjs');

process.env.VITE_SUPABASE_LOCAL_URL = DATABASE_URL;
process.env.VITE_SUPABASE_LOCAL_ANON_KEY = DATABASE_KEY;
const runCases = require('./run-cases.cjs');

const error = (page) => page.locator('#form-error').innerText();
const waitBar = (page, text) => page.locator('#save-status', { hasText: text }).waitFor();
const waitSaved = (page) =>
  page.waitForFunction(() => document.querySelector('#save-status').textContent === '', null, { timeout: 5000 });
async function waitUntil(check) {
  for (let tries = 0; !check(); tries++) {
    assert.ok(tries < 100, `esperei à toa: ${check}`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}
/** A sessão acabou em outra aba. */
const endSession = (page) =>
  page.evaluate(() => {
    const key = Object.keys(localStorage).find((name) => name.endsWith('-auth-token'));
    new BroadcastChannel(key).postMessage({ event: 'SIGNED_OUT', session: null });
  });
const signOut = async (page) => {
  await page.locator('.topbar .avatar, .account-bar > button').and(page.locator(':visible')).click();
  await page.locator('.account-menu.show').getByRole('button', { name: 'Sair da conta' }).click();
};

const cases = {
  async 'o que falta aparece embaixo e o foco vai para o campo'(page, { supabase }) {
    await press(page, 'Entrar');
    assert.equal(await error(page), 'Confira o e-mail. Ex.: nome@exemplo.com');
    await page.locator('#email').fill(email);
    await press(page, 'Entrar');
    assert.equal(await error(page), 'Falta a senha. Se preferir, entre com código.');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'password');
    await page.locator('#password').fill('outra senha');
    await press(page, 'Entrar');
    await page.locator('#form-error', { hasText: 'E-mail ou senha não conferem' }).waitFor();
    assert.equal(await page.locator('#password').inputValue(), 'outra senha');
    assert.deepEqual(supabase.requests, ['POST auth/v1/token']);
  },
  async 'entra, resolve, recarrega e está igual'(page, { supabase, user }) {
    await enter(page);
    assert.equal(path(page), '/inicio');
    await page.locator('.path-now .btn-primary').click();
    await waitTitle(page, 'Faltam 5 coisas');
    if (page.viewportSize().width >= 992) {
      await page.locator('#capture-text').fill('dentista às 17h');
      await page.keyboard.press('Enter');
    } else {
      await page.locator('#tabs .tab-add').click();
      const sheet = page.locator('.sheet.show:not(.hiding)');
      await sheet.getByRole('button', { name: 'Compromisso' }).click();
      await sheet.locator('[name=title]').fill('Dentista');
      await sheet.locator('select').selectOption('17:00');
      await press(page, 'Marcar compromisso');
    }
    await waitTitle(page, 'Faltam 6 coisas');
    // O aviso espera enquanto o mouse está sobre ele.
    await page.mouse.move(0, 0);
    await page.waitForFunction(() => !document.querySelector('.toast-area .show'), null, { timeout: 9000 });
    const before = await page.locator('#page').innerText();
    await page.reload();
    await waitTitle(page, 'Faltam 6 coisas');
    assert.equal(await page.locator('#page').innerText(), before);
    const saved = user.database.rows('tasks').find((task) => task.title === 'Dentista');
    assert.equal(saved.planned_time, '17:00');
    assert.equal(supabase.requests.filter((request) => request === 'POST auth/v1/token').length, 1);
  },
  async 'a marcação é guardada no toque, antes de a lista mudar'(page) {
    await enter(page);
    const warned = await page.evaluate(() => {
      document.querySelector('.path-now .btn-primary').click();
      return !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
    });
    assert.ok(warned, 'fechar a página logo depois do toque precisa avisar');
    await waitTitle(page, 'Faltam 5 coisas');
  },
  async 'manter conectado vale para a próxima visita; sem ele, a sessão some ao fechar'(page, { base }) {
    await page.locator('[name=remember]').uncheck();
    await enter(page);
    const visit = await page.context().newPage();
    await visit.goto(`${base}/inicio`);
    await waitTitle(visit, 'Entre no seu dia.');
    await visit.locator('[name=remember]').check();
    await enter(visit);
    await visit.close();
    const later = await page.context().newPage();
    await later.goto(`${base}/`);
    await waitTitle(later, 'Faltam 6 coisas');
    assert.equal(path(later), '/inicio');
  },
  async 'entra com o código do e-mail, mesmo se a página recarregar no meio'(page, { supabase }) {
    await press(page, 'Entrar com código');
    assert.equal(await error(page), 'Escreva o seu e-mail para receber o código.');
    await page.locator('#email').fill(email);
    await press(page, 'Entrar com código');
    await waitTitle(page, 'Olhe o seu e-mail.');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'code');
    await press(page, 'Mandar de novo');
    await page.locator('#form-error', { hasText: 'Espere um minuto' }).waitFor();
    await page.reload();
    await page.locator('#email').fill(email);
    await page.locator('#code').fill('000');
    await press(page, 'Entrar');
    assert.equal(await error(page), 'O código tem 6 números.');
    const code = supabase.codeFor(email);
    await page.locator('#code').fill(`${code.slice(0, 3)} ${code.slice(3)}`);
    assert.equal(await page.locator('#code').inputValue(), code);
    await press(page, 'Entrar');
    await waitTitle(page, 'Faltam 6 coisas');
  },
  async 'esqueci a senha: código, senha nova e já está dentro'(page, { supabase, user }) {
    await page.locator('#email').fill(email);
    await press(page, 'Esqueci a senha');
    await waitTitle(page, 'Olhe o seu e-mail.');
    await page.locator('#code').fill(supabase.codeFor(email));
    await press(page, 'Continuar');
    await waitTitle(page, 'Crie uma senha nova.');
    await page.locator('#password').fill('curta');
    assert.equal(await page.locator('#password-hint').innerText(), 'Faltam 7 caracteres.');
    await press(page, 'Mostrar a senha');
    assert.equal(await page.locator('#password').getAttribute('type'), 'text');
    await page.locator('#password').fill('uma frase bem curta');
    await press(page, 'Salvar e entrar');
    await waitTitle(page, 'Faltam 6 coisas');
    assert.equal(user.password, 'uma frase bem curta');
    assert.equal(path(page), '/inicio');
  },
  async 'Google leva e traz de volta; desistir volta para a entrada'(page, { supabase, user, base }) {
    await page.goto(`${base}/entrar?error=access_denied`);
    await page.locator('#form-error', { hasText: 'Não deu para concluir a entrada' }).waitFor();
    assert.equal(path(page), '/entrar', 'recarregar não repete o erro');
    await press(page, 'Continuar com Google');
    await page.locator('#form-error', { hasText: 'Não deu para concluir a entrada' }).waitFor();
    assert.equal(path(page), '/entrar');
    supabase.google = user;
    await press(page, 'Continuar com Google');
    await waitTitle(page, 'Faltam 6 coisas');
    assert.equal(path(page), '/inicio');
    assert.equal(await page.evaluate(() => sessionStorage.length), 0, 'manter conectado também vale para o Google');
  },
  async 'conta nova do Google conta o nome e aceita os termos antes de abrir'(page, { supabase }) {
    supabase.google = supabase.addUser({
      email: 'nova@exemplo.com',
      name: '',
      provider: 'google',
      metadata: { full_name: 'Joana Dias' },
    });
    await press(page, 'Continuar com Google');
    await waitTitle(page, 'Falta pouco.');
    assert.ok(!supabase.requests.some((request) => request.includes('load_relational_account')));
    assert.equal(await page.locator('#name').inputValue(), 'Joana Dias');
    await page.locator('#name').fill('Jo');
    await press(page, 'Continuar');
    assert.equal(await error(page), 'O aurora é para quem tem 16 anos ou mais.');
    await page.locator('[name=age]').check();
    await press(page, 'Continuar');
    assert.equal(await error(page), 'Falta aceitar os termos.');
    await page.locator('[name=terms]').check();
    await press(page, 'Continuar');
    // O nome acabou de ser dito: o começo já abre no passo seguinte.
    await waitTitle(page, 'O que entra no seu dia?');
    assert.equal(supabase.google.metadata.age_confirmed, true);
    const profile = () => supabase.google.database.rows('profiles')[0];
    await waitUntil(() => profile().preferred_name === 'Jo');
  },
  async 'termos novos pedem aceite uma vez só'(page, { user }) {
    user.metadata.privacy_policy_version = '1.0';
    await page.locator('#email').fill(email);
    await page.locator('#password').fill(password);
    await press(page, 'Entrar');
    await waitTitle(page, 'Os termos mudaram.');
    await page.getByRole('link', { name: 'Política de Privacidade' }).click();
    const sheet = page.locator('.sheet.show');
    await sheet.getByText('Quem cuida dos seus dados').first().waitFor();
    assert.equal(page.context().pages().length, 1);
    await sheet.getByRole('button', { name: 'Fechar' }).click();
    await sheet.waitFor({ state: 'detached' });
    await page.locator('[name=terms]').check();
    await press(page, 'Continuar');
    await waitTitle(page, 'Faltam 6 coisas');
    await page.reload();
    await waitTitle(page, 'Faltam 6 coisas');
  },
  async 'sem internet a mudança espera, avisa e é salva quando ela volta'(page, { supabase, user }) {
    await enter(page);
    await setOnline(page, supabase, false);
    await waitBar(page, 'O que você mudar é salvo quando ela voltar');
    await page.locator('.path-now .btn-primary').click();
    await waitTitle(page, 'Faltam 5 coisas');
    await page.locator('.path-now .btn-primary').click();
    await waitTitle(page, 'Faltam 4 coisas');
    await waitBar(page, '2 mudanças por salvar');
    const warning = page.waitForEvent('dialog', { timeout: 5000 });
    await page.close({ runBeforeUnload: true });
    await (await warning).dismiss();
    await signOut(page);
    await page.getByRole('dialog', { name: 'Faltam salvar 2 mudanças' }).waitFor();
    await press(page, 'Ficar na conta');
    await page.locator('.sheet').waitFor({ state: 'detached' });
    assert.ok(await page.evaluate(() => document.activeElement.matches('[data-bs-toggle=dropdown]')));
    await setOnline(page, supabase, true);
    await waitSaved(page);
    await page.locator('#toast', { hasText: '2 mudanças salvas' }).waitFor();
    const saved = (table, name) => user.database.rows(table).find((row) => (row.title || row.description) === name);
    assert.ok(saved('tasks', 'Enviar o relatório do mês').is_completed);
    assert.ok(saved('finance_transactions', 'Freela do site').is_paid);
    await page.reload();
    await waitTitle(page, 'Faltam 4 coisas');
  },
  async 'sem internet, fechar o app não perde a mudança'(page, { supabase, user }) {
    await enter(page);
    supabase.down = true;
    await page.locator('.path-now .btn-primary').click();
    await waitBar(page, 'Fica guardado neste aparelho');
    page.once('dialog', (dialog) => dialog.accept());
    await page.reload();
    supabase.down = false;
    await page.reload();
    await waitTitle(page, 'Faltam 5 coisas');
    await waitUntil(() =>
      user.database.rows('tasks').some((task) => task.title === 'Enviar o relatório do mês' && task.is_completed),
    );
    await page.waitForFunction(() => !localStorage.getItem('aurora.pending-changes'));
  },
  async 'fazer e desfazer sem internet não deixa nada por salvar'(page, { supabase }) {
    await enter(page);
    await setOnline(page, supabase, false);
    await page.locator('.path-now .btn-primary').click();
    await waitBar(page, '1 mudança por salvar');
    await press(page, 'Desfazer');
    await waitTitle(page, 'Faltam 6 coisas');
    await waitBar(page, 'O que você mudar é salvo quando ela voltar');
    await setOnline(page, supabase, true);
    await page.locator('#toast', { hasText: 'Tudo salvo' }).waitFor();
    assert.ok(!supabase.requests.some((request) => request.includes('apply_relational_changes')));
  },
  async 'ao voltar para o app depois de um tempo, aparece o que mudou no outro aparelho'(page, { base }) {
    await enter(page);
    const other = await page.context().newPage();
    await other.goto(`${base}/inicio`);
    await waitTitle(other, 'Faltam 6 coisas');
    await other.locator('.path-now .btn-primary').click();
    await waitTitle(other, 'Faltam 5 coisas');
    await comeBack(page, 1);
    await page.waitForTimeout(300);
    assert.equal(await title(page), 'Faltam 6 coisas');
    await comeBack(page, 10);
    await waitTitle(page, 'Faltam 5 coisas');
  },
  async 'puxar a tela traz o que mudou em outro aparelho'(page, { base, width }) {
    if (width >= 992) return;
    await enter(page);
    const other = await page.context().newPage();
    await other.goto(`${base}/inicio`);
    await waitTitle(other, 'Faltam 6 coisas');
    await other.locator('.path-now .btn-primary').click();
    await waitTitle(other, 'Faltam 5 coisas');
    await waitSaved(other);
    await other.close();
    await page.bringToFront();
    await pull(page, 70);
    await page.waitForFunction(() => !document.querySelector('.pull-notice'));
    assert.equal(await title(page), 'Faltam 6 coisas', 'puxar pouco não atualiza');
    await pull(page, 220, { from: [180, 90] });
    await page.locator('.pull-notice', { hasText: 'Atualizando…' }).waitFor();
    await waitTitle(page, 'Faltam 5 coisas');
    await page.waitForFunction(() => !document.querySelector('.pull-notice'));
    assert.equal(await page.locator('#page').evaluate((area) => area.style.translate), '');
  },
  async 'puxar sem internet avisa, e com a folha aberta não faz nada'(page, { supabase, width }) {
    if (width >= 992) return;
    await enter(page);
    await page.locator('.path-item .path-text').first().click();
    await page.locator('.offcanvas.show').waitFor();
    await pull(page, 220, { from: [180, 40] });
    assert.equal(await page.locator('.pull-notice').count(), 0);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.offcanvas.show, .offcanvas-backdrop'));
    await setOnline(page, supabase, false);
    // Em tela curta, abrir a folha rolou a página. O gesto só vale no topo e parado.
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(500);
    await pull(page, 220);
    await page.locator('#toast', { hasText: 'Sem internet para atualizar' }).waitFor();
  },
  async 'erro ao salvar oferece tentar de novo'(page, { supabase }) {
    await enter(page);
    supabase.failSave = { code: 'XX000', message: 'erro interno' };
    await page.locator('.path-now .btn-primary').click();
    await waitBar(page, '1 mudança sem salvar');
    await press(page, 'Tentar de novo');
    await waitSaved(page);
    await page.locator('#toast', { hasText: '1 mudança salva' }).waitFor();
    await page.reload();
    await waitTitle(page, 'Faltam 5 coisas');
  },
  async 'mudou no outro aparelho: as duas mudanças ficam'(page, { base, user }) {
    await enter(page);
    const other = await page.context().newPage();
    await other.goto(`${base}/inicio`);
    await waitTitle(other, 'Faltam 6 coisas');
    const report = () => user.database.rows('tasks').find((task) => task.title === 'Enviar o relatório do mês');
    const lateDay = report().due_date;
    await other.locator('.path-now .btn-light').click();
    await waitTitle(other, 'Faltam 5 coisas');
    await waitUntil(() => report().due_date !== lateDay);
    await page.locator('.path-now .btn-primary').click();
    await waitTitle(page, 'Faltam 5 coisas');
    await waitUntil(() => report().is_completed);
    assert.notEqual(report().due_date, lateDay);
    await page.reload();
    await waitTitle(page, 'Faltam 5 coisas');
    assert.equal(await page.locator('.path-next', { hasText: 'Enviar o relatório' }).count(), 0);
  },
  async 'sessão que acaba pede para entrar de novo e não perde o que faltava salvar'(page, { supabase }) {
    await enter(page);
    supabase.failSave = { code: 'XX000', message: 'erro interno' };
    await page.locator('.path-now .btn-primary').click();
    await waitBar(page, '1 mudança sem salvar');
    await endSession(page);
    await page.locator('#form-error', { hasText: 'Entre de novo para salvar o que faltou' }).waitFor();
    await page.locator('#email').fill(email);
    await page.locator('#password').fill(password);
    await press(page, 'Entrar');
    await waitTitle(page, 'Faltam 5 coisas');
    await waitSaved(page);
    await page.reload();
    await waitTitle(page, 'Faltam 5 coisas');
  },
  async 'quem entra depois não recebe o que a outra pessoa deixou por salvar'(page, { supabase, user }) {
    const metadata = { ...user.metadata, name: 'Joana', preferred_name: 'Joana' };
    const joana = supabase.addUser({ email: 'joana@exemplo.com', password, metadata });
    await enter(page);
    supabase.failSave = { code: 'XX000', message: 'erro interno' };
    await page.locator('.path-now .btn-primary').click();
    await waitBar(page, '1 mudança sem salvar');
    await endSession(page);
    await page.locator('#form-error', { hasText: 'Entre de novo' }).waitFor();
    await page.locator('#email').fill(joana.email);
    await page.locator('#password').fill(password);
    await press(page, 'Entrar');
    await waitTitle(page, 'Como te chamamos?');
    await page.waitForTimeout(300);
    assert.deepEqual(joana.database.rows('tasks'), []);
  },
  async 'sessão trocada em outra aba não mistura as contas'(page, { supabase }) {
    await enter(page);
    const joana = supabase.addUser({ email: 'joana@exemplo.com', name: 'Joana' });
    await page.evaluate(
      (session) => {
        const key = Object.keys(localStorage).find((name) => name.endsWith('-auth-token'));
        localStorage.setItem(key, session);
      },
      JSON.stringify(supabase.sessionOf(joana)),
    );
    await page.locator('.path-now .btn-primary').click();
    await page.locator('#form-error', { hasText: 'Sua sessão acabou' }).waitFor();
    assert.deepEqual(joana.database.rows('tasks'), []);
    await page.locator('#email').fill(email);
    await page.locator('#password').fill(password);
    await press(page, 'Entrar');
    await waitTitle(page, 'Faltam 5 coisas');
  },
  async 'sair volta para a entrada e o endereço da conta pede senha de novo'(page, { base }) {
    await enter(page);
    await signOut(page);
    await waitTitle(page, 'Entre no seu dia.');
    await page.locator('#toast', { hasText: 'Você saiu da conta' }).waitFor();
    assert.equal(await page.evaluate(() => Object.keys({ ...localStorage, ...sessionStorage }).length), 0);
    await page.goto(`${base}/planejar?tela=listas`);
    await waitTitle(page, 'Entre no seu dia.');
    await enter(page, areaTitle(page, 'Planejar', 'Listas'));
    assert.equal(path(page), '/planejar?tela=listas');
  },
  async 'servidor fora do ar deixa tentar de novo e sair'(page, { supabase, base }) {
    await enter(page);
    const { handle } = supabase;
    supabase.handle = async () => ({ status: 503, body: {} });
    await page.goto(`${base}/inicio`);
    await waitTitle(page, 'Não deu para abrir');
    await press(page, 'Sair da conta');
    await page.locator('#toast', { hasText: 'Não deu para sair agora' }).waitFor();
    supabase.handle = handle;
    await press(page, 'Sair da conta');
    await waitTitle(page, 'Entre no seu dia.');
  },
  async 'abrir sem internet avisa e abre sozinho quando ela volta'(page, { supabase, base }) {
    await enter(page);
    supabase.down = true;
    await page.goto(`${base}/inicio`);
    await waitTitle(page, 'Sem internet');
    await press(page, 'Tentar de novo');
    await waitTitle(page, 'Sem internet');
    supabase.down = false;
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await waitTitle(page, 'Faltam 6 coisas');
  },
};

runCases({ url: '/entrar', ready: 'form', cases, prepare });
