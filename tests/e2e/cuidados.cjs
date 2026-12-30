// Cuidados com cliques de verdade: Hábitos, Diário e Ciclo, numa conta que grava.
const assert = require('node:assert/strict');
const {
  DATABASE_URL,
  DATABASE_KEY,
  prepare,
  enter,
  waitTitle,
  areaTitle,
  press,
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

process.env.VITE_SUPABASE_LOCAL_URL = DATABASE_URL;
process.env.VITE_SUPABASE_LOCAL_ANON_KEY = DATABASE_KEY;

/** O dia de hoje mais `offset`, no fuso de quem roda. */
const day = (offset = 0) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');
};
const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const weekday = (offset) => WEEKDAYS[new Date(`${day(offset)}T12:00:00`).getDay()];
const sheet = (page) => page.locator('.sheet.show:not(.hiding)');
const toast = (page, text) => page.locator('#toast.show', { hasText: text }).waitFor();
const undo = (page) => page.locator('#toast-button').click();
const close = async (page) => {
  await page.locator('.sheet [data-action=close-sheet]').click();
  await page.locator('.sheet').waitFor({ state: 'detached' });
};
const CARE = { '/habitos': 'Hábitos', '/ciclo?tela=diario': 'Diário', '/ciclo': 'Ciclo' };
const careTitle = (page, path) => areaTitle(page, 'Cuidados', CARE[path]);
const open = async (page, base, path) => {
  await page.goto(base + path);
  await enter(page, careTitle(page, path));
};
const again = async (page) => {
  const { pathname, search } = new URL(page.url());
  await page.reload();
  await waitTitle(page, careTitle(page, pathname + search));
};
const saved = async (user, check) => {
  for (let tries = 0; !check(user.database); tries++) {
    assert.ok(tries < 100, `esperei à toa: ${check}`);
    await new Promise((done) => setTimeout(done, 50));
  }
};
const habit = (page, name) => page.locator('.habit', { hasText: name });
const row = (page, name) => page.locator('.option-button', { hasText: name });
const pickDate = (page, name, value) => page.locator(`[name=${name}]`).fill(value);
const allowCycle = async (page) => {
  await press(page, 'Autorizar e abrir');
  await page.getByRole('heading', { name: 'O que você quer acompanhar?' }).waitFor();
};
const startCycle = async (page, day) => {
  await allowCycle(page);
  await page.locator('.list-row', { hasText: 'Meu ciclo' }).click();
  await pickDate(page, 'first-date', day);
  await page.locator('.cycle-arc b').waitFor();
};

