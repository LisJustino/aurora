// Planejar com a conta de verdade: o que a folha muda fica gravado, e listas são divididas entre duas pessoas.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const account = require('../support/fake-account.cjs');

const { DATABASE_URL, DATABASE_KEY, password, press, enter, areaTitle, path, setOnline } = account;
process.env.VITE_SUPABASE_LOCAL_URL = DATABASE_URL;
process.env.VITE_SUPABASE_LOCAL_ANON_KEY = DATABASE_KEY;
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

/** Joana tem a lista Festa. Marina, que usa o navegador, tem a conta de exemplo. */
async function prepare(page, base) {
  const scene = await account.prepare(page, base);
  const metadata = { ...scene.user.metadata, name: 'Joana', preferred_name: 'Joana' };
  const joana = scene.supabase.addUser({ email: 'joana@exemplo.com', password, name: 'Joana', metadata });
  const party = randomUUID();
  joana.database.write('task_lists', { id: party, name: 'Festa' });
  joana.database.write('tasks', { id: randomUUID(), title: 'Bolo', list_id: party });
  const invite = () => scene.supabase.as(joana, 'create_list_invite', { p_list_id: party, p_role: 'edit' });
  const market = () => scene.user.database.rows('task_lists').find(({ name }) => name === 'Mercado');
  /** Joana entra no Mercado de Marina. */
  const joinMarket = () => {
    const code = scene.supabase.as(scene.user, 'create_list_invite', { p_list_id: market().id, p_role: 'edit' });
    scene.supabase.as(joana, 'accept_list_invite', { p_code: code });
  };
  return { ...scene, joana, party, invite, market, joinMarket };
}

const sheet = (page) => page.locator('.sheet.show:not(.hiding)');
const option = (page, name) => sheet(page).locator('.option-button', { hasText: name });
const close = async (page) => {
  await page.locator('.sheet [data-action=close-sheet]').click();
  await page.locator('.sheet').waitFor({ state: 'detached' });
};
const toast = (page, text) => page.locator('#toast.show', { hasText: text }).waitFor();
const saved = (page) =>
  page.waitForFunction(() => window.dispatchEvent(new Event('beforeunload', { cancelable: true })), null, {
    timeout: 8000,
  });
const opened = (page, name) => page.locator('.open-list-title', { hasText: name }).waitFor();
const listLink = (page, name) =>
  page.locator('[aria-label="Suas listas"] .list-row, .list-card > .list-row', { hasText: name });
const openList = async (page, name) => {
  await listLink(page, name).click();
  await opened(page, name);
};
async function openLists(page, base) {
  await page.goto(`${base}/planejar?tela=listas`);
  await page.locator('[data-action=new-list]').waitFor();
}

