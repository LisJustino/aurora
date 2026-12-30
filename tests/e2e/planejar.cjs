// Editar e planejar: a folha do item, Calendário, Listas, Ano, Buscar e os passos de fechar a semana e o ano.
// Terça, 22 de dezembro de 2026, com a conta de exemplo.
const assert = require('node:assert/strict');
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

const NOW = '2026-12-22T09:41:00';
const open = async (page, path) => {
  const { origin } = new URL(page.url());
  await page.goto(`${origin}${path}${path.includes('?') ? '&' : '?'}preview`);
  await page.locator('#page h1, #whole h1').first().waitFor();
};
const sheet = (page) => page.locator('.sheet.show:not(.hiding)');
/** Uma coisa do dia: na lista ou aberta, quando é a primeira. */
const row = (page, name) => page.locator('.path-item, .path-now', { hasText: name });
const toast = (page, text) => page.locator('#toast.show', { hasText: text }).waitFor();
const undo = (page) => page.locator('#toast-button').click();
const closed = (page) => page.locator('.sheet').waitFor({ state: 'detached' });
const close = async (page) => {
  await page.locator('.sheet [data-action=close-sheet]').click();
  await closed(page);
};
const option = (page, name) => sheet(page).locator('.option-button', { hasText: name });
const select = (page, label, value) =>
  sheet(page).getByRole('combobox', { name: label }).selectOption({ label: value });
/** Abre a linha e escolhe: "Dia", "Amanhã". */
const choose = async (page, line, value) => {
  await option(page, line).click();
  await select(page, line, value);
};
const openItem = async (page, name) => {
  await page.locator('[data-action=open]:visible', { hasText: name }).first().click();
  await sheet(page).waitFor();
};
/** Arrasta com o mouse de verdade: o dia pode estar atrás da barra de escrever, que sai do caminho ao arrastar. */
const drag = async (page, from, to) => {
  await from.hover();
  await page.mouse.down();
  const { x, y, width, height } = await to.boundingBox();
  await page.mouse.move(x + width / 2, y + 10, { steps: 3 });
  await page.mouse.move(x + width / 2, y + height / 2, { steps: 3 });
  await page.mouse.up();
};
const write = async (page, text) => {
  await openCapture(page);
  await page.locator('#capture-text').fill(text);
  await page.keyboard.press('Enter');
};
const next = (page) => page.locator('.steps-foot [type=submit]').click();
const names = (page) => page.locator('.open-list .list-row b').allInnerTexts();
// O alto do quadro da lista.
const listLink = (page, name) => page.locator('.list-card > .list-row', { hasText: name });
/** Criada na tela larga, a lista aparece com as outras, já no campo de escrever. */
const openCreated = async (page, name) => {
  if (page.viewportSize().width >= 1100) {
    await listLink(page, name).waitFor();
    assert.equal(await page.evaluate(() => document.activeElement.ariaLabel), `Adicionar em ${name}`);
    await listLink(page, name).click();
  }
  await page.locator('.open-list-title', { hasText: name }).waitFor();
};
const openList = async (page, name) => {
  await listLink(page, name).click();
  await page.locator('.open-list-title', { hasText: name }).waitFor();
};
const countIs = (page, text) => page.locator('.open-list-note', { hasText: text }).waitFor();
const itemsInSheet = (page) =>
  sheet(page)
    .locator('[name=item]')
    .evaluateAll((all) => all.map(({ value }) => value));

