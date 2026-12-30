// Cada peça do design system com um exemplo e quando usar. A página /design-system é montada a partir daqui.
import { BANKS } from '../features/finance/banks.js';
import { CATEGORY_COLORS } from '../features/finance/colors.js';
import {
  backLink,
  check,
  chip,
  choice,
  colorPicker,
  iconButton,
  iconPicker,
  option,
  optionLink,
  pageTitles,
  periodNav,
  pickerChip,
  segmented,
  selectRow,
  socialButtons,
  switchRow,
} from '../ui/controls.js';
import { bankLogo } from '../ui/bank-logo.js';
import { monthGrid, yearDots } from '../ui/calendar.js';
import { cycleArc } from '../ui/cycle-arc.js';
import { codeField, emailField, field, passwordField, textInput } from '../ui/fields.js';
import { accountCard, amount, bankCard, categoryRow, columnChart, shareBar } from '../ui/figures.js';
import { goalRow } from '../ui/goal.js';
import { yearGrid } from '../ui/year-grid.js';
import { habitCard, habitMonth } from '../ui/habit.js';
import { duo, googleMark, icon } from '../ui/icons.js';
import { lineIcon } from '../ui/line-icons.js';
import { block, emptyState, list, listItemRow, listRow } from '../ui/lists.js';
import { dayCard, memoryPage, moodMonth, moodPicker } from '../ui/mood.js';
import { moonStrip } from '../ui/moon.js';
import { newsPath } from '../ui/news-path.js';
import { pullNotice } from '../ui/pull-notice.js';
import { statusBar } from '../ui/status-bar.js';
import { DRAWINGS } from '../ui/drawings.js';
import { openSun, sky } from '../ui/sky.js';
import { logo, markSun, risingSun, sun } from '../ui/sun.js';
import { LIST_ICONS } from '../features/planning/lists.js';
import { brl } from '../utils/currency.js';
import { h, raw } from '../utils/dom.js';

const money = (cents, sign = '') => h`<span class="num">${sign}${brl(cents)}</span>`;
const button = (text, kind = 'primary', extra = '') =>
  h`<button class="btn btn-${kind} ${extra}" type="button">${text}</button>`;
const small = (text) => button(text, 'light', 'btn-sm');
const chips = (...options) => h`<div class="chips">${options}</div>`;
const pathText = (title, note) => h`<div class="path-text"><b>${title}</b>${note && h`<small>${note}</small>`}</div>`;
const WEEKDAYS = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

const unit = (id, name, options) =>
  h`<div class="unit-field">${textInput(id, options)}<span aria-hidden="true">${name}</span></div>`;

const otherAccounts = () =>
  socialButtons([
    { name: 'Google', mark: googleMark },
    { name: 'Apple', mark: icon('apple', 'is-apple') },
  ]);
const linkButton = (text) => h`<button class="link-button" type="button">${text}</button>`;
const close = () => iconButton({ title: 'Fechar', icon: 'x-lg' });
const habitDays = (title, days) =>
  days.map((share, index) => ({
    share,
    label: `${title}, ${index === days.length - 1 ? 'hoje' : `há ${days.length - 1 - index} dias`}`,
  }));

const DECEMBER = [1, 0.5, 0.75, 1, 0.5, 0.75, 1, 1, 0.5, 0.75, 1, 0.5, 0.25, 1, 1, 1, 0.75, 0.5, 0.75, 1, 0.75, 0.4];
const LAST_WEEKS = Array.from({ length: 28 }, (_, index) => (index % 5 === 3 ? 0 : 1));
const PLANNED = new Set(['23', '24', '27', '28', '31']);
const DAY_NAMES = {
  21: [{ key: 'task:relatorio', title: 'Enviar o relatório', late: true, moves: true }],
  22: [
    { key: 'event:time', title: 'Reunião do time', time: '10h15', done: true },
    { key: 'task:casa', title: 'Arrumar a casa', time: '18h', moves: true },
  ],
  29: ['Luz', 'Internet', 'Academia', 'Mercado'].map((title) => ({ key: `bill:${title}`, title })),
};
const dayState = (share) =>
  share === 1
    ? 'dia resolvido'
    : share > 0.6
      ? 'quase tudo resolvido'
      : share > 0.4
        ? 'metade resolvida'
        : 'um pouco resolvido';

const swatchLabel = (tone, text, extra = '') =>
  h`<span><i class="swatch ${extra}" style="--tone:${tone}"></i>${text}</span>`;

const MENU = [
  ['sun', 'Hoje'],
  ['calendar', 'Planejar'],
  ['wallet', 'Finanças', ['Mês', 'Gastos', 'Contas', 'Planos']],
  ['heart', 'Cuidados'],
];
const menuExample = (label, open) =>
  h`<nav class="tab-bar demo-tabs" aria-label="${label}">${MENU.map(
    ([drawing, title, pages]) =>
      h`<a href="#${drawing}"${title === open && raw(` aria-current="${pages ? 'true' : 'page'}"`)}>${lineIcon(drawing)}<span>${title}</span></a>${
        pages &&
        title === open &&
        h`<div class="tab-pages" role="group" aria-label="${title}">${pages.map(
          (page, index) => h`<a href="#${page}"${!index && raw(' aria-current="page"')}>${page}</a>`,
        )}</div>`
      }`,
  )}</nav>`;