const cases = {
  async 'o que a folha muda fica gravado'(page, { user }) {
    await enter(page);
    await page.locator('.path-text', { hasText: 'Arrumar a casa' }).click();
    const name = sheet(page).locator('[name=title]');
    await name.fill('Arrumar a sala');
    await name.press('Enter');
    await option(page, 'Hora').click();
    await sheet(page).getByRole('combobox', { name: 'Hora' }).selectOption({ label: 'Noite' });
    await option(page, 'Passos').click();
    await sheet(page).locator('[name=step]').fill('Regar as plantas');
    await sheet(page).locator('[name=step]').press('Enter');
    await close(page);
    await saved(page);
    await page.reload();
    const row = page.locator('.path-item', { hasText: 'Arrumar a sala' });
    assert.match(await row.innerText(), /Noite, 1 de 4 passos/);
    const { id, planned_time: time } = user.database.rows('tasks').find(({ title }) => title === 'Arrumar a sala');
    assert.equal(time, null);
    assert.deepEqual(Object.values(user.database.rows('user_settings')[0].preferences.taskPlan), [{ moment: 'noite' }]);
    assert.equal(user.database.rows('subtasks').filter((step) => step.task_id === id).length, 4);
  },
  async 'mudar o nome da lista não tira quem foi convidado'(page, { base, supabase, user, joana, market, joinMarket }) {
    joinMarket();
    const { id } = market();
    await enter(page);
    await openLists(page, base);
    await page.getByRole('img', { name: 'Com Joana' }).first().waitFor();
    await openList(page, 'Mercado');
    await page.locator('[data-action=edit-list]').click();
    const name = sheet(page).locator('[name=title]');
    await name.fill('Feira do mês');
    await name.press('Enter');
    await close(page);
    await saved(page);
    assert.equal(user.database.rows('task_lists').find((list) => list.id === id).name, 'Feira do mês');
    const [shared] = supabase.as(joana, 'load_shared_lists').member_of;
    assert.deepEqual([shared.name, shared.items.length], ['Feira do mês', 5]);
    await page.reload();
    await page.getByRole('img', { name: 'Com Joana' }).first().waitFor();
  },
  async 'o que a outra pessoa marcou e escreveu aparece ao abrir as listas'(page, scene) {
    const { supabase, user, joana, market, joinMarket } = scene;
    joinMarket();
    await enter(page);
    await page.waitForTimeout(200);
    const rice = user.database.rows('tasks').find(({ title }) => title === 'Arroz');
    supabase.as(joana, 'shared_list_set_item', { p_task_id: rice.id, p_done: true });
    supabase.as(joana, 'shared_list_add_item', { p_list_id: market().id, p_title: 'Sal' });
    await page.locator('#tabs a', { hasText: 'Planejar' }).click();
    await page.locator('.page-titles a:visible, .tab-pages a:visible', { hasText: 'Listas' }).click();
    // Quem divide é lido junto. Com alguém na lista, a conta é lida de novo.
    await listLink(page, '3 de 6').waitFor();
    await openList(page, 'Mercado');
    // Marcar o mesmo item logo depois não briga com o que ela gravou.
    await page.getByRole('checkbox', { name: 'Arroz' }).click();
    await saved(page);
    assert.equal(user.database.rows('tasks').find(({ id }) => id === rice.id).is_completed, false);
  },
  async 'convite: entra na conta, responde e cai na lista certa'(page, { base, joana, party, invite }) {
    await page.goto(`${base}/planejar?convite=${invite()}`);
    await enter(page, areaTitle(page, 'Planejar', 'Listas'));
    assert.equal(path(page), '/planejar?tela=listas', 'o código sai do endereço');
    await sheet(page).getByText('Entrar na lista?').waitFor();
    await press(page, 'Entrar na lista');
    await opened(page, 'Festa');
    await page.getByRole('img', { name: 'De Joana' }).first().waitFor();
    await openCapture(page);
    await page.locator('#capture-text').fill('velas');
    await page.keyboard.press('Enter');
    await page.getByRole('checkbox', { name: 'Velas' }).click();
    await page.waitForTimeout(150);
    const items = joana.database.rows('tasks').filter((task) => task.list_id === party);
    assert.deepEqual(
      items.map(({ title, is_completed: done, user_id: owner }) => [title, Boolean(done), owner === joana.id]),
      [
        ['Bolo', false, true],
        ['Velas', true, true],
      ],
    );
    await page.reload();
    await opened(page, 'Festa');
    assert.equal(await page.locator('.sheet').count(), 0, 'não pergunta de novo');
    await page.locator('[data-action=leave-list]').click();
    await toast(page, 'Você saiu de Festa');
  },
  async 'convite usado diz o motivo, e agora não é não'(page, { base, supabase, invite }) {
    await enter(page);
    const used = invite();
    const other = supabase.addUser({ email: 'ana@exemplo.com', name: 'Ana' });
    supabase.as(other, 'accept_list_invite', { p_code: used });
    await page.goto(`${base}/planejar?convite=${used}`);
    await press(page, 'Entrar na lista');
    await toast(page, 'Este convite já foi usado ou expirou');
    await page.goto(`${base}/planejar?convite=${invite()}`);
    await press(page, 'Agora não');
    await page.locator('.sheet').waitFor({ state: 'detached' });
    await page.reload();
    await page.locator('[data-action=new-list]').waitFor();
    await page.waitForTimeout(300);
    assert.equal(await page.locator('.sheet').count(), 0);
  },
  async 'lista nova é dividida na hora, e o link serve para uma pessoa'(page, { base, supabase, joana }) {
    await enter(page);
    await openLists(page, base);
    await page.evaluate(() => {
      navigator.share = async (data) => {
        window.shared = data;
      };
    });
    await page.locator('[data-action=new-list]').click();
    await sheet(page).locator('[name=name]').fill('Presentes');
    await press(page, 'Criar lista');
    // Na tela larga, a nova aparece com as outras.
    if (page.viewportSize().width >= 1100) await listLink(page, 'Presentes').click();
    await opened(page, 'Presentes');
    await page.locator('[data-action=share-list]').click();
    await press(page, 'Enviar convite');
    await page.waitForFunction(() => window.shared);
    const { url } = await page.evaluate(() => window.shared);
    const code = new URL(url).searchParams.get('convite');
    assert.match(url, /\/planejar\?convite=[0-9a-f]{64}$/);
    assert.equal(supabase.as(joana, 'accept_list_invite', { p_code: code }).name, 'Presentes');
    assert.throws(() => supabase.as(joana, 'accept_list_invite', { p_code: code }));
    await close(page);
    await openLists(page, base);
    await page.getByRole('img', { name: 'Com Joana' }).first().waitFor();
  },
  async 'sem as opções do aparelho, o link é copiado'(page, { base }) {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await enter(page);
    await openLists(page, base);
    await page.evaluate(() => {
      navigator.share = undefined;
    });
    await openList(page, 'Mercado');
    await page.locator('[data-action=share-list]').click();
    await press(page, 'Enviar convite');
    await toast(page, 'Link copiado');
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    assert.equal(copied, await page.locator('#invite-link').inputValue());
  },
  async 'sem internet, a lista de outra pessoa volta ao que era e avisa'(page, { base, supabase, user, invite }) {
    supabase.as(user, 'accept_list_invite', { p_code: invite() });
    await enter(page);
    await openLists(page, base);
    await openList(page, 'Festa');
    await setOnline(page, supabase, false);
    const cake = page.getByRole('checkbox', { name: 'Bolo' });
    await cake.click();
    await toast(page, 'Listas divididas precisam dela');
    assert.equal(await cake.getAttribute('aria-checked'), 'false');
  },
};

runCases({ url: '/entrar', ready: '#email', prepare, cases });
