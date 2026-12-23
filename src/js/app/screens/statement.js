// Trazer o extrato do banco: escolher o arquivo, conferir e guardar. O arquivo é lido no aparelho e não fica guardado.
import { plural } from '../../features/day/labels.js';
import { categoryNames } from '../../features/finance/entry.js';
import {
  chooseCategory,
  importStatement,
  MAX_FILE_BYTES,
  readStatement,
  sortStatement,
} from '../../features/finance/statement-import.js';
import { backLink, switchRow, selectRow } from '../../ui/controls.js';
import { block, emptyState } from '../../ui/lists.js';
import { brl } from '../../utils/currency.js';
import { shortDate } from '../../utils/dates.js';
import { h, raw } from '../../utils/dom.js';
import { hrefOf } from '../navigation.js';

const num = (cents, sign = '') => h`<span class="num">${sign}${brl(cents)}</span>`;

/** @param {import('../app.js').App} app */
export function statementScreen(app) {
  /** @type {import('../../features/finance/statement-import.js').Statement | null} */
  let statement = null;
  let openRow = '';

  function rowView(row) {
    const isOpen = openRow === row.id;
    const names = categoryNames(app.account.settings, row.type);
    const note = row.cardId ? 'Paga a fatura, não conta como gasto' : row.isRepeat ? 'Parece já lançado' : row.category;
    return h`<li class="statement-row"><label><input class="form-check-input" type="checkbox" name="row" value="${row.id}"${
      row.isOn && raw(' checked')
    } aria-label="Trazer ${row.title}"></label>
      <button type="button" data-action="open-row" data-id="${row.id}" aria-expanded="${String(isOpen)}">
        <span><b>${row.title}</b><small>${shortDate(row.date)}, ${note}</small></span>${num(
          row.cents,
          row.type === 'in' ? '+ ' : '',
        )}</button>${
          isOpen &&
          !row.cardId &&
          selectRow({
            label: `Categoria de ${row.title}`,
            hideLabel: true,
            selected: row.category,
            options: names.map((name) => [name, name.replace(' > ', ', ')]),
            pick: 'category',
            data: { id: row.id, key: 'name' },
          })
        }</li>`;
  }

  function review() {
    const chosen = statement.rows.filter(({ isOn }) => isOn);
    const fresh = statement.rows.filter(({ isRepeat }) => !isRepeat);
    const repeated = statement.rows.filter(({ isRepeat }) => isRepeat);
    const group = (title, rows) =>
      rows.length > 0 && block(title, h`<ul class="list">${rows.map(rowView)}</ul>`, String(rows.length));
    return h`<p class="lead">Toque numa linha para mudar a categoria.</p>
      <h2 class="sheet-label">É de qual conta?</h2>
      ${selectRow({
        label: 'Conta',
        hideLabel: true,
        selected: statement.accountId,
        options: app.account.finance.accounts.map(({ id, name }) => [id, name]),
        pick: 'account',
        data: { key: 'id' },
      })}${switchRow({
        title: 'Trocar entradas e saídas',
        note: 'Ligue se as compras aparecem com sinal de mais',
        icon: 'cash-coin',
        checked: statement.isInverted,
        data: { action: 'invert' },
      })}${
        statement.isTruncated &&
        h`<p class="bad">O arquivo tem mais de 500 lançamentos. Só os primeiros 500 aparecem aqui.</p>`
      }${group('Novos', fresh)}${group('Já parecem lançados', repeated)}
      <div class="statement-foot"><button class="btn btn-primary btn-lg btn-block" type="button" data-action="import"${
        !chosen.length && raw(' disabled')
      }>${chosen.length ? `Trazer ${plural(chosen.length, 'lançamento', 'lançamentos')}` : 'Escolha ao menos um'}</button></div>`;
  }

  const start = () =>
    app.account.finance.accounts.length
      ? h`<p class="lead">No app do banco, exporte o extrato em OFX ou CSV. O arquivo é lido aqui no aparelho e não fica guardado.</p>
          <label class="btn btn-primary btn-lg">Escolher arquivo<input class="visually-hidden" type="file" name="file"
            accept=".ofx,.csv,.txt"></label>`
      : emptyState({
          icon: 'credit-card',
          title: 'Primeiro, uma conta',
          text: 'Crie a conta de onde vem o extrato.',
          actions: h`<button class="btn btn-primary" type="button" data-action="new-account">Nova conta</button>`,
        });

  async function open(file) {
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) return app.say('Arquivo grande demais. O limite é 2 MB.');
    try {
      statement = readStatement(app.account, await file.arrayBuffer(), file.name);
    } catch (error) {
      console.warn('aurora: o extrato não abriu.', error);
      return app.say('Não deu para ler esse arquivo.');
    }
    if (!statement) return app.say('Nada encontrado. Use OFX ou CSV. PDF não funciona.');
    app.draw();
    window.scrollTo(0, 0);
  }

  return {
    onOpen() {
      statement = null;
      openRow = '';
    },
    draw: () =>
      h`<div class="narrow">${backLink({ title: 'Contas', href: hrefOf('contas') })}<h1 tabindex="-1">${
        statement ? 'Confira antes' : 'Trazer extrato'
      }</h1>${statement ? review() : start()}</div>`,
    actions: {
      'open-row'({ id }) {
        openRow = openRow === id ? '' : id;
        app.draw();
      },
      category({ id, name }) {
        chooseCategory(statement, id, name);
        openRow = '';
        app.draw();
      },
      account({ id }) {
        statement.accountId = id;
        sortStatement(app.account, statement);
        app.draw();
      },
      invert() {
        statement.isInverted = !statement.isInverted;
        sortStatement(app.account, statement);
        app.draw();
      },
      'new-account': () => app.money.account({}),
      import() {
        const chosen = statement;
        const count = chosen.rows.filter(({ isOn }) => isOn).length;
        const undo = app.change((account) => importStatement(account, chosen, app.context()));
        app.openScreen('lancamentos');
        app.say(plural(count, 'lançamento trazido', 'lançamentos trazidos'), undo);
      },
    },
    changes: {
      file: ({ files }) => open(files[0]),
      row({ value, checked }) {
        statement.rows.find(({ id }) => id === value).isOn = checked;
        app.draw();
      },
    },
  };
}
