// Ajustes com cliques de verdade: o que aparece, aparência, dados, perfil e apagar a conta.
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const {
  DATABASE_URL,
  DATABASE_KEY,
  prepare,
  enter,
  waitTitle,
  areaTitle,
  press,
  addNames,
  path,
  comeBack,
  waitUntil,
} = require('../support/fake-account.cjs');
const runCases = require('./run-cases.cjs');

process.env.VITE_SUPABASE_LOCAL_URL = DATABASE_URL;
process.env.VITE_SUPABASE_LOCAL_ANON_KEY = DATABASE_KEY;

const sheet = (page) => page.locator('.sheet.show:not(.hiding)');
const toast = (page, text) => page.locator('#toast.show', { hasText: text }).waitFor();
const undo = (page) => page.locator('#toast-button').click();
const open = async (page, base, address, title) => {
  await page.goto(base + address);
  await enter(page, title);
};
const toggle = (page, name) => page.locator('.switch-row', { hasText: name }).click();
const row = (page, name) => page.locator('.list-row', { hasText: name });
const root = (page, name) => page.evaluate((key) => document.documentElement.dataset[key] || '', name);
const settingsOf = (user) => user.database.rows('user_settings')[0];
const profileOf = (user) => user.database.rows('profiles')[0];
const isInTrash = (user, name) =>
  user.database.rows('tasks').every(({ title, deleted_at: deletedAt }) => title !== name || deletedAt);
const isBack = (user, name) => !isInTrash(user, name);
const MONEY = ['Gasto', 'Entrada', 'Transferência', 'Objetivo'];
const download = async (page, click) => {
  const [file] = await Promise.all([page.waitForEvent('download'), click()]);
  return { name: file.suggestedFilename(), content: await readFile(await file.path()) };
};
const menuNames = (page) => page.locator('#tabs a').allInnerTexts();

/** Um aparelho com Face ID que sempre reconhece, ou não, conforme `setUserVerified`. */
async function addFaceId(page) {
  const session = await page.context().newCDPSession(page);
  await session.send('WebAuthn.enable');
  const { authenticatorId } = await session.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', transport: 'internal', hasUserVerification: true, isUserVerified: true },
  });
  return (isUserVerified) => session.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified });
}

