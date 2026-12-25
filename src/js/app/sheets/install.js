// Como pôr o aurora na tela de início, com os passos do aparelho em mãos.
import { hasInstallPrompt, install, isApplePhone } from '../../services/pwa-install.js';
import { duo } from '../../ui/icons.js';
import { h } from '../../utils/dom.js';
import { sheetHead } from '../sheet.js';

const APPLE = [
  ['box-arrow-up', 'Toque em Compartilhar', 'O quadrado com a seta, na barra do navegador.'],
  ['plus-square', 'Adicionar à Tela de Início', 'Role a lista até achar.'],
  ['check-circle', 'Toque em Adicionar', 'O sol aparece junto com os outros apps.'],
];
const OTHERS = [
  ['three-dots-vertical', 'Abra o menu do navegador', 'Costuma ficar no canto de cima.'],
  ['plus-square', 'Instalar ou Adicionar à tela inicial', 'O nome muda de um navegador para outro.'],
];

const step = ([drawing, title, how]) => h`<li>${duo(drawing)}<div><b>${title}</b><p>${how}</p></div></li>`;

/** @param {import('../app.js').App} app */
export function openInstallSheet(app) {
  const sheet = app.openSheet({
    draw: () => h`${sheetHead('Como instalar', 'muted')}<h2 id="sheet-title">Na tela de início</h2>
      ${
        hasInstallPrompt()
          ? h`<p class="lead">O aurora abre como um aplicativo, sem passar pela loja.</p>
              <div class="actions"><button class="btn btn-primary btn-lg btn-block" type="button" data-action="install">Instalar</button></div>`
          : h`<ul class="area-help">${(isApplePhone() ? APPLE : OTHERS).map(step)}</ul>
              <div class="actions"><button class="btn btn-primary btn-lg btn-block" type="button" data-action="close-sheet">Entendi</button></div>`
      }`,
    actions: {
      async install() {
        await install();
        sheet.close();
      },
    },
  });
}
