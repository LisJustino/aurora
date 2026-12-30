// Ajuda: sugestão, apoio psicológico, Pix e os documentos.
import { pixKey, pixPayload } from '../../constants/support.js';
import { block, list } from '../../ui/lists.js';
import { duo, icon } from '../../ui/icons.js';
import { copyText } from '../../utils/clipboard.js';
import { h, raw } from '../../utils/dom.js';
import { qrSvg } from '../../utils/qr.js';
import { sheetHead } from '../sheet.js';
import { openSuggestionSheet } from '../sheets/suggestion.js';
import { canInstall } from '../../services/pwa-install.js';
import { openInstallSheet } from '../sheets/install.js';
import { settingRow, settingsPage } from './settings-page.js';

const EMAIL = 'contato@aurora-rotinas.com.br';

/** Sai do app: outro site, telefone ou documento. */
const outside = ({ title, note = '', icon: drawing, href }) =>
  h`<li><a class="list-row" href="${href}"${/^http|^\/[a-z]/.test(href) && raw(' target="_blank" rel="noopener"')}>${duo(drawing)}
    <span><b>${title}</b>${note && h`<small>${note}</small>`}</span>${icon('arrow-up-right')}</a></li>`;

/** O código só aparece para quem pede. @param {import('../app.js').App} app */
const openSupportSheet = (app) =>
  app.openSheet({
    draw: () => h`${sheetHead('Apoiar o aurora', 'muted')}<h2 id="sheet-title">Pix de qualquer valor</h2>
      <p class="muted">O pagamento é no app do seu banco.</p>
      <div class="pix-code">${raw(qrSvg(pixPayload(), { label: 'QR code do Pix, sem valor fixo' }))}</div>
      <div class="actions"><button class="btn btn-light" type="button" data-action="copy-pix">Copiar a chave</button></div>`,
    actions: {
      async 'copy-pix'() {
        app.say((await copyText(pixKey())) ? 'Chave copiada' : `A chave é ${pixKey()}`);
      },
    },
  });

/** @param {import('../app.js').App} app */
export const helpScreen = (app) => ({
  draw: () =>
    settingsPage(
      'Ajuda',
      h`${list([
        settingRow({
          title: 'Enviar sugestão',
          note: 'Uma ideia, um problema ou algo confuso',
          icon: 'chat-dots',
          data: { action: 'suggest' },
        }),
        outside({ title: 'Escrever um e-mail', note: EMAIL, icon: 'envelope', href: `mailto:${EMAIL}` }),
      ])}<div class="settings-group">${block(
        'Se estiver difícil',
        h`<p class="muted">O aurora não atende, mas estas pessoas sim. É de graça.</p>${list([
          outside({
            title: 'CVV, ligue 188',
            note: 'Conversa sigilosa, a qualquer hora',
            icon: 'phone',
            href: 'tel:188',
          }),
          outside({
            title: 'CVV pela internet',
            note: 'Também por chat e e-mail',
            icon: 'chat-square-text',
            href: 'https://cvv.org.br/',
          }),
          outside({
            title: 'Atendimento pelo SUS',
            note: 'UBS e CAPS perto de você',
            icon: 'heart-pulse',
            href: 'https://www.gov.br/saude/pt-br/composicao/saes/desmad/raps',
          }),
          outside({ title: 'Risco à vida, ligue 192', note: 'SAMU', icon: 'exclamation-circle', href: 'tel:192' }),
        ])}`,
      )}${
        pixKey() &&
        block(
          'Apoiar o aurora',
          list([
            settingRow({
              title: 'Apoiar com Pix',
              note: 'O aurora é de graça',
              icon: 'gift',
              data: { action: 'support' },
            }),
          ]),
        )
      }${
        canInstall() &&
        block(
          'Usar como aplicativo',
          list([
            settingRow({
              title: 'Colocar na tela de início',
              note: 'Abre como um aplicativo',
              icon: 'phone',
              data: { action: 'install' },
            }),
          ]),
        )
      }${block(
        'Documentos',
        list([
          outside({ title: 'Termos de Uso', icon: 'file-earmark-text', href: '/terms' }),
          outside({ title: 'Política de Privacidade', icon: 'shield-check', href: '/privacy' }),
        ]),
      )}</div>`,
    ),
  actions: {
    suggest: () => openSuggestionSheet(app),
    install: () => openInstallSheet(app),
    support: () => openSupportSheet(app),
  },
});
