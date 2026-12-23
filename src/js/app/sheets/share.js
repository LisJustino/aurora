// Dividir uma lista: quem está nela e o convite. Cada link serve para uma pessoa.
import { listsOf } from '../../features/planning/lists.js';
import { inviteLink } from '../../features/planning/shared-lists.js';
import { icon } from '../../ui/icons.js';
import { list, listRow } from '../../ui/lists.js';
import { copyText } from '../../utils/clipboard.js';
import { h } from '../../utils/dom.js';
import { sharingProblem } from '../list-sharing.js';
import { sheetHead } from '../sheet.js';

const avatar = (name, className = '') =>
  h`<span class="avatar ${className}" aria-hidden="true">${(name.trim()[0] || '?').toLocaleUpperCase('pt-BR')}</span>`;

const personRow = ({ id, name, canEdit }) =>
  listRow({
    lead: avatar(name, 'is-other'),
    title: name,
    note: canEdit ? 'Vê, marca e adiciona' : 'Só vê',
    trail: h`<button class="btn btn-light btn-sm" type="button" data-action="remove-person" data-id="${id}"
      data-name="${name}" aria-label="Tirar ${name}">Tirar</button>`,
  });

/** @param {import('../app.js').App} app @param {string} listId */
export function openShareSheet(app, listId) {
  let link = '';
  let isBusy = false;

  const nameOf = () => listsOf(app.account).find(({ id }) => id === listId)?.name;

  async function copy() {
    app.say((await copyText(link)) ? 'Link copiado' : 'Não deu para copiar. Segure o link para copiar.');
  }

  /** Abre as opções do aparelho. Sem elas, ou se o toque já esfriou, o link fica na folha. */
  async function send() {
    if (!navigator.share) return copy();
    const text = `Entre na lista ${nameOf()} no aurora`;
    try {
      await navigator.share({ title: nameOf(), text, url: link });
    } catch (error) {
      if (error.name !== 'AbortError' && error.name !== 'NotAllowedError') copy();
    }
  }

  async function invite() {
    if (isBusy) return;
    isBusy = true;
    sheet.redraw();
    try {
      // A lista recém-criada precisa existir no banco antes do convite.
      await app.save();
      link = inviteLink(window.location.origin, await app.sharing.invite(listId));
      send();
    } catch (error) {
      console.error('aurora: o convite não foi criado.', error);
      app.say(sharingProblem(error));
    }
    isBusy = false;
    sheet.redraw();
  }

  const sheet = app.openSheet({
    draw() {
      const name = nameOf();
      if (!name) return '';
      const people = app.sharing.get().people.get(listId) || [];
      const { profile } = app.account.settings;
      return h`${sheetHead('Compartilhar', 'muted')}<h2 id="sheet-title">${name}</h2>
        ${list([listRow({ lead: avatar(profile.preferredName || profile.name || 'Você'), title: 'Você' }), ...people.map(personRow)])}
        ${
          link &&
          h`<label class="form-label" for="invite-link">Link do convite</label>
            <input class="form-control" id="invite-link" value="${link}" readonly>`
        }
        <div class="sheet-options"><button class="btn btn-primary btn-lg btn-block" type="button"
          data-action="${link ? 'send' : 'invite'}" aria-busy="${String(isBusy)}">${icon('share')}${isBusy ? 'Criando o link…' : link ? 'Mandar o link' : 'Enviar convite'}</button>
        ${link && h`<button class="btn btn-light btn-lg btn-block" type="button" data-action="copy">Copiar o link</button>`}</div>
        <p class="form-text">O link serve para uma pessoa e vale 7 dias. Ela entra só nesta lista.</p>`;
    },
    actions: {
      invite,
      send,
      copy,
      'remove-person': ({ id }) => app.sharing.removePerson(listId, id),
    },
  });
}