const cases = {
  async 'marcar um dia esquecido grava, e desfazer volta'(page, { base }) {
    await open(page, base, '/habitos');
    const name = `Dormir antes das 23h, ${weekday(-2)}`;
    const mark = habit(page, 'Dormir').getByRole('checkbox', { name });
    const before = await mark.getAttribute('aria-checked');
    await mark.click();
    await toast(page, before === 'true' ? 'desmarcado' : 'marcado');
    const after = before === 'true' ? 'false' : 'true';
    assert.equal(await mark.getAttribute('aria-checked'), after);
    await undo(page);
    await page.waitForFunction(
      ([label, value]) => document.querySelector(`[aria-label="${label}"]`).ariaChecked === value,
      [name, before],
    );
    await mark.click();
    await page.waitForTimeout(400);
    await again(page);
    assert.equal(await mark.getAttribute('aria-checked'), after);
  },
  async 'criar pela barra, mudar a meta, pausar e voltar'(page, { base }) {
    await open(page, base, '/habitos');
    await openCapture(page);
    await page.locator('#capture-text').fill('caminhar de manhã');
    await page.keyboard.press('Enter');
    await habit(page, 'Caminhar').locator('.habit-head').click();
    await sheet(page).waitFor();
    assert.match(await row(page, 'Momento').innerText(), /Manhã/);
    await row(page, 'Meta').click();
    await sheet(page).getByRole('combobox', { name: 'Tipo de meta' }).selectOption({ label: 'Com número' });
    await sheet(page).getByRole('combobox', { name: 'Unidade' }).selectOption('km');
    await press(page, 'Diminuir a meta');
    await sheet(page).getByText('9 km').first().waitFor();
    await row(page, 'Dias').click();
    await sheet(page).getByRole('button', { name: 'dom', exact: true }).click();
    assert.match(await row(page, 'Dias').innerText(), /6 por semana/);
    await close(page);
    await habit(page, 'Caminhar').getByText('0 de 9 km').waitFor();
    await habit(page, 'Caminhar').getByRole('button', { name: 'Quanto foi hoje, Caminhar' }).click();
    await press(page, 'Mais um');
    await habit(page, 'Caminhar').getByText('1 de 9 km').waitFor();
    await habit(page, 'Caminhar').locator('.habit-head').click();
    await row(page, 'Pausar').click();
    await page.getByRole('heading', { name: 'Pausados' }).waitFor();
    await press(page, 'Voltar');
    await habit(page, 'Caminhar').waitFor();
  },
  async 'desafio e anotação ficam na conta'(page, { base, user }) {
    await open(page, base, '/habitos');
    await habit(page, 'Dormir').locator('.habit-head').click();
    await row(page, 'Desafio').click();
    await sheet(page).getByRole('combobox', { name: 'Desafio' }).selectOption({ label: '21 dias' });
    await sheet(page).getByText('Dia 1 de 21').waitFor();
    await row(page, 'Anotação de hoje').click();
    await sheet(page).locator('[name=habit-note]').fill('Desliguei a tela cedo');
    await close(page);
    await saved(user, ({ rows }) =>
      Object.values(rows('user_settings')[0].preferences.habitExtras || {}).some(
        ({ challenge, notes }) => challenge?.days === 21 && notes?.length === 1,
      ),
    );
    await again(page);
    await habit(page, 'Dormir').locator('.habit-head').click();
    await row(page, 'Desafio').getByText('Dia 1 de 21').waitFor();
  },
  // Na conta de exemplo, que não pede a permissão do aparelho.
  async 'o hábito avisa em mais de uma hora, e o toque desliga'(page, { base }) {
    await page.goto(`${base}/habitos?preview`);
    await habit(page, 'Dormir').locator('.habit-head').click();
    await row(page, 'Avisos').click();
    const chip = (time) => sheet(page).getByRole('button', { name: time, exact: true });
    await chip('8h').click();
    await row(page, 'Avisos').getByText('8h', { exact: true }).waitFor();
    await chip('20h').click();
    await row(page, 'Avisos').getByText('8h e 20h').waitFor();
    await chip('8h').click();
    await row(page, 'Avisos').getByText('20h', { exact: true }).waitFor();
  },
  async 'a água soma em ml, completa num toque, corrige e desfaz'(page, { base, user }) {
    await open(page, base, '/habitos');
    const water = habit(page, 'Beber água');
    const total = () =>
      user.database
        .rows('water_logs')
        .filter(({ deleted_at: gone }) => !gone)
        .reduce((sum, { amount_ml: ml }) => sum + ml, 0);
    const before = total();
    const openWater = () => water.getByRole('button', { name: 'Quanto foi hoje, Beber água' }).click();
    const tap = (name) => sheet(page).getByRole('button', { name, exact: true }).click();
    await water.getByText('1.250 de 2.000 ml').waitFor();
    await openWater();
    await tap('+ 300 ml');
    await toast(page, '1.550 de 2.000 ml');
    await openWater();
    await tap('Completar a meta');
    await water.getByText('2.000 de 2.000 ml').waitFor();
    await saved(user, () => total() === before + 750);
    await openWater();
    assert.equal(await sheet(page).getByRole('button', { name: 'Completar a meta' }).count(), 0);
    await sheet(page).getByLabel('Total de hoje, em ml').fill('600');
    await page.keyboard.press('Enter');
    await sheet(page).getByText('600 de 2.000 ml hoje').waitFor();
    await close(page);
    await water.getByText('600 de 2.000 ml').waitFor();
    await openWater();
    await tap('Completar a meta');
    await toast(page, '2.000 de 2.000 ml');
    await undo(page);
    await water.getByText('600 de 2.000 ml').waitFor();
    await saved(user, () => total() === before - 650);
    await again(page);
    await water.getByText('600 de 2.000 ml').waitFor();
  },
  async 'ideias acrescentam um hábito e saem da lista'(page, { base }) {
    await open(page, base, '/habitos');
    await press(page, 'Ver ideias');
    await sheet(page).getByRole('button', { name: 'Usar fio dental' }).click();
    await sheet(page).getByRole('button', { name: 'Usar fio dental' }).waitFor({ state: 'detached' });
    await close(page);
    await habit(page, 'Usar fio dental').waitFor();
  },
  async 'o Diário guarda o texto e o humor na conta'(page, { base, user }) {
    await open(page, base, '/ciclo?tela=diario');
    // O humor de hoje sai com um toque, sem abrir o campo.
    await page.getByRole('button', { name: 'Bom', exact: true }).click();
    await saved(user, ({ rows }) => rows('diary_entries').some(({ mood }) => mood));
    await press(page, 'Escrever sobre hoje');
    assert.equal(await page.getByRole('button', { name: 'Bom', exact: true }).getAttribute('aria-pressed'), 'true');
    await page.locator('.journal-field').fill('Dia comprido.\nMas bom.');
    await saved(user, ({ rows }) => rows('diary_entries').some(({ body }) => body?.includes('Mas bom.')));
    // Salvar troca o campo pelo cartão do dia, e ele continua assim na próxima visita.
    const kept = page.locator('.day-card');
    await press(page, 'Salvar no diário');
    await toast(page, 'Guardado no seu diário');
    assert.equal(await page.locator('.journal-field').count(), 0);
    assert.match(await kept.innerText(), /^Hoje · bom\s+Dia comprido\.\nMas bom\.\s+Abrir a página$/);
    await again(page);
    assert.match(await kept.innerText(), /Dia comprido\.\nMas bom\./);
    await press(page, 'Continuar escrevendo');
    await page.keyboard.type(' Fim.');
    assert.equal(await page.locator('.journal-field').inputValue(), 'Dia comprido.\nMas bom. Fim.');
    await press(page, 'Salvar no diário');
    assert.match(await kept.innerText(), /Mas bom\. Fim\./);
    await saved(user, ({ rows }) => rows('diary_entries').some(({ body }) => body?.endsWith('Fim.')));
    await press(page, 'Continuar escrevendo');
    assert.equal(await page.getByRole('button', { name: 'Bom', exact: true }).getAttribute('aria-pressed'), 'true');
    await pickDate(page, 'other-day', day(-12));
    await sheet(page).locator('.journal-field').click();
    await page.keyboard.type('Primeira linha');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Segunda linha');
    await close(page);
    // O mês do dia escrito fica à vista, com o dia marcado. Tocar mostra o dia, e o cartão abre a página.
    await page.locator(`.mood-month [data-day="${day(-12)}"][aria-label*="com página"]`).waitFor();
    const written = page.locator(`.mood-month [data-day="${day(-12)}"]`);
    if ((await written.getAttribute('aria-pressed')) !== 'true') await written.click();
    await kept.getByText('Segunda linha').waitFor();
    await press(page, 'Abrir a página');
    assert.equal(await sheet(page).locator('.journal-field').inputValue(), 'Primeira linha\nSegunda linha');
    await row(page, 'Apagar a página').click();
    await page.locator('.option-confirm .btn-danger').click();
    await toast(page, 'Página apagada');
    assert.equal(await page.locator('.day-card', { hasText: 'Primeira linha' }).count(), 0);
    // A semana volta com sete dias, e o mês abre com um toque.
    await page.locator('.diary [data-action="span"]').click();
    assert.equal(await page.locator('.mood-month [data-day]').count(), 7);
    await press(page, 'Ver o mês');
    assert.equal(await page.locator('.mood-month.is-week').count(), 0);
  },
  async 'o Ciclo só abre depois da autorização, e guarda o que foi anotado'(page, { base, user }) {
    await open(page, base, '/ciclo');
    await page.getByRole('heading', { name: 'O Ciclo guarda dados de saúde' }).waitFor();
    await startCycle(page, day(-10));
    assert.equal(await page.locator('.cycle-arc b').innerText(), 'em 18 dias');
    await row(page, 'Dor e corpo').click();
    await press(page, 'Cólica');
    await row(page, 'Tudo do dia').click();
    await sheet(page).locator('[name=search]').fill('insonia');
    await sheet(page).getByRole('button', { name: 'Insônia', exact: true }).click();
    await sheet(page).locator('[name=search]').fill('');
    await sheet(page).locator('[name=note]').fill('Dormi mal');
    await sheet(page).getByRole('button', { name: 'Anterior' }).click();
    await sheet(page).getByRole('heading', { name: 'Ontem' }).waitFor();
    assert.equal(await sheet(page).locator('[name=note]').inputValue(), '');
    await close(page);
    await saved(user, ({ rows }) => rows('cycle_days').some(({ note }) => note === 'Dormi mal'));
    await again(page);
    assert.match(await row(page, 'Dor e corpo').innerText(), /Cólica/);
    assert.match(await row(page, 'Sono').innerText(), /Insônia/);
    assert.match(await row(page, 'Tudo do dia').innerText(), /3 registros/);
  },
  async 'pelo “+”, o Ciclo pede a autorização antes de anotar'(page, { base, user }) {
    await open(page, base, '/habitos');
    const add = async () => {
      await page.locator('.app .tab-add').click();
      await sheet(page).getByRole('button', { name: 'Ciclo' }).click();
    };
    await add();
    await page.getByRole('heading', { name: 'O Ciclo guarda dados de saúde' }).waitFor();
    assert.equal(await sheet(page).count(), 0);
    await allowCycle(page);
    await add();
    await sheet(page).locator('[name=note]').fill('Dormi mal');
    await close(page);
    await saved(user, ({ rows }) => rows('cycle_days').some(({ note }) => note === 'Dormi mal'));
  },
  async 'o Histórico usa as cores do Ciclo, e o voltar fica na linha do título'(page, { base }) {
    await open(page, base, '/ciclo');
    await startCycle(page, day(-10));
    await page.locator('.list-row', { hasText: 'Histórico e previsões' }).click();
    await page.locator('.bar-row.is-cycle i').first().waitFor();
    const look = await page.evaluate(() => {
      const probe = document.body.appendChild(document.createElement('i'));
      probe.style.color = 'var(--c-red)';
      const red = getComputedStyle(probe).color;
      probe.remove();
      const left = (query) => document.querySelector(query).getBoundingClientRect().left;
      return {
        red,
        bar: getComputedStyle(document.querySelector('.bar-row.is-cycle i')).backgroundImage,
        gap: Math.abs(left('.back-link .icon') - left('#page h1')),
      };
    });
    assert.ok(look.bar.includes(look.red), 'o período na barra é vermelho');
    assert.ok(look.gap < 4, `voltar longe do título: ${look.gap}`);
  },
  async 'começar, terminar e apagar um período'(page, { base }) {
    await open(page, base, '/ciclo');
    await allowCycle(page);
    await page.locator('.list-row', { hasText: 'Meu ciclo' }).click();
    await press(page, 'Não lembro');
    await press(page, 'Começou hoje');
    await page.locator('.cycle-arc b', { hasText: 'dia 1' }).waitFor();
    await press(page, 'O período terminou');
    await press(page, 'Começou hoje');
    await toast(page, 'Já existe um período perto dessa data');
    await page.locator('.list-row', { hasText: 'Histórico e previsões' }).click();
    await page.locator('.bar-row').click();
    await press(page, 'Apagar este período');
    await page.locator('.option-confirm .btn-danger').click();
    await page.locator('.bar-row').waitFor({ state: 'detached' });
    await undo(page);
    await page.locator('.bar-row').waitFor();
  },
  async 'pílula e consulta aparecem em Hoje, e somem com o Ciclo retirado'(page, { base, user }) {
    await open(page, base, '/ciclo');
    await startCycle(page, day(-10));
    await page.locator('.list-row', { hasText: 'Usar cartela da pílula' }).click();
    await press(page, 'Salvar');
    await page.getByText('Comprimido 1 de 21').waitFor();
    await page.locator('.list-row', { hasText: 'Nova consulta' }).click();
    await sheet(page).locator('[name=title]').fill('Ginecologista');
    await sheet(page).locator('[name=date]').fill(day());
    await sheet(page).locator('[name=time]').fill('16:00');
    await press(page, 'Marcar');
    await page.locator('.list-row', { hasText: 'Ginecologista' }).waitFor();
    await saved(user, ({ rows }) => rows('user_settings')[0].preferences.cycleGoal?.appointments?.length === 1);
    await page.goto(`${base}/inicio`);
    await page.locator('.path-item', { hasText: 'Tomar a pílula' }).waitFor();
    await page.locator('.path-item', { hasText: 'Ginecologista' }).waitFor();
    await page.goto(`${base}/ciclo`);
    await page.locator('.list-row', { hasText: 'Retirar a autorização' }).click();
    await press(page, 'Apagar tudo e fechar');
    await page.getByRole('heading', { name: 'O Ciclo guarda dados de saúde' }).waitFor();
    assert.equal(user.database.rows('user_settings')[0].preferences.cycleGoal, undefined);
    assert.equal(user.database.rows('cycle_periods').filter((period) => !period.deleted_at).length, 0);
    await page.goto(`${base}/inicio`);
    await page.locator('.path').first().waitFor();
    assert.equal(await page.locator('.path-item', { hasText: 'pílula' }).count(), 0);
  },
  async 'gravidez conta as semanas, e a menopausa conta as ondas de calor'(page, { base }) {
    await open(page, base, '/ciclo');
    await allowCycle(page);
    await page.locator('.list-row', { hasText: 'Gravidez' }).click();
    await pickDate(page, 'first-date', day(140));
    await page.locator('.cycle-figure', { hasText: '20 semanas' }).waitFor();
    await page.locator('[data-action=goal]').click();
    await sheet(page).getByText('Transição para a menopausa').click();
    await press(page, 'Tive uma agora');
    await page.locator('.cycle-figure', { hasText: '1' }).waitFor();
    assert.match(await row(page, 'Dor e corpo').innerText(), /Ondas de calor/);
  },
  async 'esconder tira o conteúdo da tela, e nada passa da largura'(page, { base, width }) {
    await open(page, base, '/ciclo');
    await startCycle(page, day(-10));
    const over = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok((await over()) <= 0, `Ciclo passa da largura em ${width}`);
    await page.locator('.list-row', { hasText: 'Histórico e previsões' }).click();
    await page.locator('.bar-row').waitFor();
    assert.ok((await over()) <= 0, `o histórico do Ciclo passa da largura em ${width}`);
    await page.goBack();
    await press(page, 'Esconder o Ciclo');
    await page.getByRole('heading', { name: 'Ciclo escondido' }).waitFor();
    assert.equal(await page.locator('.cycle-arc').count(), 0);
    await press(page, 'Mostrar o Ciclo');
    await page.locator('.cycle-arc').waitFor();
    await page.locator('.page-titles a:visible, #tabs a:visible', { hasText: 'Hábitos' }).first().click();
    assert.ok((await over()) <= 0, `Hábitos passa da largura em ${width}`);
  },
};

runCases({ url: '/entrar', ready: '#email', cases, prepare });
