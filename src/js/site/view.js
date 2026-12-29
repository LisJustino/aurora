// A página inicial e o que as páginas de texto têm em comum. O build monta tudo antes de a página abrir.
import { duo, icon, iconSheet } from '../ui/icons.js';
import { amount, shareBar } from '../ui/figures.js';
import { logo, markSun, RISING_COLORS, sun } from '../ui/sun.js';
import { h } from '../utils/dom.js';
import { demoDay, demoView } from './demo.js';

const SIGN_UP = '/criar-conta';
const EMAIL = 'contato@aurora-rotinas.com.br';

const DAY_PARTS = [
  ['11h', 'clipboard-check', 'Tarefa', 'Escreva do seu jeito: “enviar o relatório amanhã às 11h”.'],
  ['14h', 'calendar3', 'Compromisso', 'Vem da sua Agenda Google e entra na hora certa.'],
  ['hoje', 'file-earmark-text', 'Conta', 'Aparece no dia do vencimento, com o valor. Você só marca que pagou.'],
  ['noite', 'heart', 'Hábito', 'Só os de hoje, no momento que você escolheu.'],
];

const QUESTIONS = [
  ['Quanto custa?', 'Nada. O aurora é gratuito e sem anúncios.'],
  ['Preciso cadastrar tudo antes de usar?', 'Não. Escreva uma coisa que precisa fazer hoje e o seu dia já começa.'],
  ['Funciona no celular e no computador?', 'Sim. A conta é a mesma e tudo aparece nos dois.'],
  [
    'Consigo levar meus dados embora?',
    'Sim. Em Ajustes, você baixa tudo quando quiser. Também dá para apagar a conta com tudo o que há nela.',
  ],
  [
    'Meus dados ficam onde?',
    'Na sua conta, em servidor protegido, iguais no celular e no computador. Sem anúncios e sem venda de dados. Ciclo e Diário são áreas privadas: só você acessa.',
  ],
  [
    'O Ciclo pode ser usado para evitar gravidez?',
    'Não. As previsões são estimativas para você acompanhar o seu corpo, nunca método contraceptivo.',
  ],
  [
    'O Ciclo é preciso?',
    'Ele ajuda a conhecer o seu ritmo, mas não é preciso como um exame. São estimativas feitas com o que você registra.',
  ],
];

const WEEKS = [
  [1, 1, 0.5, 1, 1, 0.5, 1],
  [1, 0.5, 1, 1, 0.5, 1, 1],
  [1, 0.5, 0, 0, 0, 0, 0],
];
const HABITS = [
  ['Ler no Kindle', [1, 1, 1, 1, 1, 1, 1]],
  ['Dormir antes das 23h', [1, 0, 1, 1, 0, 1, 1]],
];

const suns = (shares) => h`<div class="week-suns">${shares.map((share) => h`<span>${markSun(share)}</span>`)}</div>`;
const horizon = () => sun(8, 8, { colors: RISING_COLORS });

const areas = () => [
  ['Planejar', 'O mês, as listas e o ano. Você vê quanto de cada dia resolveu.', h`${WEEKS.map(suns)}`],
  [
    'Finanças',
    'Quanto sobra, o que falta pagar e para onde o dinheiro foi.',
    h`<small>Sobra este mês</small>${amount(184230)}${shareBar('Exemplo de gastos por categoria', [
      { value: 48, tone: 1 },
      { value: 26, tone: 2 },
      { value: 16, tone: 3 },
      { value: 10, tone: 5 },
    ])}`,
  ],
  [
    'Cuidados',
    'Hábitos, diário e ciclo, com calma e sem cobrança.',
    h`${HABITS.map(([name, shares]) => h`<b>${name}</b>${suns(shares)}`)}`,
  ],
];

const accessibility = h`<button class="icon-button" type="button" data-action="reading" aria-label="Acessibilidade">${icon('universal-access')}</button>`;

