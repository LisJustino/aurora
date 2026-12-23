// Vários lançamentos de uma vez, um por linha.
import { addMonths } from '../../utils/dates.js';
import {
  adaptSimpleBulkLines,
  buildBulkRecords,
  bulkPreviewSummary,
  findBulkAccount,
  parseBulkText,
} from '../../features/finance/bulk-entry.js';
import { isCreditAccount } from '../../features/finance/calculations.js';
import { guessCategory } from '../../features/finance/entry.js';
import { openNextMonths } from '../../features/finance/fixed-bills.js';
import { list, listRow } from '../../ui/lists.js';
import { duo } from '../../ui/icons.js';
import { brl } from '../../utils/currency.js';
import { h } from '../../utils/dom.js';
import { newId } from '../../utils/ids.js';
import { sheetHead } from '../sheet.js';
import { accountSelect, sheetFoot } from './form.js';

/** @param {import('../app.js').App} app @param {string} accountId */
export function openBulkSheet(app, accountId) {
  const { finance } = app.account;
  let text = '';
  let chosen = accountId;
  let problem = '';
  const rows = () => parseBulkText(adaptSimpleBulkLines(text, app.today), { today: app.today });

  const preview = () =>
    list(
      rows().map((row) =>
        listRow({
          lead: duo(row.error ? 'exclamation-circle' : row.kind === 'in' ? 'arrow-down-left' : 'arrow-up-right'),
          title: row.name || row.source,
          note: row.error
            ? h`<span class="bad">${row.error}</span>`
            : row.kind === 'in'
              ? 'Entrada'
              : row.categoryText || guessCategory(app.account, row.name, row.kind),
          trail: row.error ? '' : h`<span class="num">${brl(row.amountCents)}</span>`,
        }),
      ),
    );

  function save(account) {
    const { now, today } = app.context();
    for (const row of rows()) {
      const used =
        findBulkAccount(account.finance.accounts, row.accountText, ({ name }) => name) ||
        account.finance.accounts.find(({ id }) => id === chosen);
      const { transactions, recurring } = buildBulkRecords(row, {
        newId,
        addMonths,
        account: used,
        isCredit: isCreditAccount,
        today,
        category: row.categoryText || guessCategory(account, row.name, row.kind),
        now: now.getTime(),
      });
      account.finance.tx.push(...transactions);
      if (recurring) account.finance.recurring = [...(account.finance.recurring || []), recurring];
    }
    openNextMonths(account.finance, { today, now });
  }

  const sheet = app.openSheet({
    draw: () => h`${sheetHead('Lançar', 'muted')}<h2 id="sheet-title">Vários de uma vez</h2>
      <p class="muted">Um por linha, com o valor no fim. Entrada começa com +.</p>
      <textarea class="form-control bulk-text" name="lines" rows="5" aria-label="Um lançamento por linha"
        placeholder="mercado 84,50&#10;padaria 12&#10;+ salário 4.200">${text}</textarea>
      <div id="bulk-preview">${text.trim() && preview()}</div>
      ${accountSelect('Conta', finance.accounts, chosen, 'account')}${sheetFoot(problem, 'Lançar todos')}`,
    actions: {
      set({ value }) {
        chosen = value;
        sheet.redraw();
      },
      async save() {
        const { valid, invalid } = bulkPreviewSummary(text, app.today);
        problem = invalid ? 'Tem linha que não entendi.' : valid ? '' : 'Escreva pelo menos uma linha.';
        if (problem) return sheet.redraw();
        await sheet.close();
        const undo = app.change(save);
        app.drawSmoothly();
        app.say(valid === 1 ? '1 lançamento' : `${valid} lançamentos`, undo);
      },
    },
    inputs: {
      lines({ value }) {
        text = value;
        problem = '';
        sheet.redraw();
      },
    },
  });
}