const cases = {
  async 'o bloqueio cobre o app ao abrir e só sai quando o aparelho reconhece'(page, { base }) {
    const setRecognized = await addFaceId(page);
    const local = base.replace('127.0.0.1', 'localhost');
    await open(page, local, '/ajustes/dados', 'Dados e segurança');
    await toggle(page, 'Bloquear o app');
    await toast(page, 'O app vai pedir para desbloquear');
    await page.reload();
    const locked = page.locator('dialog.lock[open]');
    await locked.waitFor();
    await setRecognized(false);
    await press(page, 'Desbloquear');
    await locked.getByText('Não deu para confirmar').waitFor();
    await setRecognized(true);
    await press(page, 'Desbloquear');
    await locked.waitFor({ state: 'detached' });
    await comeBack(page, 2);
    await locked.waitFor();
  },
  async 'desligar uma parte tira do menu, e o que foi registrado continua'(page, { base, user }) {
    await open(page, base, '/ajustes', 'Ajustes');
    await row(page, 'Áreas e menu').click();
    await waitTitle(page, 'Áreas e menu');
    assert.deepEqual(await menuNames(page), ['Hoje', 'Planejar', 'Finanças', 'Cuidados']);
    assert.deepEqual((await addNames(page)).slice(3), [...MONEY, 'Hábito', 'Diário', 'Ciclo']);
    await toggle(page, 'Finanças');
    await waitUntil(() => settingsOf(user).enabled_areas.finances === false);
    assert.ok(await page.locator('#tabs').isVisible(), 'o menu não some depois de tocar no interruptor');
    assert.deepEqual(await menuNames(page), ['Hoje', 'Planejar', 'Cuidados']);
    assert.ok(user.database.rows('finance_transactions').length > 0);
    await toggle(page, 'Diário');
    await waitUntil(() => settingsOf(user).enabled_areas.diary === false);
    await page.reload();
    await waitTitle(page, 'Áreas e menu');
    assert.deepEqual((await addNames(page)).slice(3), ['Hábito', 'Ciclo']);
  },
  async 'tema, letra e contraste valem na hora e ao abrir de novo'(page, { base, user }) {
    await open(page, base, '/ajustes', 'Ajustes');
    await row(page, 'Aparência').click();
    await waitTitle(page, 'Aparência');
    await press(page, 'Escuro');
    assert.equal(await root(page, 'bsTheme'), 'dark');
    await press(page, 'Máximo');
    for (const name of [
      'Letra mais legível',
      'Mais espaço no texto',
      'Mais contraste',
      'Sublinhar links',
      'Menos movimento',
    ])
      await toggle(page, name);
    const all = async () =>
      Promise.all(['font', 'spacing', 'contrast', 'links', 'motion', 'text'].map((name) => root(page, name)));
    const expected = ['legible', 'wide', 'high', 'underline', 'reduce', 'large'];
    assert.deepEqual(await all(), expected);
    const over = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok((await over()) <= 0, 'a letra máxima passa da largura');
    await waitUntil(() => profileOf(user).appearance?.reduceMotion === true);
    await page.reload();
    await waitTitle(page, 'Aparência');
    assert.deepEqual(await all(), expected);
  },
  async 'uma coisa de cada vez mostra só o próximo passo, e o aviso espera'(page, { base, user }) {
    await open(page, base, '/ajustes/aparencia', 'Aparência');
    await toggle(page, 'Uma coisa de cada vez');
    await toggle(page, 'Avisos sem pressa');
    await waitUntil(() => settingsOf(user).preferences.slowNotices === true);
    await page.goto(`${base}/inicio`);
    await waitTitle(page, 'Faltam 6 coisas');
    assert.equal(await page.locator('.path-now').count(), 1);
    assert.equal(await page.locator('.path-item').count(), 0);
    await page.locator('.path-now .btn-primary').click();
    await waitTitle(page, 'Faltam 5 coisas');
    await page.waitForTimeout(5600);
    await page.locator('#toast.show').waitFor();
    await page.getByRole('button', { name: 'Fechar o aviso' }).click();
    await page.locator('#toast.show').waitFor({ state: 'detached' });
    await press(page, 'Ver o dia todo');
    assert.ok((await page.locator('.path-item').count()) > 3);
  },
  async 'esconder valores e a semana no domingo'(page, { base, user }) {
    await open(page, base, '/ajustes/rotina', 'Aparência');
    await press(page, 'Domingo');
    await page.goto(`${base}/ajustes/dados`);
    await waitTitle(page, 'Dados e segurança');
    await toggle(page, 'Esconder valores');
    await waitUntil(() => settingsOf(user).preferences.financeValuesHidden === true);
    assert.ok(await page.evaluate(() => document.documentElement.hasAttribute('data-hide-money')));
    await page.goto(`${base}/planejar`);
    await waitTitle(page, areaTitle(page, 'Planejar', 'Calendário'));
    assert.match(await page.locator('.calendar').innerText(), /^D/);
  },
  async 'baixar tudo, uma planilha e o backup com senha que volta'(page, { base, user }) {
    await open(page, base, '/ajustes/dados', 'Dados e segurança');
    const zip = await download(page, () => row(page, 'Tudo em um arquivo').getByRole('button').click());
    assert.match(zip.name, /^aurora-meus-dados-.*\.zip$/);
    assert.equal(zip.content.subarray(0, 2).toString(), 'PK');
    await row(page, 'Uma planilha').getByRole('button').click();
    const csv = await download(page, () => sheet(page).locator('.list-row').first().click());
    assert.match(csv.name, /\.csv$/);
    await page.locator('.sheet [data-action=close-sheet]').click();
    await page.locator('.sheet').waitFor({ state: 'detached' });
    await row(page, 'Backup com senha').getByRole('button').click();
    await page.locator('#sheet-password').fill('curta');
    await press(page, 'Baixar o backup');
    await sheet(page).getByText('Use 8 caracteres ou mais.').waitFor();
    await page.locator('#sheet-password').fill('uma senha boa');
    const locked = await download(page, () => press(page, 'Baixar o backup'));
    await toast(page, 'Backup criado');

    await page.goto(`${base}/inicio`);
    await waitTitle(page, 'Faltam 6 coisas');
    await page.locator('.path-item', { hasText: 'Arrumar a casa' }).locator('[data-action=open]').first().click();
    await sheet(page).locator('[data-action=delete], .is-danger').first().click();
    await page.locator('.option-confirm .btn-danger').click();
    await waitTitle(page, 'Faltam 5 coisas');
    await waitUntil(() => isInTrash(user, 'Arrumar a casa'));
    await page.goto(`${base}/ajustes/dados`);
    await waitTitle(page, 'Dados e segurança');
    const file = { name: locked.name, mimeType: 'application/json', buffer: locked.content };
    await page.locator('[name=backup]').setInputFiles(file);
    await page.locator('#sheet-password').fill('errada demais');
    await sheet(page).getByRole('button', { name: 'Abrir' }).click();
    await sheet(page).getByText('A senha não confere.').waitFor();
    await page.locator('#sheet-password').fill('uma senha boa');
    await sheet(page).getByRole('button', { name: 'Abrir' }).click();
    await sheet(page).getByText('O que trazer?').waitFor();
    await press(page, 'Trocar');
    await sheet(page).getByRole('button', { name: 'Trocar pelo backup' }).waitFor();
    await press(page, 'Juntar');
    await press(page, 'Restaurar');
    await toast(page, 'Backup restaurado');
    await waitUntil(() => isBack(user, 'Arrumar a casa'));
    await page.goto(`${base}/ajustes/dados?tela=lixeira`);
    await page.getByText('Nada apagado nos últimos 30 dias.').waitFor();
  },
  async 'arquivo estranho não muda nada'(page, { base }) {
    await open(page, base, '/ajustes/dados', 'Dados e segurança');
    await page
      .locator('[name=backup]')
      .setInputFiles({ name: 'foto.json', mimeType: 'application/json', buffer: Buffer.from('oi') });
    await sheet(page).getByText('Esse arquivo não é um backup do aurora.').waitFor();
    await press(page, 'Entendi');
    await sheet(page).waitFor({ state: 'detached' });
  },
  async 'a lixeira devolve o que foi apagado'(page, { base, user }) {
    await open(page, base, '/inicio');
    await page.locator('.path-item', { hasText: 'Arrumar a casa' }).locator('[data-action=open]').first().click();
    await sheet(page).locator('.is-danger').first().click();
    await page.locator('.option-confirm .btn-danger').click();
    await waitTitle(page, 'Faltam 5 coisas');
    await waitUntil(() => isInTrash(user, 'Arrumar a casa'));
    await page.goto(`${base}/ajustes/dados?tela=lixeira`);
    await waitTitle(page, 'Lixeira');
    await row(page, 'Arrumar a casa').getByRole('button', { name: 'Restaurar' }).click();
    await toast(page, 'De volta no lugar');
    await waitUntil(() => isBack(user, 'Arrumar a casa'));
  },
  async 'categoria nova, com limite e com outro nome'(page, { base }) {
    await open(page, base, '/ajustes?tela=categorias', 'Categorias');
    await row(page, 'Nova categoria').click();
    await sheet(page).locator('[name=label]').fill('Pets');
    await press(page, 'Criar categoria');
    await row(page, 'Pets').click();
    await page.locator('[name=limit]').fill('15000');
    await page.keyboard.press('Enter');
    await page.locator('.sheet [name=name]').fill('Bichos');
    await page.keyboard.press('Enter');
    await row(page, 'Bichos').getByText('Limite de').waitFor();
    assert.equal(await row(page, 'Pets').count(), 0);
  },
  async 'perfil grava nome, peso e foto'(page, { base, user }) {
    await open(page, base, '/ajustes/perfil', 'Perfil');
    await page.locator('#profile-name').fill('Mari');
    await page.keyboard.press('Tab');
    await waitUntil(() => profileOf(user).preferred_name === 'Mari');
    await page.locator('.option-button', { hasText: 'Peso' }).click();
    await page.locator('[name=weight]').fill('9');
    await page.keyboard.press('Tab');
    await page.getByText('Confira o peso').waitFor();
    await page.locator('[name=weight]').fill('62,5');
    await page.keyboard.press('Tab');
    await waitUntil(() => Number(profileOf(user).weight_kg) === 62.5);
    const photo = await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: 200, height: 120 } });
    await page.locator('[name=photo]').setInputFiles({ name: 'eu.png', mimeType: 'image/png', buffer: photo });
    await toast(page, 'Foto trocada');
    await page.locator('.profile-photo img').waitFor();
    await waitUntil(() => settingsOf(user).preferences.profileAppearance?.avatarImage?.startsWith('data:image/jpeg'));
    await undo(page);
    await page.locator('.profile-photo img').waitFor({ state: 'detached' });
  },
  async 'trocar o e-mail pede o toque no link'(page, { base, user }) {
    await open(page, base, '/ajustes/perfil', 'Perfil');
    await row(page, 'marina@exemplo.com').click();
    await page.locator('#sheet-email').fill('marina@exemplo.com');
    await press(page, 'Mandar o link');
    await sheet(page).getByText('Esse já é o seu e-mail.').waitFor();
    await page.locator('#sheet-email').fill('nova@exemplo.com');
    await press(page, 'Mandar o link');
    await sheet(page).getByText('Olhe o seu e-mail').waitFor();
    assert.equal(user.newEmail, 'nova@exemplo.com');
  },
  async 'sugestão chega, e novidades apagam o ponto'(page, { base, supabase }) {
    await open(page, base, '/ajustes/ajuda', 'Ajuda');
    assert.equal(await page.locator('.pix-code').count(), 0);
    if (await row(page, 'Apoiar com Pix').count()) {
      await row(page, 'Apoiar com Pix').click();
      await sheet(page).locator('.pix-code svg').waitFor();
      await page.keyboard.press('Escape');
      await sheet(page).waitFor({ state: 'detached' });
    }
    await row(page, 'Enviar sugestão').click();
    await page.locator('[name=message]').fill('Quero uma tela de receitas');
    await press(page, 'Enviar');
    await toast(page, 'Sugestão enviada');
    assert.deepEqual(supabase.suggestions, ['Quero uma tela de receitas']);
    await page.locator('.new-dot').first().waitFor({ state: 'attached' });
    await page.goto(`${base}/ajustes?tela=novidades`);
    await page.locator('.news-latest').waitFor();
    await page.waitForFunction(() => [...document.querySelectorAll('.new-dot')].every((dot) => dot.hidden));
  },
  async 'sair de todos os aparelhos'(page, { base, user }) {
    await open(page, base, '/ajustes/perfil', 'Perfil');
    await row(page, 'Sair de todos os aparelhos').click();
    await press(page, 'Sair de todos');
    await waitTitle(page, 'Entre no seu dia.');
    assert.equal(user.leftFrom, 'global');
  },
  async 'apagar os registros recomeça pelo primeiro passo, com a mesma conta'(page, { base, user }) {
    await open(page, base, '/ajustes/dados', 'Dados e segurança');
    await row(page, 'Apagar os registros').click();
    await press(page, 'Apagar tudo');
    await waitTitle(page, 'Como te chamamos?');
    assert.equal(user.database.rows('tasks').length, 0);
  },
  async 'apagar a conta em três passos'(page, { base, user, supabase }) {
    await open(page, base, '/ajustes/perfil', 'Perfil');
    await row(page, 'Apagar conta').click();
    await waitTitle(page, 'Por que você quer sair?');
    await page.locator('.choice', { hasText: 'Vou usar outro app' }).click();
    await press(page, 'Continuar');
    await waitTitle(page, 'Quer levar uma cópia?');
    await press(page, 'Continuar sem baixar');
    await waitTitle(page, 'Apagar tudo?');
    await page.locator('#leave-word').fill('sim');
    await press(page, 'Apagar conta e dados');
    await page.getByText('A palavra é APAGAR.').waitFor();
    assert.equal(user.leftWith, undefined);
    await page.locator('#leave-word').fill('apagar');
    await press(page, 'Apagar conta e dados');
    await waitTitle(page, 'Conta apagada');
    assert.equal(user.leftWith, 'other-app');
    await page.goto(`${base}/inicio`);
    await waitTitle(page, 'Entre no seu dia.');
    assert.ok(supabase.requests.includes('POST functions/v1/delete-account'));
  },
  async 'Ajustes é uma linha por assunto, com o que está valendo, e cabe sem rolar'(page, { base }) {
    await open(page, base, '/ajustes', 'Ajustes');
    assert.deepEqual(await page.locator('.settings-home .list-row b').allInnerTexts(), [
      'Marina',
      'Aparência',
      'Áreas e menu',
      'Categorias',
      'Avisos e agenda',
      'Dados e segurança',
      'Ajuda',
    ]);
    assert.equal(await row(page, 'Aparência').locator('.row-value').innerText(), 'Claro');
    assert.equal(await page.locator('.settings-home h2').count(), 0);
    await page.goto(`${base}/ajustes/agendas`);
    await waitTitle(page, 'Avisos e agenda');
    await page.getByRole('heading', { name: 'Agenda Google' }).waitFor();
  },
  async 'todas as telas de Ajustes cabem na largura'(page, { base }) {
    await open(page, base, '/ajustes', 'Ajustes');
    for (const address of [
      '/ajustes/perfil',
      '/ajustes/aparencia',
      '/ajustes/rotina',
      '/ajustes/agendas',
      '/ajustes/dados',
      '/ajustes/ajuda',
      '/ajustes/areas',
      '/ajustes?tela=lembretes',
      '/ajustes?tela=novidades',
    ]) {
      await page.goto(base + address);
      await page.locator('main h1').first().waitFor();
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(over <= 0, `${address} passa ${over}px`);
    }
  },
};

runCases({ url: '/entrar', ready: '#email', cases, prepare });
