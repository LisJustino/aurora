import { fullDay } from '../../features/day/labels.js';
import { duo } from '../../ui/icons.js';
import { dayPart } from '../../features/day/mood-of-day.js';
import { sky } from '../../ui/sky.js';
import { sun } from '../../ui/sun.js';
import { h } from '../../utils/dom.js';

export const goneScreen = () => h`<main class="start"><div>${sun(3, 0)}<h1 tabindex="-1">Conta apagada</h1>
  <p>Seus dados saíram do aurora. O arquivo que você baixou continua com você.</p>
  <div class="actions"><a class="btn btn-light btn-lg" href="/">Voltar ao site</a></div></div></main>`;

const actions = (...buttons) =>
  h`<div class="actions">${buttons.map(
    ([title, action, kind]) =>
      h`<button class="btn btn-${kind}" type="button" data-action="${action}">${title}</button>`,
  )}</div>`;

const RETRY = ['Tentar de novo', 'retry', 'primary'];

/** Mesmo desenho de Hoje, com o sol apagado: quando a conta chega, só o conteúdo muda. */
export const loadingScreen = ({ today, slow }) => h`<div role="status"><header class="page-head">
  <div><p>${fullDay(today)}</p><h1 tabindex="-1">Abrindo<br>o seu dia</h1></div>${sky(dayPart(new Date()), 7, 0)}</header>
  ${slow && h`<p class="lead">Está demorando mais que o normal. Confira a internet.</p>${actions(RETRY)}`}</div>`;

export const problemScreen = ({ offline }) => h`<section class="empty-state" role="alert">
  ${duo(offline ? 'wifi-off' : 'exclamation-circle')}
  <h1 tabindex="-1">${offline ? 'Sem internet' : 'Não deu para abrir'}</h1>
  <p>${
    offline
      ? 'O aurora precisa dela para abrir a sua conta. Quando voltar, ele abre sozinho.'
      : 'Os seus dados estão guardados. Confira a internet e tente de novo.'
  }</p>
  ${offline ? actions(RETRY) : actions(RETRY, ['Sair da conta', 'leave', 'light'])}</section>`;
