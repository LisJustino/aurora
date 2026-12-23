import { h } from '../../utils/dom.js';
import { sheetHead } from '../sheet.js';
import { sheetFoot } from './form.js';

const MIN = 10;
const MAX = 2000;

/** @param {import('../app.js').App} app */
export function openSuggestionSheet(app) {
  let text = '';
  let problem = '';
  let isSending = false;

  const sheet = app.openSheet({
    draw: () => h`${sheetHead('Sugestão', 'muted')}<h2 id="sheet-title">O que dá para melhorar?</h2>
      <textarea class="form-control suggestion-field" name="message" rows="5" maxlength="${MAX}" aria-label="Sua sugestão"
        placeholder="Conte o que aconteceu ou o que você gostaria">${text}</textarea>
      <p class="form-text">Vai sem o seu nome. Não escreva senhas nem dados de banco.</p>${sheetFoot(problem, isSending ? 'Enviando…' : 'Enviar')}`,
    inputs: {
      message({ value }) {
        text = value;
      },
    },
    actions: {
      async save() {
        if (isSending) return;
        const message = text.trim();
        problem = message.length < MIN ? 'Escreva um pouco mais, para a gente entender.' : '';
        if (problem) {
          sheet.redraw();
          return sheet.focus('[name=message]');
        }
        isSending = true;
        sheet.redraw();
        try {
          await app.service.suggest(message);
          await sheet.close();
          app.say('Sugestão enviada. Obrigada!');
        } catch (error) {
          console.error('aurora: a sugestão não foi enviada.', error);
          problem = 'Não deu para enviar. O texto continua aqui, tente de novo.';
          isSending = false;
          sheet.redraw();
        }
      },
    },
  });
}