const landing = () => h`<a class="skip-link" href="#conteudo">Pular para o conteúdo</a>
  <header class="site-width site-header"><a class="word" href="/" aria-label="aurora, página inicial">${logo()}</a>${accessibility}
    <a class="btn btn-link" href="/entrar">Entrar</a><a class="btn btn-primary" href="${SIGN_UP}">Criar conta</a></header>
  <main id="conteudo">
    <section class="site-hero"><div class="site-width">
      <div class="site-opening"><h1>Resolva o dia numa tela só.</h1>
        <p class="lead">Tarefas, agenda, contas e hábitos numa lista única, na ordem em que precisam de você.</p>
        <div class="actions"><a class="btn btn-primary btn-lg" href="${SIGN_UP}">Criar conta grátis</a>
          <a class="btn btn-light btn-lg" href="/inicio?preview">Experimentar</a></div>
        <p class="muted">A lista do celular funciona. Pode tocar.</p></div>
      <div class="site-stage">${horizon()}<section class="site-phone" aria-label="Exemplo do seu dia no aurora"><div>
        <span class="word" aria-hidden="true">${logo()}</span><div id="demo">${demoView(demoDay())}</div></div></section></div>
    </div></section>
    <section class="site-width site-section site-steps"><div><h2>Quatro partes da vida, um caminho só.</h2>
        <p class="lead">Você não precisa abrir quatro apps para saber o que vem agora.</p></div>
      <ol class="path">${DAY_PARTS.map(
        ([time, drawing, title, text]) =>
          h`<li class="path-item"><time>${time}</time><span class="site-step-icon">${duo(drawing)}</span><div><h3>${title}</h3><p>${text}</p></div></li>`,
      )}</ol></section>
    <section class="site-width site-section"><h2>O resto do app alimenta o seu dia.</h2>
      <div class="site-areas">${areas().map(
        ([title, text, picture]) =>
          h`<article><div class="site-picture" aria-hidden="true">${picture}</div><h3>${title}</h3><p>${text}</p></article>`,
      )}</div></section>
    <section class="site-width site-section site-questions"><h2>Antes de começar</h2><div>${QUESTIONS.map(
      ([question, answer]) =>
        h`<details class="disclosure"><summary>${question}${icon('chevron-down')}</summary><div class="disclosure-body"><p>${answer}</p></div></details>`,
    )}</div></section>
    <section class="site-section site-end"><div class="site-width"><h2>Comece pelo dia de hoje.</h2>
      <a class="btn btn-primary btn-lg" href="${SIGN_UP}">Criar conta grátis</a></div>${horizon()}</section>
  </main>${footer()}`;

function footer() {
  return h`<footer class="site-width site-footer"><a class="word" href="/" aria-label="aurora, página inicial">${logo()}</a>
    <nav aria-label="Rodapé"><a href="/terms">Termos de Uso</a><a href="/privacy">Privacidade</a><a href="/terms#terms-accessibility">Acessibilidade</a><a href="/guia-rotina">Guia de rotina</a>
      <a href="/guia-mei">Guia do MEI</a><!--email_off--><a href="mailto:${EMAIL}">Contato</a><!--/email_off--></nav>
    <p>Sem cookies de propaganda e sem rastreio. Guardamos só o que mantém a sua entrada e as suas escolhas.
      <a href="/privacy#privacy-cookies">Saiba mais</a></p>
    <p>Mantido por Elisa Justino, em São Paulo - SP.</p></footer>`;
}

/** Onde o endereço não leva a nada: o sol apagado. */
const missing = () => h`<main class="start"><div>${sun(6, 0)}<h1>Esta página não existe</h1>
  <p>Confira se o endereço está certo ou volte para o começo.</p>
  <div class="actions"><a class="btn btn-primary btn-lg" href="/">Voltar ao aurora</a></div></div></main>`;

/** Só os desenhos que a página usa. */
const landingIcons = () =>
  iconSheet([
    ...new Set([...String(landing().s).matchAll(/#icon-([\w-]+)/g)].map(([, name]) => name)),
    ...['x-lg', 'plus-lg', 'link-45deg', 'fonts', 'body-text', 'circle-half', 'wind'],
  ]);

export const parts = { landing, footer, missing, logo, icons: landingIcons };