const cases = {
  async 'mudar um item aparece em Hoje e no Calendário'(page) {
    await open(page, '/inicio');
    await openItem(page, 'Enviar o relatório');
    const name = sheet(page).locator('[name=title]');
    await name.fill('Mandar o relatório');
    await name.press('Enter');
    await choose(page, 'Dia', 'Sábado');
    assert.match(await option(page, 'Dia').innerText(), /Sábado/);
    await choose(page, 'Hora', 'Tarde');
    await choose(page, 'Prioridade', 'Importante');
    await close(page);
    assert.equal(await row(page, 'relatório').count(), 0, 'saiu de Hoje');
    await open(page, '/planejar');
    // O exemplo recomeça a cada página, então o Calendário confere a partir da própria tela.
    await openItem(page, 'Enviar o relatório');
    await choose(page, 'Dia', 'Sábado');
    await close(page);
    await page.locator('[data-day="2026-12-26"]').click();
    await row(page, 'Enviar o relatório').waitFor();
    assert.match(await page.locator('[data-day="2026-12-26"]').getAttribute('aria-label'), /1 coisa marcada/);
  },
  async 'anotação, etiqueta, duração e repetição montada'(page) {
    await open(page, '/inicio');
    await openItem(page, 'Arrumar a casa');
    await choose(page, 'Duração', '45 min');
    await option(page, 'Etiquetas').click();
    await sheet(page).locator('[name=tag]').fill('faxina');
    await page.keyboard.press('Enter');
    await sheet(page).getByRole('button', { name: 'faxina', exact: true }).waitFor();
    await choose(page, 'Repete', 'Montar a repetição');
    await sheet(page).getByRole('button', { name: 'Aumentar' }).click();
    await sheet(page).getByText('A cada 2 semanas').first().waitFor();
    await sheet(page).getByRole('button', { name: 'sex', exact: true }).click();
    await option(page, 'Repete')
      .getByText(/2 semanas.*sex/)
      .waitFor();
    await select(page, 'Contar em', 'Dias depois de feita');
    await option(page, 'Repete').getByText('2 dias depois de feita').waitFor();
    await option(page, 'Anotação').click();
    await sheet(page).locator('[name=notes]').fill('Produto debaixo da pia');
    await close(page);
    await openItem(page, 'Arrumar a casa');
    await option(page, 'Anotação').getByText('Produto debaixo').waitFor();
    await option(page, 'Etiquetas').getByText('faxina').waitFor();
    await option(page, 'Duração').getByText('45 min').waitFor();
  },
  async 'lista: duplicar, quantidade e mandar para outra'(page) {
    await open(page, '/planejar?tela=listas');
    await openList(page, 'Mercado');
    const [first] = await names(page);
    await page.locator('.open-list .list-row', { hasText: first }).locator('b').click();
    await sheet(page).getByRole('button', { name: 'Mais um' }).click();
    await sheet(page).getByRole('combobox', { name: 'Lista' }).selectOption({ label: 'Livros para ler' });
    await close(page);
    assert.ok(!(await names(page)).some((name) => name.startsWith(first)));
    await page.getByRole('button', { name: 'Editar a lista' }).click();
    await option(page, 'Duplicar').click();
    await page.locator('.open-list-title', { hasText: 'Mercado 2' }).waitFor();
    await open(page, '/planejar?tela=listas');
  },
  async 'ano: ligar a meta a um hábito tira o botão de somar'(page) {
    await open(page, '/planejar?tela=ano');
    await write(page, 'dormir 8 vezes melhor');
    await page.locator('.goal', { hasText: 'Dormir 8 vezes melhor' }).locator('.goal-text').click();
    const link = sheet(page).getByRole('combobox', { name: 'Como a meta anda' });
    await link.selectOption({ label: 'Hábito: Dormir antes das 23h' });
    await sheet(page).getByRole('combobox', { name: 'Quanto do hábito' }).waitFor();
    await link.selectOption({ label: 'Eu marco' });
    await sheet(page).getByRole('combobox', { name: 'Quanto do hábito' }).waitFor({ state: 'detached' });
  },
  async 'principal sobe para o topo, e passos novos aparecem no dia'(page) {
    await open(page, '/inicio');
    await openItem(page, 'Internet');
    await close(page);
    await openItem(page, 'Arrumar a casa');
    await choose(page, 'Prioridade', 'Principal do dia');
    await option(page, 'Passos').click();
    const step = sheet(page).locator('[name=step]');
    await step.fill('Regar as plantas');
    await step.press('Enter');
    await sheet(page).getByRole('checkbox', { name: 'Regar as plantas' }).waitFor();
    assert.equal(await step.inputValue(), '');
    await sheet(page).getByRole('button', { name: 'Tirar Varrer a sala' }).click();
    await close(page);
    const now = page.locator('.path-now');
    assert.match(await now.innerText(), /Principal do dia[\s\S]*Arrumar a casa[\s\S]*Tirar o lixo\s+Regar as plantas/);
    assert.doesNotMatch(await now.innerText(), /Varrer/);
  },
  async 'o nome escrito vale mesmo fechando sem confirmar, e o foco volta'(page) {
    await open(page, '/inicio');
    await openItem(page, 'Arrumar a casa');
    await sheet(page).locator('[name=title]').fill('Arrumar o quarto');
    await page.keyboard.press('Escape');
    await closed(page);
    await row(page, 'Arrumar o quarto').waitFor();
    assert.equal(await page.evaluate(() => document.activeElement.innerText.split('\n')[0]), 'Arrumar o quarto');
  },
  async 'nome comprido aparece inteiro também onde o campo não cresce sozinho'(page) {
    await page.addInitScript(() => {
      CSS.supports = () => false;
      addEventListener('DOMContentLoaded', () =>
        document.head.insertAdjacentHTML('beforeend', '<style>.title-field { field-sizing: fixed !important }</style>'),
      );
    });
    await open(page, '/inicio');
    await openItem(page, 'Enviar o relatório');
    const name = sheet(page).locator('[name=title]');
    const isWhole = () => name.evaluate((field) => field.clientHeight >= field.scrollHeight);
    assert.ok(await isWhole());
    await name.fill('Enviar o relatório do mês para a contabilidade e guardar uma cópia na pasta');
    assert.ok(await isWhole());
    await name.press('Enter');
    assert.ok(await isWhole());
  },
  async 'feito pela folha, apagar e desfazer'(page) {
    await open(page, '/inicio');
    await openItem(page, 'Enviar o relatório');
    await sheet(page).getByRole('button', { name: 'Feito', exact: true }).click();
    await toast(page, 'Resolvida');
    await openItem(page, 'Arrumar a casa');
    await option(page, 'Apagar').click();
    await page.locator('.option-confirm .btn-danger').click();
    await toast(page, 'Foi para a lixeira');
    assert.equal(await row(page, 'Arrumar a casa').count(), 0);
    await undo(page);
    await row(page, 'Arrumar a casa').waitFor();
  },
  async 'conta: o valor muda só com os números'(page) {
    await open(page, '/inicio');
    await openItem(page, 'Internet');
    await option(page, 'Valor').click();
    const amount = sheet(page).locator('[name=amount]');
    await amount.click();
    await page.keyboard.type('12590');
    assert.equal(await amount.inputValue(), '125,90');
    await amount.press('Enter');
    await close(page);
    assert.match(await row(page, 'Internet').innerText(), /R\$\s125,90/);
  },
  async 'aviso escolhido no item liga só ele'(page) {
    await open(page, '/inicio');
    await openItem(page, 'Arrumar a casa');
    await choose(page, 'Aviso', '1 hora antes');
    assert.match(await option(page, 'Aviso').innerText(), /1 hora antes/);
    await close(page);
    await openItem(page, 'Enviar o relatório');
    assert.match(await option(page, 'Aviso').innerText(), /Sem aviso/);
  },
  async 'a primeira tarefa com hora oferece o aviso, uma vez só'(page, { width }) {
    if (width < 992) return; // no celular Hoje não tem a caixa de escrever
    const canUndo = () => page.locator('#toast.show #toast-button', { hasText: 'Desfazer' }).waitFor();
    await open(page, '/inicio');
    await write(page, 'reunião às 9h45');
    await toast(page, 'Entrou em hoje');
    await canUndo(); // dez minutos antes já passou
    await write(page, 'dentista às 15h');
    await toast(page, 'Entrou em hoje. Avisar 10 min antes?');
    await write(page, 'mercado às 18h');
    await toast(page, 'Entrou em hoje');
    await canUndo(); // quem não quis não ouve a pergunta de novo
    await open(page, '/inicio');
    await write(page, 'dentista às 15h');
    await page.locator('#toast-button', { hasText: 'Avisar' }).click();
    await toast(page, 'Aviso hoje às 14h50');
    await page.waitForTimeout(500);
    await toast(page, 'Aviso hoje às 14h50');
    await openItem(page, 'Dentista');
    assert.match(await option(page, 'Aviso').innerText(), /10 min antes/);
  },
  async 'calendário: mês, dia escolhido, escrever nele e o que está sem data'(page, { width }) {
    await open(page, '/planejar');
    await page.locator('[data-day="2026-12-30"]').click();
    await page.getByText('Nada marcado').waitFor();
    // Na tela larga, o dia abre por cima do mês, com o botão de adicionar nele.
    const isWide = width >= 1200;
    if (isWide) {
      await sheet(page).getByRole('button', { name: 'Adicionar neste dia' }).click();
      await page.locator('#capture-text:visible').fill('dentista às 15h');
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => !document.querySelector('.sheet'));
      await page.locator('[data-day="2026-12-30"]').click();
    } else await write(page, 'dentista às 15h');
    await row(page, 'Dentista').waitFor();
    assert.match(await row(page, 'Dentista').innerText(), /15h/);
    if (isWide) await close(page);
    await page.getByRole('button', { name: 'Próximo' }).click();
    await page.locator('.area-head .month-nav', { hasText: 'Janeiro de 2027' }).waitFor();
    assert.equal(await page.locator('.calendar button').count(), 31);
    await page.getByRole('button', { name: 'Anterior' }).click();
    await page.locator('[data-day="2026-12-21"]').click();
    await page.getByText(/resolvid[ao]\./).waitFor();
    if (isWide) await close(page);
    await page.getByRole('button', { name: 'Hoje, Trocar a lâmpada' }).click();
    await toast(page, 'Entrou em hoje');
    await page.getByRole('heading', { name: 'Sem data' }).waitFor({ state: 'detached' });
    await undo(page);
    await page.getByRole('button', { name: 'Hoje, Trocar a lâmpada' }).waitFor();
  },
  async 'calendário: Hoje volta de outro dia e de outro mês, sem mexer nas setas'(page, { width }) {
    await open(page, '/planejar');
    const back = page.getByRole('button', { name: 'Voltar para hoje' });
    const arrow = page.getByRole('button', { name: 'Próximo' });
    const place = () => arrow.evaluate((button) => [button.offsetLeft, button.closest('.area-head').offsetHeight]);
    const isToday = async () => {
      await page.locator('[data-day="2026-12-22"][aria-pressed=true]').waitFor();
      assert.equal(await page.evaluate(() => document.activeElement.dataset.day), '2026-12-22');
      assert.equal(await back.count(), 0);
    };
    assert.equal(await back.count(), 0, 'em hoje, não há para onde voltar');
    const before = await place();
    await page.locator('[data-day="2026-12-30"]').click();
    if (width >= 1200) await close(page);
    assert.equal(await back.innerText(), 'Hoje');
    assert.deepEqual(await place(), before);
    await back.click();
    await isToday();
    await arrow.click();
    await page.locator('.area-head .month-nav', { hasText: 'Janeiro de 2027' }).waitFor();
    await arrow.click();
    await page.locator('.area-head .month-nav', { hasText: 'Fevereiro de 2027' }).waitFor();
    await back.click();
    await page.locator('.area-head .month-nav', { hasText: /Dezembro$/ }).waitFor();
    await isToday();
    if (width < 1200) await row(page, 'Internet').waitFor();
  },
  async 'calendário: pelo teclado, o foco continua na mesma seta quando Hoje aparece e some'(page) {
    await open(page, '/planejar');
    const focused = () => page.evaluate(() => document.activeElement.ariaLabel);
    const turn = async (key, title) => {
      await page.keyboard.press('Enter');
      await page.locator('.area-head .month-nav', { hasText: title }).waitFor();
      assert.equal(await focused(), key);
    };
    await page.getByRole('button', { name: 'Próximo' }).focus();
    await turn('Próximo', 'Janeiro de 2027');
    await turn('Próximo', 'Fevereiro de 2027');
    await page.getByRole('button', { name: 'Anterior' }).focus();
    await turn('Anterior', 'Janeiro de 2027');
    await turn('Anterior', /Dezembro$/);
  },
  async 'calendário: o feriado aparece no mês e no dia, e some no mês que não tem'(page, { width }) {
    await open(page, '/planejar');
    // Na tela larga, o nome fica dentro do dia. Nas outras, embaixo do mês.
    const isWide = width >= 1200;
    const holidays = page.locator(isWide ? '.day-names .is-holiday' : '.holidays');
    assert.equal(await holidays.innerText(), isWide ? 'Natal' : '25 Natal');
    await page.getByRole('button', { name: '25 de dezembro, feriado, Natal, 1 coisa marcada' }).click();
    await page.getByText('Natal, feriado nacional').waitFor();
    await row(page, 'Conta de luz').waitFor();
    if (isWide) await close(page);
    await page.getByRole('button', { name: 'Próximo' }).click();
    await page.locator('.area-head .month-nav', { hasText: 'Janeiro de 2027' }).waitFor();
    assert.equal(await holidays.innerText(), isWide ? 'Ano-Novo' : '1 Ano-Novo');
    for (const month of ['Fevereiro', 'Março', 'Abril', 'Maio', 'Junho']) {
      await page.getByRole('button', { name: 'Próximo' }).click();
      await page.locator('.area-head .month-nav', { hasText: `${month} de 2027` }).waitFor();
      if (month === 'Fevereiro') assert.match(await holidays.first().innerText(), /Carnaval/);
    }
    assert.equal(await holidays.count(), 0);
  },
  async 'calendário: a tela larga mostra os nomes, abre pelo nome e aceita arrastar'(page, { width }) {
    await open(page, '/planejar');
    const inDay = (day) => page.locator(`[data-drop="${day}"]`);
    const name = (day, text) => inDay(day).locator('.day-names li', { hasText: text });
    if (width < 1200) return assert.equal(await page.locator('.day-names:visible').count(), 0);
    await name('2026-12-23', 'Comprar o presente').click();
    assert.equal(await sheet(page).locator('[name=title]').inputValue(), 'Comprar o presente');
    await close(page);
    await drag(page, name('2026-12-23', 'Comprar o presente'), inDay('2026-12-30'));
    await toast(page, 'Ficou para 30 dez');
    await name('2026-12-30', 'Comprar o presente').waitFor();
    assert.equal(await name('2026-12-23', 'Comprar o presente').count(), 0);
    await undo(page);
    await name('2026-12-23', 'Comprar o presente').waitFor();
    // O que atrasou e, embaixo do mês, o que está sem data.
    await drag(page, name('2026-12-21', 'Enviar o relatório'), inDay('2026-12-24'));
    await name('2026-12-24', 'Enviar o relatório').waitFor();
    await drag(page, page.locator('.list-row', { hasText: 'Trocar a lâmpada' }), inDay('2026-12-24'));
    await name('2026-12-24', 'Trocar a lâmpada').waitFor();
    await page.getByRole('heading', { name: 'Sem data' }).waitFor({ state: 'detached' });
    // Conta, repetição que ainda não existe e dia que passou ficam como estão.
    const before = await page.locator('.calendar').innerText();
    await drag(page, name('2026-12-25', 'Conta de luz'), inDay('2026-12-28'));
    await drag(page, name('2026-12-29', 'Arrumar a casa'), inDay('2026-12-28'));
    await drag(page, name('2026-12-24', 'Trocar a lâmpada'), inDay('2026-12-10'));
    assert.equal(await page.locator('.calendar').innerText(), before);
    // O dia inteiro escolhe o dia.
    await inDay('2026-12-31').click({ position: { x: 60, y: 70 } });
    await page.locator('[data-day="2026-12-31"][aria-pressed=true]').waitFor();
    await sheet(page).getByRole('heading', { name: /31/ }).waitFor();
  },
  async 'lista: escrever, colar várias linhas, marcar e desmarcar'(page) {
    await open(page, '/planejar?tela=listas');
    await openList(page, 'Mercado');
    await write(page, 'leite');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'capture-text', 'dá para escrever o próximo');
    await page.locator('#capture-text').evaluate((input) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData('text', '- sal\n- açúcar\n');
      input.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
    });
    assert.deepEqual((await names(page)).slice(2, 6), ['Banana', 'Leite', 'Sal', 'Açúcar']);
    const milk = page.getByRole('checkbox', { name: 'Leite' });
    await milk.click();
    assert.equal(await milk.getAttribute('aria-checked'), 'true');
    await countIs(page, '3 de 8');
    assert.equal((await names(page)).at(-1), 'Leite', 'o que foi marcado desce');
    await milk.click();
    assert.equal(await milk.getAttribute('aria-checked'), 'false');
    // O nome abre o item.
    await page.locator('[data-action=open-item]', { hasText: 'Leite' }).click();
    await select(page, 'Quando', 'Amanhã');
    await close(page);
    await page.locator('.list-row', { hasText: 'Leite' }).getByText('Amanhã').waitFor();
  },
  async 'lista: com o teclado do celular, a tela fica no lugar e o último item aparece'(page, { width, height }) {
    if (width >= 992) return;
    // O navegador do teste não tem teclado: este finge um, que cobre metade da tela enquanto há um campo ativo.
    await page.addInitScript((covered) => {
      const viewport = Object.assign(new EventTarget(), { height: innerHeight, offsetTop: 0, scale: 1 });
      Object.defineProperty(window, 'visualViewport', { value: viewport });
      const cover = (pixels) =>
        setTimeout(() => {
          viewport.height = innerHeight - pixels;
          viewport.dispatchEvent(new Event('resize'));
        }, 150);
      // Onde o campo está na hora do foco é o que decide se o iPhone empurra a página.
      addEventListener('focusin', ({ target }) => {
        if (target.id !== 'capture-text') return;
        window.fieldAtFocus = target.getBoundingClientRect().bottom;
        cover(covered);
      });
      addEventListener('focusout', () => cover(0));
    }, height / 2);
    await open(page, '/planejar?tela=listas');
    await page.locator('.list-card', { hasText: 'Mercado' }).getByRole('link').first().click();
    const top = () => page.locator('.open-list-title').evaluate((title) => title.getBoundingClientRect().top);
    const gap = () =>
      page.evaluate(() => {
        const last = document.querySelector('.open-list .list > :last-child').getBoundingClientRect().bottom;
        return document.querySelector('#capture').getBoundingClientRect().top - last;
      });
    const field = page.locator('#capture');
    const before = await top();
    await page.locator('#capture-open').click();
    await page.waitForFunction(
      (free) => document.querySelector('#capture').getBoundingClientRect().bottom === free,
      height / 2 - 8,
    );
    assert.ok((await page.evaluate(() => window.fieldAtFocus)) < height / 2, 'o campo já abre acima do teclado');
    assert.ok((await gap()) >= 0, 'o último item não fica atrás do campo');
    if (height > 800) {
      assert.ok(before - (await top()) < 60, 'sobe só o necessário');
      assert.ok((await top()) > 60, 'o nome da lista continua à vista');
    }
    for (const name of ['Um', 'Dois', 'Três', 'Quatro', 'Cinco', 'Seis']) {
      await page.locator('#capture-text').fill(name);
      await page.keyboard.press('Enter');
    }
    await page.locator('.open-list .list > :last-child', { hasText: 'Seis' }).waitFor();
    await page.waitForFunction(() => {
      const last = document.querySelector('.open-list .list > :last-child').getBoundingClientRect().bottom;
      return last <= document.querySelector('#capture').getBoundingClientRect().top;
    });
    await page.locator('#capture-text').blur();
    await field.waitFor({ state: 'hidden' });
  },
  async 'lista: todas ficam abertas e aceitam escrever e marcar'(page, { width }) {
    await open(page, '/planejar?tela=listas');
    const cards = page.locator('.list-card');
    const most = width < 1100 ? 5 : 8;
    assert.equal(await cards.count(), 3);
    const market = cards.filter({ hasText: 'Mercado' });
    const inMarket = () => market.locator('li b').allInnerTexts();
    assert.deepEqual(await inMarket(), ['Arroz', 'Detergente', 'Banana', 'Café', 'Ovos'], 'o que falta vem primeiro');
    const field = page.getByRole('textbox', { name: 'Adicionar em Mercado' });
    await field.fill('leite');
    await field.press('Enter');
    await listLink(page, 'Mercado').getByText('2 de 6').waitFor();
    assert.equal(await field.inputValue(), '');
    assert.equal(await page.evaluate(() => document.activeElement.name), 'new-item', 'dá para escrever o próximo');
    // O que ficou pela metade não se perde quando outra lista muda, nem a de outra pessoa.
    await field.fill('sal');
    await page.getByRole('checkbox', { name: 'Velas' }).click();
    await listLink(page, 'Festa da Bia').getByText('2 de 3').waitFor();
    assert.equal(await field.inputValue(), 'sal');
    await field.focus();
    await field.evaluate((input) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData('text', '\naçúcar\nfeijão\nalho\ncebola');
      input.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
    });
    await listLink(page, 'Mercado').getByText('2 de 11').waitFor();
    // A comprida em que se escreve fica inteira, e dá para encolher.
    assert.equal((await inMarket()).length, 11);
    await market.getByRole('button', { name: 'Ver menos' }).click();
    assert.equal((await inMarket()).length, most);
    await market.getByRole('button', { name: `Ver mais ${11 - most}` }).click();
    assert.equal((await inMarket()).length, 11);
    await market.getByRole('button', { name: 'Editar Leite' }).click();
    await sheet(page).waitFor();
    await close(page);
    await openList(page, 'Livros para ler');
    assert.equal(await page.locator('#capture-text').getAttribute('placeholder'), 'Adicionar em Livros para ler');
    await page.goBack();
    await cards.first().waitFor();
    // Uma lista que não existe não vira outra. Janela estreita põe todas numa coluna.
    await open(page, '/planejar?tela=listas&lista=nenhuma');
    assert.equal(await page.locator('.open-list-title').count(), 0);
    await page.setViewportSize({ width: 1000, height: 800 });
    await page.waitForFunction(() => document.querySelectorAll('.list-board > div').length === 1);
    assert.equal(await cards.count(), 3);
  },
  async 'lista: nome, ordem, tirar item e apagar'(page) {
    await open(page, '/planejar?tela=listas');
    await openList(page, 'Mercado');
    await page.locator('[data-action=edit-list]').click();
    await sheet(page).waitFor();
    const title = sheet(page).locator('[name=title]');
    await title.fill('Livros para ler');
    await title.press('Enter');
    await sheet(page).getByText('Você já tem a lista Livros para ler.').waitFor();
    await title.fill('Feira');
    await title.press('Enter');
    const grip = sheet(page).getByRole('button', { name: /^Mover Café/ });
    await grip.focus();
    await page.keyboard.press('ArrowDown');
    assert.match(await page.evaluate(() => document.activeElement.ariaLabel), /^Mover Café, 2 de 5/);
    await sheet(page).getByRole('button', { name: 'Tirar Ovos' }).click();
    assert.deepEqual(await itemsInSheet(page), ['Café', 'Arroz', 'Detergente', 'Banana']);
    await close(page);
    await page.locator('.open-list-title', { hasText: 'Feira' }).waitFor();
    await page.locator('[data-action=edit-list]').click();
    await option(page, 'Apagar a lista').click();
    await page.locator('.option-confirm .btn-danger').click();
    await toast(page, 'Lista apagada');
    await listLink(page, 'Livros para ler').waitFor();
    assert.equal(await listLink(page, 'Feira').count(), 0);
    await undo(page);
    await listLink(page, 'Feira').waitFor();
  },
  async 'lista: arrastar pela alça muda a ordem'(page) {
    await open(page, '/planejar?tela=listas');
    await openList(page, 'Mercado');
    await page.locator('[data-action=edit-list]').click();
    await sheet(page).waitFor();
    await page.waitForTimeout(400);
    const box = async (name) => sheet(page).getByRole('button', { name }).boundingBox();
    const from = await box(/^Mover Café/);
    const to = await box(/^Mover Detergente/);
    await page.mouse.move(from.x + 20, from.y + 20);
    await page.mouse.down();
    await page.mouse.move(from.x + 20, from.y + 60, { steps: 4 });
    await page.mouse.move(to.x + 20, to.y + 22, { steps: 6 });
    await page.mouse.up();
    assert.deepEqual(await itemsInSheet(page), ['Ovos', 'Arroz', 'Detergente', 'Café', 'Banana']);
  },
  async 'lista: escolher o ícone ao criar e trocar depois'(page) {
    await open(page, '/planejar?tela=listas');
    await page.getByRole('button', { name: 'Nova lista' }).click();
    await sheet(page).locator('[name=name]').fill('Feira');
    await sheet(page).getByRole('button', { name: 'Cesta' }).click();
    await sheet(page).getByRole('button', { name: 'Criar lista' }).click();
    await openCreated(page, 'Feira');
    await page.locator('.open-list-title use[href="#icon-basket"]').first().waitFor({ state: 'attached' });
    await page.getByRole('button', { name: 'Editar a lista' }).click();
    await sheet(page).getByRole('button', { name: 'Presente', exact: true }).click();
    await page.locator('.open-list-title use[href="#icon-gift"]').first().waitFor({ state: 'attached' });
    await sheet(page).getByRole('button', { name: 'Presente', exact: true }).click();
    await page.locator('.open-list-title .duo').waitFor({ state: 'detached' });
  },
  async 'nova lista, repetida avisa, e a tela vazia sugere'(page) {
    await open(page, '/planejar?tela=listas');
    await page.locator('[data-action=new-list]').click();
    const name = sheet(page).locator('[name=name]');
    const create = sheet(page).getByRole('button', { name: 'Criar lista' });
    await create.click();
    await sheet(page).getByText('A lista precisa de um nome.').waitFor();
    await name.fill('mercado');
    await create.click();
    await sheet(page).getByText('Você já tem a lista Mercado.').waitFor();
    assert.equal(await name.inputValue(), 'mercado', 'o que foi escrito continua no campo');
    await name.fill('Farmácia');
    await name.press('Enter');
    await openCreated(page, 'Farmácia');
    await write(page, 'protetor');
    await page.getByRole('checkbox', { name: 'Protetor' }).waitFor();
    await page.goBack();
    await page.locator('[data-action=new-list]').click();
    await sheet(page).getByRole('button', { name: 'Viagem' }).click();
    await create.click();
    await openCreated(page, 'Viagem');
    assert.ok((await names(page)).length > 1, 'a pronta já vem com itens');
    const back = page.getByRole('link', { name: 'Listas', exact: true }).and(page.locator('.open-list a'));
    await back.click();
    for (const title of ['Farmácia', 'Viagem', 'Mercado', 'Livros para ler', 'Festa da Bia']) {
      await openList(page, title);
      if (title === 'Festa da Bia') {
        await page.locator('[data-action=leave-list]').click();
        await toast(page, 'Você saiu de Festa da Bia');
        break;
      }
      await page.locator('[data-action=edit-list]').click();
      await option(page, 'Apagar a lista').click();
      await page.locator('.option-confirm .btn-danger').click();
      await closed(page);
    }
    await page.getByText('Nenhuma lista ainda').waitFor();
    await page.getByRole('button', { name: 'Mercado', exact: true }).click();
    await openCreated(page, 'Mercado');
    assert.equal((await names(page))[0], 'Arroz');
  },
  async 'lista dividida: quem está nela, tirar alguém e a de outra pessoa'(page) {
    await open(page, '/planejar?tela=listas');
    await page.getByRole('img', { name: 'Com Ana' }).first().waitFor();
    await openList(page, 'Mercado');
    await page.locator('[data-action=share-list]').click();
    await sheet(page).getByText('Vê, marca e adiciona').waitFor();
    await sheet(page).getByRole('button', { name: 'Tirar Ana' }).click();
    await sheet(page).getByText('Vê, marca e adiciona').waitFor({ state: 'detached' });
    await sheet(page).getByRole('button', { name: 'Enviar convite' }).click();
    await toast(page, 'Isto é um exemplo');
    await close(page);
    await page.goBack();
    await openList(page, 'Festa da Bia');
    await page.getByRole('checkbox', { name: 'Velas' }).click();
    await countIs(page, '2 de 3');
    await write(page, 'guardanapos');
    await page.getByRole('checkbox', { name: 'Guardanapos' }).waitFor();
    assert.equal(await page.locator('[data-action=edit-list]').count(), 0);
  },
  async 'ano: prometer, dar um passo, mudar e apagar'(page) {
    await open(page, '/planejar?tela=ano');
    await write(page, 'fazer 3 viagens');
    const trips = page.locator('.goal', { hasText: 'Fazer 3 viagens' });
    await trips.getByRole('button', { name: 'Mais um em Fazer 3 viagens' }).click();
    await trips.getByText('1 de 3 viagens').waitFor();
    await trips.locator('.goal-text').click();
    await sheet(page).getByRole('button', { name: 'Menos um' }).click();
    await sheet(page).getByText('0 de 3 viagens').waitFor();
    const title = sheet(page).locator('[name=title]');
    await title.fill('Fazer 5 viagens');
    await title.press('Enter');
    await sheet(page).getByText('0 de 5 viagens').waitFor();
    await option(page, 'Apagar').click();
    await page.locator('.option-confirm .btn-danger').click();
    await toast(page, 'Apagada');
    assert.equal(await page.locator('.goal').count(), 3);
    await page.getByRole('button', { name: 'Próximo' }).click();
    await page.getByRole('button', { name: 'Ver ideias' }).click();
    await sheet(page).getByRole('button', { name: 'Vida' }).click();
    await sheet(page)
      .getByRole('button', { name: /Ler um livro/ })
      .click();
    await page.keyboard.press('Escape');
    await page.locator('.goal b', { hasText: 'Ler um livro' }).waitFor();
    // Tocar num mês mostra só o que é dele.
    await page.getByRole('button', { name: /^Dezembro/ }).click();
    await page.getByText('Nada marcado para dezembro.').waitFor();
  },
  async 'ano: o ícone da meta é sugerido, e dá para trocar'(page) {
    await open(page, '/planejar?tela=ano');
    await openCapture(page);
    await page.locator('#capture-text').fill('fazer 3 viagens');
    const pressed = (root) => root.locator('.icon-picker [aria-pressed="true"]').getAttribute('aria-label');
    assert.equal(await pressed(page.locator('#capture')), 'Viagem');
    await page.locator('#capture').getByRole('button', { name: 'Estrela' }).click();
    await page.locator('#capture-text').press('End');
    await page.keyboard.type(' longas');
    assert.equal(await pressed(page.locator('#capture')), 'Estrela', 'escrever mais não desfaz a escolha');
    await page.keyboard.press('Enter');
    await page.locator('.goal', { hasText: 'Fazer 3 viagens longas' }).locator('.goal-text').click();
    assert.equal(await pressed(sheet(page)), 'Estrela');
    await sheet(page).getByRole('button', { name: 'Carro' }).click();
    assert.equal(await pressed(sheet(page)), 'Carro');
    await sheet(page).getByRole('button', { name: 'Carro' }).click();
    assert.equal(await pressed(sheet(page)), 'Viagem', 'desfazer a escolha volta ao sugerido');
  },
  async 'buscar acha, abre e guarda o que não existe'(page, { width }) {
    await open(page, '/inicio');
    if (width < 992) await page.getByRole('link', { name: 'Buscar' }).click();
    else await page.keyboard.press('/');
    await page.waitForFunction(() => document.activeElement?.name === 'search');
    assert.equal(await page.locator('.key-hint').isVisible(), width >= 992, 'o atalho só aparece no computador');
    // Nada depois de a tela abrir pode levar o foco do campo.
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => document.activeElement.name), 'search');
    await page.keyboard.type('CAFÉ');
    await page.locator('mark', { hasText: 'Café' }).first().click();
    await page.locator('.open-list-title', { hasText: 'Mercado' }).waitFor();
    await page.goBack();
    assert.equal(await page.locator('[name=search]').inputValue(), 'CAFÉ', 'voltar mantém a busca');
    await page.locator('[name=search]').fill('lampada');
    await openItem(page, 'Trocar a lâmpada');
    await close(page);
    await page.locator('[name=search]').fill('passaporte amanhã');
    await page.getByRole('button', { name: 'Colocar em hoje' }).click();
    await toast(page, 'Guardado para amanhã');
    await row(page, 'Passaporte').waitFor();
    await page.getByRole('link', { name: 'Buscar' }).click();
    assert.equal(await page.locator('[name=search]').inputValue(), '', 'aberta pelo menu, começa do zero');
  },
  async 'fechar a semana: o que sobrou, o que importa e desfazer'(page) {
    await open(page, '/planejar?tela=fechar-semana');
    await page.getByText('Semana de 14 a 20, 1 de 3').waitFor();
    await next(page);
    await page.locator('.question', { hasText: 'relatório' }).getByRole('button', { name: 'Sem data' }).click();
    await page.locator('.question', { hasText: 'lâmpada' }).getByRole('button', { name: 'Apagar' }).click();
    await next(page);
    await page.getByText('3 de 3').waitFor();
    assert.equal(await page.locator('.choice', { hasText: 'lâmpada' }).count(), 0, 'o que vai ser apagado não aparece');
    await page.locator('#step-text').fill('Renovar o passaporte');
    await page.keyboard.press('Enter');
    assert.ok(await page.getByRole('checkbox', { name: /Renovar o passaporte/ }).isChecked());
    await page.getByRole('checkbox', { name: /Comprar o presente/ }).check();
    await page.getByRole('checkbox', { name: /Arrumar a casa/ }).check();
    await page.getByRole('checkbox', { name: /relatório/ }).click();
    await toast(page, 'São até três');
    await next(page);
    await toast(page, 'Semana fechada');
    assert.equal(new URL(page.url()).pathname, '/inicio');
    assert.equal(await row(page, 'relatório').count(), 0);
    assert.match(await row(page, 'Renovar o passaporte').innerText(), /Importante/);
    await undo(page);
    await row(page, 'Enviar o relatório').waitFor();
  },
  async 'cumprir uma meta comemora, e dá para desfazer'(page) {
    await open(page, '/planejar?tela=ano');
    await write(page, 'fazer 2 viagens');
    const trips = page.locator('.goal', { hasText: 'Fazer 2 viagens' });
    const more = trips.getByRole('button', { name: 'Mais um em Fazer 2 viagens' });
    await more.click();
    await trips.getByText('1 de 2 viagens').waitFor();
    assert.equal(await page.locator('.sheet').count(), 0);
    await more.click();
    await sheet(page).getByText('Meta de 2026 cumprida, com 9 dias de sobra.').waitFor();
    await sheet(page).getByRole('button', { name: 'Desfazer' }).click();
    await trips.getByText('1 de 2 viagens').waitFor();
    await trips.locator('.goal-text').click();
    await sheet(page).getByRole('button', { name: 'Mais um' }).click();
    await sheet(page).getByText('Meta de 2026 cumprida').waitFor();
    await sheet(page).getByRole('button', { name: 'Fechar' }).click();
    await closed(page);
    await trips.getByText('Cumprido').waitFor();
  },
  async 'fechar o ano abre o próximo com o que foi escolhido'(page) {
    await open(page, '/planejar?tela=ano');
    await page.getByRole('link', { name: 'Fechar 2026' }).click();
    const see = (name) => page.getByRole('heading', { level: 1, name }).waitFor();
    await see('O seu 2026 está quase completo');
    await next(page);
    await see(/dias com algo resolvido/);
    assert.equal(await page.locator('.year-dots li').count(), 12);
    await next(page);
    await see(/mês com mais sol/);
    await next(page);
    await see(/dias seguidos/);
    await next(page);
    await see(/guardados/);
    await next(page);
    await see('Meu 2026');
    assert.doesNotMatch(await page.locator('.story-image').innerText(), /R\$|Ler 10/);
    await next(page);
    await see(/O que vai/);
    await page.locator('.question', { hasText: 'curso' }).getByRole('button', { name: 'Não levar' }).click();
    await next(page);
    await page.getByRole('button', { name: 'Fazer 3 viagens' }).click();
    await page.getByRole('button', { name: 'Tirar Fazer 3 viagens' }).waitFor();
    await next(page);
    await toast(page, '2026 fechado');
    assert.deepEqual(await page.locator('.goal b').allInnerTexts(), [
      'Ler 12 livros',
      'Guardar dinheiro 12 meses',
      'Fazer 3 viagens',
    ]);
    await page.getByRole('button', { name: 'Anterior' }).click();
    assert.equal(await page.getByRole('link', { name: 'Fechar 2026' }).count(), 0);
  },
  async 'nada passa da largura'(page, { width }) {
    const paths = [
      '/planejar',
      '/planejar?tela=listas',
      '/planejar?tela=ano',
      '/buscar',
      '/planejar?tela=fechar-semana',
      ...[1, 2, 3, 4, 5, 6].map((step) => `/planejar?tela=fechar-ano&passo=${step}`),
    ];
    for (const path of paths) {
      await open(page, path);
      if (path === '/buscar') await page.locator('[name=search]').fill('a c');
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
        0,
        path,
      );
    }
    await open(page, '/inicio');
    await openItem(page, 'Arrumar a casa');
    for (const name of ['Dia', 'Hora', 'Prioridade', 'Repete', 'Passos', 'Aviso']) {
      await option(page, name).click();
      const [inner, outer] = await sheet(page)
        .locator('.sheet-body')
        .evaluate((body) => [body.scrollWidth, body.clientWidth]);
      assert.equal(inner, outer, name);
    }
  },
};

runCases({ url: '/planejar?preview', ready: '.calendar', now: NOW, cases });
