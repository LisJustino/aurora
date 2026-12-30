import { checkEmail } from '../../features/account/access.js';
import { isConnectionError, OFFLINE_MESSAGE } from '../../services/account-errors.js';
import { h } from '../../utils/dom.js';
import { sheetHead } from '../sheet.js';
import { sheetFoot, textField, understood } from './form.js';

const TAKEN = ['email_exists', 'user_already_exists'];

function problemOf(error) {
  if (isConnectionError(error)) return OFFLINE_MESSAGE;
  if (TAKEN.includes(error?.code)) return 'Esse e-mail já é de outra conta.';
  if (error?.status === 429) return 'Acabamos de mandar um link. Espere um minuto para pedir outro.';
  return 'Não deu para trocar agora. Tente de novo em instantes.';
}

/** @param {import('../app.js').App} app */
export function openEmailSheet(app) {
  let email = '';
  let problem = '';
  let isSent = false;
  let isSending = false;

  const sheet = app.openSheet({
    draw: () =>
      isSent
        ? h`${sheetHead('Conta', 'muted')}<h2 id="sheet-title">Olhe o seu e-mail</h2>
          <p class="lead">Mandamos um link para <b>${email}</b>. A troca só vale depois que você tocar nele. O e-mail de agora também recebe um aviso.</p>${understood}`
        : h`${sheetHead('Conta', 'muted')}<h2 id="sheet-title">Trocar o e-mail</h2>
          <p class="muted">Hoje é ${app.service.email}.</p>${textField('email', 'E-mail novo', email, {
            type: 'email',
            autocomplete: 'email',
            autocapitalize: 'none',
            spellcheck: 'false',
            placeholder: 'nome@exemplo.com',
          })}${sheetFoot(problem, isSending ? 'Mandando…' : 'Mandar o link')}`,
    inputs: {
      email({ value }) {
        email = value.trim();
      },
    },
    actions: {
      async save() {
        if (isSending) return;
        problem =
          checkEmail(email)?.message ||
          (email.toLowerCase() === app.service.email.toLowerCase() ? 'Esse já é o seu e-mail.' : '');
        if (problem) {
          sheet.redraw();
          return sheet.focus('[name=email]');
        }
        isSending = true;
        sheet.redraw();
        try {
          await app.service.changeEmail(email);
          isSent = true;
        } catch (error) {
          console.error('aurora: a troca do e-mail não foi pedida.', error);
          problem = problemOf(error);
        }
        isSending = false;
        sheet.redraw();
      },
    },
  });
}