const GROUPS = [
  {
    title: 'Marca',
    pieces: [
      {
        id: 'Brand',
        title: 'Marca',
        use: 'O sol em três faixas ao lado do nome, sempre em minúsculas. Sem espaço para o nome, só o sol.',
        html: h`<div class="demo-row"><span class="word demo-word">${logo()}</span></div>
          <div class="demo-row demo-icons-app">${[96, 60, 32].map(
            (size) => h`<img src="/icons/aurora-192.png" alt="" width="${size}" height="${size}">`,
          )}</div>`,
      },
      {
        id: 'Sun',
        title: 'Sol',
        use: 'É o progresso de tudo: uma faixa por coisa, acesa do miolo para fora. Mais de dez coisas dividem as faixas, e a última só acende quando tudo acabou.',
        html: h`<div class="demo-suns">${[0, 1, 2, 3, 4, 5, 6].map(
          (done) => h`<figure>${sun(6, done)}<figcaption>${done} de 6</figcaption></figure>`,
        )}</div>`,
      },
      {
        id: 'Sky',
        title: 'Céu do dia',
        use: 'Só em Hoje. A paisagem muda com a hora: manhã, tarde, fim do dia e noite. As faixas do sol continuam contando o que foi resolvido.',
        html: h`<div class="demo-suns">${[
          ['manha', 'Manhã', 1],
          ['tarde', 'Tarde', 3],
          ['fim', 'Fim do dia', 4],
          ['noite', 'Noite', 5],
        ].map(
          ([part, name, done]) =>
            h`<figure>${sky(/** @type {any} */ (part), 6, Number(done))}<figcaption>${name}</figcaption></figure>`,
        )}</div>`,
      },
      {
        id: 'OpenSun',
        title: 'Sol aberto',
        use: 'Comemora o que é raro: objetivo completo, meta do ano cumprida e todos os hábitos do dia. O movimento é só na hora. Nada de medalha nem de pontos.',
        html: h`<div class="demo-suns"><figure>${openSun(6)}<figcaption>Na hora</figcaption></figure>
          <figure>${openSun(3, { isStill: true, id: 'open-sun-still' })}<figcaption>Depois</figcaption></figure></div>`,
      },
      {
        id: 'YearDots',
        title: 'O ano dia por dia',
        use: 'Só ao fechar o ano. Um sol por dia, mais forte quanto mais foi resolvido. O texto ao lado diz os números.',
        html: yearDots(
          Array.from({ length: 12 }, (_, month) =>
            Array.from({ length: 30 }, (_day, index) => ((index * 7 + month * 5) % 6) / 5),
          ),
          [9],
        ),
      },
      {
        id: 'Icon',
        title: 'Ícones',
        use: 'Linha fina do Lucide, a mesma do menu. Ao lado de texto, ficam escondidos do leitor de tela.',
        html: h`<div class="demo-icons">${[
          'clipboard-check',
          'calendar3',
          'file-earmark-text',
          'arrow-down-left-circle',
          'heart',
          'droplet',
          'moon-stars',
          'book',
          'house-door',
          'piggy-bank',
          'credit-card',
          'bank',
          'briefcase',
          'gift',
          'gear',
          'universal-access',
        ].map(duo)}</div>`,
      },
    ],
  },
  {
    title: 'Botões e escolhas',
    pieces: [
      {
        id: 'Button',
        title: 'Botões',
        use: 'Um botão principal por tela, em amarelo. O claro acompanha o principal ou fica numa linha de lista. Vermelho só para apagar.',
        html: h`<div class="actions">${button('Feito')}${button('Amanhã', 'light')}${button('Ver todas', 'link')}</div>
          <div class="actions">${small('Guardar')}${small(h`${icon('person-plus')}Compartilhar`)}</div>
          ${button('Continuar', 'primary', 'btn-lg btn-block')}
          ${button('Apagar conta e dados', 'danger', 'btn-lg btn-block')}`,
      },
      {
        id: 'IconButton',
        title: 'Botão só com ícone',
        use: 'Para fechar, esconder valores e trocar de mês. Precisa de nome para o leitor de tela. O círculo com contorno é só para entrar com outra conta, e o da Apple só aparece no iPhone.',
        html: h`<div class="demo-row">${iconButton({ title: 'Fechar', icon: 'x-lg' })}
          ${iconButton({ title: 'Esconder valores', icon: 'eye', quiet: true })}
          ${periodNav({ title: 'Dezembro', previous: { action: 'month' }, next: null })}
          ${otherAccounts()}</div>`,
      },
      {
        id: 'Check',
        title: 'Círculo de resolver',
        use: 'Resolve a coisa no próprio lugar. O contorno mostra os passos já feitos. Com o sinal de mais, cada toque soma um. Contorno grosso é prioridade.',
        html: h`<div class="demo-row">${check({ title: 'Internet' })}${check({ title: 'Ler no Kindle', done: true })}
          ${check({ title: 'Arrumar a casa', progress: 1 / 3 })}
          ${check({ title: 'Mais 250 ml, Beber água', progress: 5 / 8, counts: true })}</div>`,
      },
      {
        id: 'Segmented',
        title: 'Abas',
        use: 'Até quatro partes da mesma área, ou uma escolha que muda a tela na hora.',
        html: h`${segmented('Finanças', [
          { title: 'Mês', href: '#mes', selected: true },
          { title: 'Contas', href: '#contas' },
          { title: 'Planos', href: '#planos' },
        ])}${segmented('Tema', [{ title: 'Claro', selected: true }, { title: 'Escuro' }])}
          <div class="segmented is-sizes" role="group" aria-label="Tamanho do texto">${[
            ['Normal', 16],
            ['Grande', 19],
            ['Maior', 22],
            ['Máximo', 26],
          ].map(
            (
              [title, size],
              index,
            ) => h`<button type="button" aria-label="${title}" aria-pressed="${String(index === 0)}"><span
              aria-hidden="true" style="font-size:${size}px">A</span></button>`,
          )}</div>`,
      },
      {
        id: 'Chip',
        title: 'Opção curta',
        use: 'Escolhas de uma ou duas palavras, lado a lado. A de data e a de hora abrem o seletor do próprio aparelho. O quadrado escolhe o tom de uma categoria.',
        html: h`${chips(
          chip({ title: 'Hoje', selected: true }),
          chip({ title: 'Amanhã' }),
          chip({ title: 'Sábado' }),
          pickerChip({ type: 'date', title: 'Outro dia' }),
        )}${chips(
          chip({ title: 'Moradia', tone: 0, selected: true }),
          chip({ title: 'Alimentação', tone: 2 }),
          chip({ title: 'Transporte', tone: 4 }),
        )}<div class="weekdays">${WEEKDAYS.map(
          (day, index) =>
            h`<button class="btn chip" type="button" aria-pressed="${String(index < 5)}" aria-label="${day}">${day[0].toUpperCase()}</button>`,
        )}</div>
          <div class="chips" role="group" aria-label="Tom">${[0, 1, 2, 3, 4, 5].map(
            (tone) =>
              h`<button class="swatch-button" type="button" style="--tone:var(--sun-${tone})" aria-label="Tom ${tone + 1}" aria-pressed="${String(tone === 2)}"></button>`,
          )}</div>`,
      },
      {
        id: 'IconPicker',
        title: 'Escolher um desenho',
        use: 'Poucos desenhos, um só marcado. Tocar de novo desmarca. Cada um tem nome para o leitor de tela.',
        html: iconPicker({ label: 'Ícone da lista', icons: LIST_ICONS, selected: 'basket' }),
      },
      {
        id: 'Choice',
        title: 'Linha de escolher',
        use: 'Quando cada opção precisa de explicação. A linha inteira marca.',
        html: h`<div>${choice({
          type: 'radio',
          name: 'demo-account',
          value: 'day',
          title: 'Conta do dia a dia',
          note: h`Débito ou Pix, tem ${money(152010)}`,
          icon: 'bank',
          checked: true,
        })}${choice({
          type: 'radio',
          name: 'demo-account',
          value: 'card',
          title: 'Cartão final 0000',
          note: h`Crédito, fatura em ${money(64000)}`,
          icon: 'credit-card',
        })}</div>
        ${choice({ type: 'checkbox', name: 'demo-stay', value: '1', title: 'Manter conectado neste dispositivo', checked: true, slim: true })}`,
      },
      {
        id: 'Switch',
        title: 'Chave',
        use: 'Liga e desliga na hora, sem botão de salvar. O que depende da chave aparece logo embaixo.',
        html: h`<div>${switchRow({ title: 'Finanças', note: 'Contas, cartão e saldo', icon: 'pie-chart', checked: true })}
          ${switchRow({ title: 'Sou MEI', note: 'DAS, teto e declaração', icon: 'briefcase', checked: true, nested: true })}
          <div class="switch-extra">${chips(chip({ title: 'Teto do ano', selected: true }), chip({ title: 'DAS todo mês', selected: true }), chip({ title: 'Despesas' }))}
            <p>O DAS entra no seu dia quando vencer.</p></div>
          ${switchRow({ title: 'Diário', note: 'Como foi o seu dia', icon: 'chat-square-text' })}</div>`,
      },
      {
        id: 'Question',
        title: 'Uma coisa e o que fazer com ela',
        use: 'Fechar a semana, fechar o ano e conferir o extrato. A escolha mais provável já vem marcada, e à direita aparece o que ela causa.',
        html: h`<div>${[
          ['Enviar o relatório do mês', 'segunda', 0],
          ['Trocar a lâmpada', '', 1],
        ].map(
          ([title, note, selected]) =>
            h`<div class="question"><p><b>${title}</b>${note && h`<small>${note}</small>`}</p>
              ${chips(...['Esta semana', 'Sem data', 'Apagar'].map((name, index) => chip({ title: name, selected: index === selected })))}</div>`,
        )}</div>`,
      },
      {
        id: 'Option',
        title: 'Linha que abre',
        use: 'Mostra o valor atual e só abre a edição de quem foi tocado. Uma aberta por vez.',
        html: h`<div>${option({ title: 'Dia', value: 'Hoje', icon: 'calendar3', content: '' })}
          ${option({
            title: 'Hora',
            value: '18h',
            icon: 'clock',
            open: true,
            content: chips(
              chip({ title: 'Sem hora' }),
              chip({ title: 'Manhã' }),
              chip({ title: 'Tarde' }),
              pickerChip({ type: 'time', title: '18h', value: '18:00', selected: true }),
            ),
          })}
          ${option({ title: 'Repete', value: 'Toda terça', icon: 'arrow-repeat', content: '' })}
          ${optionLink({ title: 'Ver em Finanças', icon: 'pie-chart', href: '#financas' })}
          ${option({ title: 'Apagar', icon: 'trash3', danger: true })}</div>`,
      },
    ],
  },
  {
    title: 'Campos',
    pieces: [
      {
        id: 'Field',
        title: 'Campo',
        use: 'O nome fica em cima e nunca some. A dica vem embaixo. O erro diz o que fazer e mantém o que a pessoa digitou.',
        html: h`<div>${field('demo-name', 'Nome ou apelido', textInput('demo-name', { value: 'Marina' }))}
          ${emailField('demo-mail', { value: 'marina@', autocomplete: 'off', 'aria-invalid': 'true', 'aria-describedby': 'demo-mail-error' }, h`<p class="field-error" id="demo-mail-error" role="alert">Confira o e-mail. Ex.: nome@exemplo.com</p>`)}
          ${passwordField('demo-password', { value: 'uma frase curta', autocomplete: 'off', link: linkButton('Esqueci a senha'), after: h`<p class="form-text">Use 12 caracteres ou mais. Uma frase curta funciona bem.</p>` })}</div>
          <div class="field-pair">${field('demo-age', 'Idade', unit('demo-age', 'anos', { inputmode: 'numeric', value: 28 }))}
            ${field('demo-weight', 'Peso, se quiser', unit('demo-weight', 'kg', { inputmode: 'decimal' }))}</div>
          <div class="field-pair">${field('demo-total', 'Quanto você paga', h`<div class="unit-field is-prefix">${textInput('demo-total', { inputmode: 'numeric', value: '232,00' })}<span aria-hidden="true">R$</span></div>`)}</div>`,
      },
      {
        id: 'SearchField',
        title: 'Busca',
        use: 'Procura enquanto se escreve e destaca o pedaço encontrado.',
        html: h`<div class="search-field">${icon('search')}<input class="form-control" type="search" aria-label="Buscar"
          placeholder="Tarefa, gasto, lista ou ajuste" value="casa"></div>
          ${list([listRow({ title: h`Arrumar a <mark>casa</mark>`, note: 'Hoje, 18h', lead: duo('house-door'), data: { action: 'demo' } })])}`,
      },
      {
        id: 'AmountField',
        title: 'Valor',
        use: 'O dinheiro vem primeiro e bem grande. Quem escreve só digita os números, a vírgula entra sozinha. O menor serve para mudar o valor de uma conta.',
        html: h`<label class="amount-field"><span>R$</span><input inputmode="numeric" autocomplete="off" aria-label="Valor"
          placeholder="0,00" value="142,30"></label>
          <label class="amount-field is-small"><span>R$</span><input inputmode="numeric" autocomplete="off" aria-label="Valor da conta" placeholder="0,00"></label>`,
      },
      {
        id: 'CodeField',
        title: 'Código',
        use: 'Seis números num campo só, para o celular preencher sozinho.',
        html: codeField('demo-code', { autocomplete: 'off' }),
      },
      {
        id: 'Writing',
        title: 'Escrever solto',
        use: 'O nome de um item se edita no próprio título. O Diário é uma folha em branco. Nenhum dos dois tem caixa.',
        html: h`<textarea class="title-field" rows="1" aria-label="Nome">Arrumar a casa</textarea>
          <textarea class="journal-field" rows="3" aria-label="Escreva sobre o dia" placeholder="O que ficou de hoje…"></textarea>`,
      },
      {
        id: 'Capture',
        title: 'Barra de escrever',
        use: 'Fica embaixo em Hoje, Planejar e Hábitos. Antes de guardar, mostra o que entendeu.',
        frame: 'bar',
        html: h`<form class="capture" aria-label="Adicionar"><div class="capture-preview"><span>Sexta</span><span>17h30</span></div>
          <div class="capture-box"><input autocomplete="off" placeholder="Escreva o que precisa fazer"
            aria-label="Escreva o que precisa fazer" value="dentista sexta às 17h30"><button type="button" aria-label="Adicionar">${icon('plus-lg')}</button></div></form>`,
      },
    ],
  },
  {
    title: 'O caminho e as listas',
    pieces: [
      {
        id: 'Path',
        title: 'O caminho',
        use: 'Quando, ponto, o quê, no Calendário. O que é de outro dia vem pontilhado.',
        html: h`<ol class="path">
          <li class="path-item path-group is-done"><time></time><span class="check is-on">${icon('check-lg')}</span>
            <button type="button" aria-expanded="false">2 resolvidas${icon('chevron-down')}</button></li>
          <li class="path-item is-important"><time>14h</time>${check({ title: 'Consulta' })}
            ${pathText('Consulta', h`${icon('flag-fill', 'priority-flag')}Importante, até as 14h30`)}${duo('calendar3')}</li>
          <li class="path-item"><time>18h</time>${check({ title: 'Arrumar a casa', progress: 1 / 3 })}
            ${pathText('Arrumar a casa', '1 de 3 passos')}${duo('house-door')}</li>
          <li class="path-item path-label"><h2>Amanhã</h2></li>
          <li class="path-item path-next"><time>dia</time><span class="path-dot"></span>${pathText('Comprar o presente')}${duo('clipboard-check')}</li>
        </ol>`,
      },
      {
        id: 'PathNow',
        title: 'O que falta agora',
        use: 'Em Hoje, a primeira coisa que falta fica aberta, com os botões à vista. O resto do dia vem numa lista simples: marcar, o quê e quando.',
        html: h`<section class="path-now"><p class="bad">Atrasada desde ontem</p><h2>Enviar o relatório do mês</h2>
            <div class="actions">${button('Feito')}${button('Amanhã', 'light')}</div></section>
          <section class="block"><h2>Depois<button class="list-more" type="button" aria-expanded="false">2 resolvidas${icon('chevron-down')}</button></h2>
            <ol class="path is-list"><li class="path-item"><time>14h</time>${check({ title: 'Consulta' })}${pathText('Consulta', 'Até as 14h30')}</li>
              <li class="path-item"><time>18h</time>${check({ title: 'Arrumar a casa', progress: 1 / 3 })}${pathText('Arrumar a casa', '1 de 3 passos')}</li></ol></section>`,
      },
      {
        id: 'PathTransfer',
        title: 'De uma conta para outra',
        use: 'O mesmo caminho mostra de onde o dinheiro sai e onde entra.',
        html: h`<ol class="path is-transfer">${[
          ['Sai de', 'Conta do dia a dia', 152010],
          ['Entra em', 'Reserva', 40000],
        ].map(
          ([when, account, cents]) => h`<li class="path-item"><time>${when}</time><i class="path-dot"></i>
            <button class="path-text" type="button" aria-expanded="false"><b>${account}</b><small>Tem ${money(Number(cents))}</small></button>${icon('chevron-down')}</li>`,
        )}</ol>`,
      },
      {
        id: 'PathHistory',
        title: 'Histórico',
        use: 'Novidades antigas, da mais nova para a mais velha.',
        html: h`<ol class="path is-history">${[
          ['22 dez', 'Lembretes no celular', 'Um aviso antes de uma conta vencer e dos hábitos do dia.'],
          ['18 dez', 'Convidar alguém', 'Mande o aurora para quem pode gostar.'],
        ].map(
          ([when, title, note]) =>
            h`<li class="path-item"><time>${when}</time><i class="path-dot"></i>${pathText(title, note)}</li>`,
        )}</ol>`,
      },
      {
        id: 'List',
        title: 'Lista',
        use: 'Uma linha fina separa os itens. Com seta, a linha toda abre. Com botão, só o botão age.',
        html: h`${block(
          'Contas',
          list([
            listRow({
              title: 'Conta do dia a dia',
              note: 'Pessoa física',
              lead: duo('bank'),
              trail: money(152010),
              href: '#conta',
            }),
            listRow({
              title: 'Reserva',
              note: h`de ${money(200000)}`,
              lead: duo('piggy-bank'),
              trail: small('Guardar'),
            }),
            listRow({ title: 'Lembretes', note: 'Desligados', lead: duo('bell'), href: '#lembretes' }),
          ]),
          money(192010),
        )}${block(
          'Últimos lançamentos',
          list([
            listRow({
              date: 'ontem',
              title: 'Mercado',
              note: 'Alimentação, no cartão',
              trail: money(8640),
              data: { action: 'demo' },
            }),
            listRow({
              date: '20 dez',
              title: 'Freela do site',
              note: 'Caiu na conta',
              trail: money(50000, '+ '),
              data: { action: 'demo' },
            }),
          ]),
        )}`,
      },
      {
        id: 'Notes',
        title: 'Lista de leitura',
        use: 'O que a tela precisa explicar: um aviso do Ciclo, com o ícone no alto, ou o que some ao apagar a conta.',
        html: h`<ul class="list"><li class="list-row is-top">${duo('info-circle')}<span><b>2 dias depois da data estimada</b><small>Ainda está dentro da variação dos seus ciclos, até 31 dias.</small></span></li></ul>
          <ul class="icon-list">${[
            ['person', 'Seu nome, e-mail e foto'],
            ['clipboard-check', 'Tudo o que você registrou'],
            ['people', 'As listas que você compartilhou'],
          ].map(([drawing, text]) => h`<li>${duo(drawing)}${text}</li>`)}</ul>`,
      },
      {
        id: 'Checklist',
        title: 'Lista de itens',
        use: 'Listas de compras e de coisas para levar. Item marcado apaga um pouco, mas não some.',
        html: h`<ul class="list">${[
          ['Café', true],
          ['Ovos', true],
          ['Arroz', false],
          ['Banana', false],
        ].map(
          ([title, done]) =>
            h`<li class="list-row is-compact ${done && 'is-done'}">${check({ title: String(title), done: Boolean(done) })}<b>${title}</b></li>`,
        )}</ul>`,
      },
      {
        id: 'AccountCard',
        title: 'A conta no alto',
        use: 'Na tela de uma conta: saldo, o mês e as quatro ações.',
        html: accountCard({ name: 'Conta corrente', balance: 184250, month: 'dez', inCents: 320000, outCents: 135750 }),
      },
      {
        id: 'YearGrid',
        title: 'O ano numa tela',
        use: 'No Ano, embaixo das metas. O sol diz como foi o mês. Um ponto por coisa marcada, cheio quando cumprida. Tocar no mês mostra o que há nele.',
        html: h`${yearGrid(
          MONTHS.map((name, index) => ({
            name,
            value: index + 1,
            isNow: index === 11,
            share: index < 8 ? null : (index - 7) / 4,
            dots:
              index % 3 === 0
                ? [
                    { color: 'var(--c-green)', done: true },
                    { color: 'var(--c-blue)', done: false },
                  ]
                : [],
          })),
          12,
        )}${goalRow({ title: 'Ler 12 livros', note: '9 de 12 livros', share: 0.75, color: 'var(--c-green)', icon: 'book' })}`,
      },
      {
        id: 'SelectRow',
        title: 'Lista suspensa',
        use: 'Uma escolha entre várias, com o desenho do que está marcado ao lado.',
        html: selectRow({
          label: 'Categoria',
          selected: 'Alimentação',
          options: [
            ['Alimentação', 'Alimentação'],
            ['Moradia', 'Moradia'],
          ],
          lead: duo('basket'),
        }),
      },
      {
        id: 'ColorPicker',
        title: 'Cor da categoria',
        use: 'As cores prontas e, no fim, a criada no seletor do aparelho.',
        html: colorPicker({ colors: CATEGORY_COLORS, selected: CATEGORY_COLORS[0][0] }),
      },
      {
        id: 'BankLogo',
        title: 'Logo do banco',
        use: 'Só para dizer de qual banco é a conta, ao lado do nome. A marca é do banco: não muda de cor nem de forma.',
        html: h`<div class="chips">${Object.entries(BANKS).map(([bank, { name }]) => bankLogo(bank, name))}</div>`,
      },
      {
        id: 'BankCard',
        title: 'Cartão de um banco',
        use: 'Com o banco escolhido, ou escrito no nome, o cartão ganha a cor e o logo dele.',
        html: bankCard({
          bank: BANKS.nubank,
          logo: bankLogo('nubank'),
          title: 'Nubank',
          label: 'Fatura até agora',
          cents: 13480,
          note: 'vence em 5 de janeiro',
        }),
      },
      {
        id: 'ListItemRows',
        title: 'Item de lista',
        use: 'Numa lista sua. O círculo marca, o nome abre o dia e o ícone, e a alça muda a ordem.',
        html: list([
          listItemRow({
            id: 'demo-book',
            title: 'Auto da Compadecida',
            icon: 'book',
            when: '5 jan',
            movable: true,
            done: false,
          }),
          listItemRow({ id: 'demo-gift', title: 'Presente da mãe', done: true }),
        ]),
      },
      {
        id: 'EditRows',
        title: 'Itens para editar',
        use: 'Dentro de uma lista. A alça muda a ordem, com o dedo, o mouse ou as setas do teclado. O X manda o item para a lixeira.',
        html: h`<ul class="edit-rows">${['Café', 'Ovos', 'Arroz'].map(
          (title, index) => h`<li class="edit-row"><button class="icon-button is-quiet grip" type="button"
            aria-label="Mover ${title}">${icon('grip-vertical')}</button>${textInput(`demo-item-${index}`, {
              value: title,
              'aria-label': `Item ${index + 1}`,
            })}${iconButton({ title: `Tirar ${title}`, icon: 'x-lg' })}</li>`,
        )}</ul>`,
      },
      {
        id: 'Disclosure',
        title: 'Texto que abre',
        use: 'Termos e privacidade abrem no toque. As perguntas do site usam a letra maior.',
        html: h`<div><details class="disclosure" open><summary>Quem cuida dos seus dados${icon('chevron-down')}</summary>
          <div class="disclosure-body"><p>O aurora é mantido por uma pessoa e não vende nem cede dados.</p></div></details>
          <details class="disclosure"><summary>Como apagar tudo${icon('chevron-down')}</summary><div class="disclosure-body"><p>Em Ajustes, Perfil, Apagar conta.</p></div></details></div>`,
      },
      {
        id: 'Summary',
        title: 'Resumo e tabela',
        use: 'Pares de nome e valor no fim de uma conta ou no resumo para a consulta.',
        html: h`<ul class="summary-list"><li><span>Total da fatura</span><b>${money(64000)}</b></li>
          <li><span>Em 3 vezes</span><b>3 de ${money(23160)}</b></li><li class="is-bad"><span>Você paga a mais</span><b>${money(5480)}</b></li></ul>
          <table class="data-table"><thead><tr><th scope="col">Início</th><th scope="col">Período</th><th scope="col">Ciclo</th></tr></thead>
            <tbody><tr><td>5 nov</td><td>5 dias</td><td>28 dias</td></tr><tr><td>8 out</td><td>4 dias</td><td>28 dias</td></tr></tbody></table>`,
      },
    ],
  },
  {
    title: 'Dinheiro',
    pieces: [
      {
        id: 'Amount',
        title: 'Número principal',
        use: 'A resposta da tela, uma só. A barra embaixo mostra de onde ela vem.',
        html: h`<div class="demo-figure"><p class="amount-label">Sobra este mês${iconButton({ title: 'Esconder valores', icon: 'eye', quiet: true })}</p>
          ${amount(128010)}${shareBar('Saiu 70% do que entrou', [
            { value: 70, tone: 1 },
            { value: 30, tone: null },
          ])}<div class="figure-pair"><div><small>Saiu</small><b>${money(291990)}</b></div><div><small>Entrou</small><b>${money(420000)}</b></div></div></div>`,
      },
      {
        id: 'Categories',
        title: 'Para onde foi',
        use: 'O desenho e a barra na cor da categoria. O nome, o valor e a porcentagem vêm sempre juntos: a cor sozinha não informa nada.',
        html: h`<div class="demo-figure">${[
          { title: 'Moradia', icon: 'house-door', cents: 145000, percent: 50, tone: 'var(--c-purple)' },
          {
            title: 'Alimentação',
            icon: 'basket',
            cents: 78040,
            percent: 27,
            tone: 'var(--c-pink)',
            note: h`cabem ${money(11960)}`,
          },
          {
            title: 'Transporte',
            icon: 'car-front',
            cents: 21000,
            percent: 7,
            tone: 'var(--c-red)',
            note: h`<span class="bad">passou ${money(1000)}</span>`,
          },
        ].map((row) => categoryRow({ ...row, data: { action: 'demo' } }))}</div>`,
      },
      {
        id: 'ColumnChart',
        title: 'Coluna',
        use: 'Compara os últimos meses. Tocar numa coluna mostra aquele mês.',
        html: columnChart(
          [
            ['jul', 268000],
            ['ago', 291000],
            ['set', 254000],
            ['out', 312000],
            ['nov', 276000],
            ['dez', 291990],
          ].map(([name, value]) => ({
            name: String(name),
            value: Number(value),
            label: `${name}, saiu ${brl(Number(value))}`,
            selected: name === 'dez',
            data: { action: 'demo' },
          })),
        ),
      },
      {
        id: 'BarRow',
        title: 'Barras deitadas',
        use: 'Poucas linhas para comparar, com o valor no fim. No histórico do ciclo, a parte escura é o período.',
        html: h`<div>${[
          ['jan', 100, 23380],
          ['fev', 100, 23380],
          ['mar', 62, 14390],
        ].map(
          ([name, share, cents]) =>
            h`<div class="bar-row"><small>${name}</small><i style="--share:${share}%"></i>${money(Number(cents))}</div>`,
        )}</div>
          <div>${[
            ['dez', 69, 25, 'dia 20', true],
            ['nov', 97, 18, '28 dias', false],
          ].map(
            ([
              name,
              share,
              period,
              text,
              open,
            ]) => h`<button class="bar-row is-cycle ${open && 'is-open'}" type="button"><small>${name}</small>
              <i style="--share:${share}%;--period:${period}%"></i><b>${text}</b></button>`,
          )}</div>`,
      },
      {
        id: 'BankCard',
        title: 'Cartão',
        use: 'Só para o cartão de crédito. É igual no claro e no escuro, como o de verdade.',
        html: h`<a href="#fatura" aria-label="Abrir a fatura do cartão">${bankCard({
          title: 'Cartão do dia a dia',
          label: 'Fatura até agora',
          cents: 64000,
          note: 'vence em 28 de dezembro',
        })}</a><h3>Baixo, com o nome no título de cima</h3>${bankCard({
          label: 'Fatura até agora',
          cents: 64000,
          note: 'vence em 28 de dezembro',
        })}<div class="legend">${swatchLabel('var(--sun-0)', h`Esta fatura ${money(64000)}`)}${swatchLabel('var(--sun-3)', h`Parcelas ${money(118700)}`)}${swatchLabel('var(--sun-off)', h`Livre ${money(117300)}`)}</div>`,
      },
    ],
  },
  {
    title: 'Dias, hábitos e ciclo',
    pieces: [
      {
        id: 'Calendar',
        title: 'Calendário',
        use: 'Quanto mais escuro o dia, mais foi resolvido. Dia que ainda não veio ganha um ponto se tiver algo marcado. Feriado tem cor própria e o nome embaixo do mês.',
        html: monthGrid({
          month: '2026-12',
          today: '2026-12-22',
          selected: '2026-12-24',
          dayOf(day) {
            const number = Number(day.slice(8));
            const share = DECEMBER[number - 1];
            if (share !== undefined) return { share, note: dayState(share) };
            const holiday = number === 25 && 'Natal';
            return PLANNED.has(day.slice(8))
              ? { share: 0, note: '1 coisa marcada', holiday }
              : { share: null, holiday };
          },
        }),
      },
      {
        id: 'CalendarNames',
        title: 'Calendário com nomes',
        use: 'Na tela larga, cada dia mostra até três coisas, e a tarefa pode ser arrastada para outro dia. Em tela menor, é o mesmo mês de sempre.',
        html: monthGrid({
          month: '2026-12',
          today: '2026-12-22',
          selected: '2026-12-22',
          dayOf: (day) => ({ share: DAY_NAMES[day.slice(8)] ? 0 : null, names: DAY_NAMES[day.slice(8)] || [] }),
        }),
      },
      {
        id: 'WeekSuns',
        title: 'Semana e meses',
        use: 'O mesmo sol pequeno em qualquer período. Onde dá para corrigir o passado, cada sol é um botão.',
        html: h`<ol class="week-suns">${WEEKDAYS.map((day, index) => h`<li class="${index === 1 && 'is-today'}">${sun(4, [3, 2][index] || 0)}<small><span aria-hidden="true">${day[0].toUpperCase()}</span><span class="visually-hidden">${day}</span></small></li>`)}</ol>
          <div class="month-suns is-checkable">${MONTHS.map(
            (name, index) => h`<button class="${index === 11 && 'is-pending'}" type="button" role="checkbox"
              aria-checked="${String(index < 11)}" aria-label="DAS de ${name}">${markSun(index < 11 ? 1 : 0)}<small>${name}</small></button>`,
          )}</div>`,
      },
      {
        id: 'Habit',
        title: 'Hábito',
        use: 'Um cartão na cor do hábito, com o botão de hoje e os últimos sete dias. Esquecer um dia não zera nada. Dentro do hábito aparecem quatro semanas.',
        html: h`<div>${[
          ['droplet', 'Beber água', '1.250 de 2.000 ml', [1, 0.75, 1, 1, 0.5, 1, 5 / 8], 7],
          ['moon-stars', 'Dormir antes das 23h', '4 de 7', [1, 0, 1, 1, 0, 1, 0], 0],
        ].map(
          ([drawing, title, note, days, hue]) =>
            h`<section class="habit">${habitCard({
              color: CATEGORY_COLORS[hue][0],
              head: h`<button class="habit-head" type="button">${duo(drawing)}<span><b>${title}</b><small>${note}</small></span></button>`,
              days: habitDays(title, days).map((day, index) => ({ ...day, initial: index === 6 ? 'hoje' : 'S' })),
            })}</section>`,
        )}</div>
          ${habitMonth(
            'Últimas quatro semanas',
            WEEKDAYS.map((day) => ({ initial: day[0].toUpperCase() })),
            LAST_WEEKS.map((share, index) => ({ share, label: `Há ${27 - index} dias` })),
          )}`,
      },
      {
        id: 'Stepper',
        title: 'Somar de um em um',
        use: 'Dentro de uma meta com quantidade. O número muda na hora, e o sol acima dele também.',
        html: h`<div class="stepper">${iconButton({ title: 'Menos um', icon: 'dash-lg' })}<b>9 de 12 livros</b>
          ${iconButton({ title: 'Mais um', icon: 'plus-lg' })}</div>`,
      },
      {
        id: 'Goal',
        title: 'Meta e objetivo',
        use: 'O que se promete no ano e o dinheiro que se junta. O sol cresce junto.',
        html: h`<div>${goalRow({
          title: 'Ler 12 livros',
          note: '9 de 12 livros',
          share: 0.75,
          data: { action: 'demo' },
          action: iconButton({ title: 'Mais um em Ler 12 livros', icon: 'plus-lg' }),
        })}${goalRow({ title: 'Reserva', note: 'R$ 400 de 2.000', share: 0.2, data: { action: 'demo' }, action: small('Guardar') })}</div>`,
      },
      {
        id: 'MoodPicker',
        title: 'Como foi o dia',
        use: 'Cinco sóis em vez de carinhas. A palavra embaixo é que diz o que significa.',
        html: moodPicker(
          ['Difícil', 'Puxado', 'Normal', 'Bom', 'Ótimo'].map((title, index) => ({ value: index + 1, title })),
          4,
          'demo',
        ),
      },
      {
        id: 'DayCard',
        title: 'O dia escolhido no Diário',
        use: 'Embaixo do mês: o humor, o texto e o botão que abre a página.',
        html: dayCard({
          title: 'Domingo, 27 · bom',
          mood: 4,
          text: 'Dia comprido.\nMas bom.',
          data: { action: 'demo' },
        }),
      },
      {
        id: 'MoodMonth',
        title: 'O mês do Diário',
        use: 'O sol do humor em cima do dia. Dia sem página fica só com o número, e tocar nele começa uma.',
        html: moodMonth({
          label: 'Exemplo de mês',
          letters: ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'],
          blanks: 1,
          days: [4, 0, 2, 5, 0, 3, 4, 0, 1, 5, 4, 0].map((mood, index) => ({
            day: String(index + 1),
            number: index + 1,
            hasPage: mood > 0,
            mood: mood || null,
            label: `Dia ${index + 1}`,
            isToday: index === 11,
            opens: index < 11,
          })),
        }),
      },
      {
        id: 'MoodWeek',
        title: 'A semana do Diário',
        use: 'Os últimos sete dias, com hoje na ponta. O sol é maior e fica apagado no dia sem página.',
        html: moodMonth({
          label: 'Exemplo de semana',
          letters: ['Q', 'S', 'S', 'D', 'S', 'T', 'hoje'],
          blanks: 0,
          isWeek: true,
          selected: '29',
          days: [2, 0, 0, 3, 0, 5, 0].map((mood, index) => ({
            day: String(index + 24),
            number: index + 24,
            hasPage: mood > 0,
            mood: mood || null,
            label: `Dia ${index + 24}`,
            isToday: index === 6,
            opens: true,
          })),
        }),
      },
      {
        id: 'Memory',
        title: 'Lembrança do Diário',
        use: 'A página deste mesmo dia, há um ano ou há um mês. Dia difícil, puxado ou sem humor nunca volta, e dá para esconder.',
        html: memoryPage({
          title: 'Há um mês',
          text: 'Primeira aula de cerâmica. Saiu uma tigela torta, e eu adorei.',
          note: '27 de novembro, ótimo',
          day: 'demo',
        }),
      },
      {
        id: 'CycleArc',
        title: 'Arco do ciclo',
        use: 'Um risco por dia. Nunca some da legenda, e a tela sempre diz que é estimativa.',
        html: h`<div class="cycle-head"><button class="btn btn-link" type="button">Meu ciclo${icon('chevron-down')}</button>${iconButton({ title: 'Esconder o Ciclo', icon: 'eye', quiet: true })}</div>
          <div class="cycle-arc">${cycleArc({ day: 20, length: 28, period: 5, fertile: [9, 14] })}
          <div><small>Próximo período</small><b>em 9 dias</b></div></div>
          <div class="legend is-ticks">${swatchLabel('var(--sun-0)', 'Período')}${swatchLabel('var(--sun-3)', 'Janela fértil')}${swatchLabel('var(--ink)', 'Hoje, dia 20', 'is-now')}</div>`,
      },
      {
        id: 'CycleFigure',
        title: 'Gravidez e menopausa',
        use: 'O número no lugar do arco. Na gravidez, o sol cresce com as semanas. Na menopausa, as colunas contam as ondas de calor da semana.',
        html: h`<div class="demo-cycle">${sun(10, 6)}<p class="muted">2º trimestre</p><b class="cycle-figure">24 semanas</b></div>
          <div class="column-chart is-short" role="img" aria-label="Ondas de calor nos últimos 7 dias: 1, 2, 0, 1, 3, 1 e 2 hoje">${[
            1, 2, 0, 1, 3, 1, 2,
          ].map(
            (count, index) =>
              h`<div class="${index === 6 && 'is-current'}"><i style="--height:${count ? count * 21 + 6 : 3}px"></i>${index === 6 ? 'hoje' : WEEKDAYS[(index + 2) % 7][0].toUpperCase()}</div>`,
          )}</div>`,
      },
    ],
  },
  {
    title: 'Navegação',
    pieces: [
      {
        id: 'Topbar',
        title: 'Topo e lateral',
        use: 'No computador, a lateral: marca e "+" no alto, buscar, as áreas com as páginas da que está aberta e, embaixo, Novidades e a conta. No celular, o topo: marca, buscar, Novidades e a letra da conta. O ponto avisa de novidade.',
        frame: 'wide',
        html: h`<header class="topbar demo-topbar"><a class="word" href="#hoje">${logo()}</a>
          <button class="tab-add" type="button" aria-label="Adicionar">${lineIcon('plus')}</button>
          <a class="top-link" href="#buscar" aria-label="Buscar">${lineIcon('search')}<span>Buscar</span></a>
          ${menuExample('Exemplo da lateral', 'Finanças')}
          <a class="top-link top-news" href="#novidades" aria-label="Novidades, tem novidade">${lineIcon('party-popper')}<span>Novidades</span><i class="new-dot"></i></a>
          <div class="dropdown"><button class="account-open" type="button" aria-label="Sua conta"><span class="avatar">M</span><span class="account-name" aria-hidden="true">Marina</span></button></div></header>`,
      },
      {
        id: 'Menu',
        title: 'Menu',
        use: 'As áreas. No celular, flutua embaixo; no computador, fica na lateral. Só aparecem as áreas ligadas.',
        frame: 'wide',
        html: menuExample('Exemplo de menu', 'Hoje'),
      },
      {
        id: 'AccountMenu',
        title: 'Conta',
        use: 'Abre pela letra do nome. Perfil, Ajustes e sair.',
        frame: 'float',
        html: h`<div class="dropdown-menu account-menu show"><div class="account-who"><span class="avatar" aria-hidden="true">M</span>
          <div><b>Marina</b><small>nome@exemplo.com</small></div></div>
          <a class="dropdown-item" href="#perfil">${duo('person')}Perfil</a><a class="dropdown-item" href="#ajustes">${duo('gear')}Ajustes</a>
          <hr class="dropdown-divider"><button class="dropdown-item" type="button">${duo('door-open')}Sair da conta</button></div>`,
      },
      {
        id: 'PageHead',
        title: 'Começo da tela',
        use: 'Em Hoje, o título responde quanto falta. Nas outras, o nome da página é o título, com o período e a ajuda à direita. No celular, as páginas da área ficam num menu pequeno, e o período vai embaixo. Fora do período de agora, um botão antes das setas volta para ele. Tela de dentro começa pela volta.',
        html: h`<header class="page-head"><div><p>Terça, 22 de dezembro</p><h1>Faltam <br>7 coisas</h1></div>${sky('manha', 9, 2)}</header><p class="hello">Bom dia, Marina. Dá para resolver uma coisa antes das 14h.</p>
          <div class="area-head">${pageTitles('Finanças', [
            { title: 'Mês', href: '#mes', selected: true },
            { title: 'Gastos', href: '#gastos' },
            { title: 'Contas', href: '#contas' },
            { title: 'Planos', href: '#planos' },
          ])}<div class="area-period">${periodNav({ title: 'Dezembro', previous: { action: 'month' }, next: null })}</div></div>
          <div class="block-head"><h2>Fevereiro de 2027</h2>${periodNav({
            title: '',
            previous: { action: 'month' },
            next: { action: 'month' },
            back: { title: 'Hoje', data: { action: 'back-to-today' }, isHere: false },
          })}</div>
          <div>${backLink({ title: 'Ajustes', href: '#ajustes' })}<h1>Perfil</h1></div>`,
      },
      {
        id: 'KeyHint',
        title: 'Tecla de atalho',
        use: 'Mostra o atalho junto do que ele abre. Só aparece no computador.',
        html: h`<p class="key-hint">Para buscar, aperte <kbd>/</kbd> ou <kbd>Ctrl K</kbd></p>`,
      },
      {
        id: 'Columns',
        title: 'Coluna',
        use: 'Uma coluna só, no meio do que sobra ao lado do menu: primeiro a resposta da tela, depois a lista do que fazer ou ver. O mês, as listas abertas e a tabela de lançamentos usam a largura toda.',
        html: h`<div class="answer-columns"><div class="month-summary"><p class="amount-label">Sobra este mês</p>${amount(250270)}</div>
          <div>${block('Falta resolver', list([listRow({ date: '5 jan', title: 'Aluguel', trail: money(145000) }), listRow({ date: '5 jan', title: 'Salário', trail: money(420000) })]), '2 coisas')}</div></div>`,
      },
      {
        id: 'Profile',
        title: 'Perfil',
        use: 'A letra do nome aparece enquanto não houver foto.',
        html: h`<div class="profile-head"><span class="avatar is-large" aria-hidden="true">M</span>${button('Trocar foto', 'light')}</div>`,
      },
    ],
  },
  {
    title: 'Avisos e telas',
    pieces: [
      {
        id: 'Toast',
        title: 'Aviso',
        use: 'Diz o que aconteceu e deixa desfazer. Some sozinho em cinco segundos, ou fica até fechar para quem pediu.',
        frame: 'float',
        html: h`<div class="toast show" role="status"><div><span>Internet paga</span><button class="btn btn-link" type="button">Desfazer</button></div></div>`,
      },
      {
        id: 'StatusBar',
        title: 'Sem internet e erro ao salvar',
        use: 'Fica no topo enquanto o problema durar. Diz o que acontece com o que foi feito.',
        frame: 'wide',
        html: h`${statusBar({ icon: 'wifi-off', text: 'Sem internet. O que você mudar é salvo quando ela voltar.' })}
          ${statusBar({ icon: 'exclamation-circle', text: '2 mudanças sem salvar. Não feche o aurora.', retry: true })}`,
      },
      {
        id: 'PullNotice',
        title: 'Puxar para atualizar',
        use: 'Aparece em cima da tela enquanto o dedo puxa. O sol acende uma faixa de cada vez e, cheio, é só soltar.',
        frame: 'wide',
        html: h`${pullNotice({ text: 'Puxe para atualizar', share: 0.5 })}
          ${pullNotice({ text: 'Solte para atualizar', share: 1 })}`,
      },
      {
        id: 'EmptyState',
        title: 'Tela vazia',
        use: 'Diz o que vai aparecer ali e já oferece o primeiro passo. Diário, Listas e Hábitos têm desenho; as outras, um ícone.',
        html: emptyState({
          drawing: DRAWINGS.habits,
          title: 'Comece com um só',
          text: 'É mais fácil manter um do que cinco. Escolha um ou escreva o seu aqui embaixo.',
          actions: ['Beber água', 'Ler 10 minutos à noite', 'Caminhar de manhã'].map(small),
        }),
      },
      {
        id: 'Solved',
        title: 'Dia resolvido',
        use: 'O único momento de festa. O sol acende faixa por faixa e abre os raios. A frase muda com a hora.',
        html: h`<div class="solved">${sky('tarde', 7, 7)}<h1>Dia resolvido</h1><p>A tarde ficou livre, Marina. Aproveite.</p></div>`,
      },
      {
        id: 'Sheet',
        title: 'Folha',
        use: 'Sobe de baixo no celular e flutua no computador. O botão que resolve fica sempre à vista, com o teclado aberto também.',
        frame: 'sheet',
        html: h`<div class="offcanvas offcanvas-bottom sheet show"><div class="sheet-body">
          <div class="sheet-head">${segmented('O que aconteceu', [{ title: 'Gastei', selected: true }, { title: 'Recebi' }, { title: 'Transferi' }])}${close()}</div>
          <label class="amount-field"><span>R$</span><input inputmode="numeric" aria-label="Valor" placeholder="0,00"></label>
          <input class="form-control" aria-label="O que foi" placeholder="O que foi? Ex.: farmácia">
          <p class="group-label">Quando</p>${chips(chip({ title: 'Hoje', selected: true }), chip({ title: 'Ontem' }), pickerChip({ type: 'date', title: 'Outro dia' }))}
          <div class="sheet-foot">${button('Lançar', 'primary', 'btn-lg btn-block')}</div></div></div>`,
      },
      {
        id: 'SheetQuestion',
        title: 'Pergunta antes de perder algo',
        use: 'Só quando não dá para desfazer. O botão principal é o que não perde nada.',
        frame: 'sheet',
        html: h`<div class="offcanvas offcanvas-bottom sheet show"><div class="sheet-body">
          <div class="sheet-head">Sair da conta${close()}</div><h2>Falta salvar 1 mudança</h2>
          <p class="lead">Ela está só neste aparelho. Se você sair agora, não dá para recuperar.</p>
          <div class="sheet-options">${button('Ficar na conta', 'primary', 'btn-lg btn-block')}${button('Sair e perder', 'light', 'btn-lg btn-block')}</div></div></div>`,
      },
      {
        id: 'Loading',
        title: 'Abrindo',
        use: 'O mesmo desenho de Hoje, com o sol apagado. Quando a conta chega, só o conteúdo muda.',
        html: h`<header class="page-head"><div><p>Terça, 22 de dezembro</p><h1>Abrindo<br>o seu dia</h1></div>${sky('manha', 7, 0)}</header>`,
      },
      {
        id: 'Steps',
        title: 'Passo a passo',
        use: 'Uma pergunta por tela: primeiro acesso, fechar a semana, trazer extrato e apagar a conta. O sol mostra em que passo está.',
        frame: 'screen',
        html: h`<div class="split steps"><form><div class="steps-top"><a class="icon-button" href="#voltar" aria-label="Voltar">${icon('arrow-left')}</a>
          ${iconButton({ title: 'Acessibilidade', icon: 'universal-access' })}</div>
          <header class="page-head"><div><p>Passo 2 de 4</p><h1>O que sobrou<br>da semana</h1></div>${sun(4, 2)}</header>
          <fieldset><legend class="group-label">Comprar o presente</legend><div class="chips">${[
            'Esta semana',
            'Sem data',
            'Apagar',
          ].map(
            (title, index) =>
              h`<button class="btn chip" type="button" aria-pressed="${index === 0}">${icon('check-lg', 'is-mark')}${title}</button>`,
          )}</div></fieldset>
          <div class="steps-foot">${button('Continuar', 'primary', 'btn-lg btn-block')}</div></form><div class="split-sun" aria-hidden="true">${sun(4, 2)}</div></div>`,
      },
      {
        id: 'Auth',
        title: 'Entrar',
        use: 'Entrar, criar conta, código e senha nova usam o mesmo desenho: o formulário de um lado e o sol nascendo do outro.',
        frame: 'screen',
        html: h`<div class="split auth">${iconButton({ title: 'Acessibilidade', icon: 'universal-access' })}<form>
          <span class="word">${logo()}</span><h1>Entre no seu dia.</h1>
          ${segmented('Acesso', [
            { title: 'Entrar', href: '#entrar', selected: true },
            { title: 'Criar conta', href: '#criar' },
          ])}
          ${emailField('demo-login', { autocomplete: 'off' })}
          ${passwordField('demo-secret', { autocomplete: 'off', link: linkButton('Esqueci a senha') })}
          ${choice({ type: 'checkbox', name: 'demo-remember', value: '1', title: 'Manter conectado neste dispositivo', checked: true, slim: true })}
          ${button('Entrar', 'primary', 'btn-lg btn-block')}
          <button class="btn btn-light btn-lg btn-block" type="button">${icon('envelope')}Entrar com código</button>
          <div class="divider">ou continue com</div>${otherAccounts()}</form>${risingSun()}</div>`,
      },
      {
        id: 'MoonStrip',
        title: 'Fases da lua',
        use: 'Embaixo do mês, só para quem ligou.',
        html: moonStrip([
          { day: '2026-12-08', phase: 0 },
          { day: '2026-12-17', phase: 1 },
          { day: '2026-12-23', phase: 2 },
          { day: '2026-12-30', phase: 3 },
        ]),
      },
      {
        id: 'NewsItem',
        title: 'Caminho das novidades',
        use: 'Uma data por dia. A mais nova abre com o sol.',
        html: newsPath(
          [
            { title: 'Ícone nas listas', description: 'Escolha um ao criar a lista.' },
            { title: 'Ano separado por mês', description: 'Escolha o mês na meta.' },
          ],
          true,
        ),
      },
      {
        id: 'NewsHero',
        title: 'Novidade principal',
        use: 'Uma por versão, no topo de Novidades. As outras viram lista.',
        html: h`<section class="news-hero"><div><p class="muted">22 de dezembro</p><h2>O dia virou um caminho</h2>
          <p class="lead">O que precisa de você fica numa linha só. Cada coisa resolvida acende uma faixa do sol.</p>${button('Ver o meu dia', 'primary', 'btn-lg')}</div>${sun(7, 7)}</section>`,
      },
    ],
  },
];

export const groups = GROUPS;
