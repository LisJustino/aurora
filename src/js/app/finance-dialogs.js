import { $, h, raw } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { formatMoneyInput, parseMoney } from '../utils/currency.js';
import { addMonths, longDate, shortDate, today } from '../utils/dates.js';
import { newId } from '../utils/ids.js';
import {
  buildBulkRecords,
  bulkRowInstallmentCents,
  findBulkAccount,
  parseBulkText,
  resolveBulkCategory,
} from '../features/finance/bulk-entry.js';
import { installmentSummary as summarizeInstallments } from '../features/finance/calculations.js';
import { formatPercent, invoicePlanCost } from '../features/finance/simulations.js';
import { CAT_ICONS, CATEGORY_ICON_LABELS, categoryLeafName, LIST_COLORS, norm, plural } from './core.js';
import { closeBtn, dlgField, dlgOpen, dlgWrap } from './dialogs.js';
import { genRecurring, guessCategory, recList } from './finance-extras.js';
import {
  accBalance,
  accById,
  accountDisplayName,
  accountOptionLabel,
  catChip,
  isCredit,
  isPaid,
} from './finance-view.js';
import { addItem, DLG } from './onboarding.js';
import { commit } from './persistence.js';
import { render } from './render.js';
import { toast } from './samples-backup.js';
import { areaEmpty, brl, expenseTitle, fieldError, money } from './shell.js';
import { categoryEntries, catInfo, catNames, financeDialogViews, S, topCategoryNames, ui } from './state.js';

import { ACCOUNT_DIALOGS } from './finance-dialogs-accounts.js';
import { finMonthOf } from './finance-period.js';

export const moneyIn = (c) => (c ? (c / 100).toFixed(2).replace('.', ',') : '');
export function anticipationCandidates(groupId, fromDate = today()) {
  const group = S.finance.tx.filter((transaction) => transaction.groupId === groupId && transaction.type === 'out');
  const accountId = group[0]?.accountId;
  const credit = isCredit(accById(accountId));
  return group
    .filter(
      (transaction) =>
        transaction.accountId === accountId &&
        transaction.date >= today() &&
        transaction.date >= fromDate &&
        !transaction.anticipatedDate &&
        (credit || !isPaid(transaction)),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
}
export function reviewBulkEntry() {
  const d = ui.dlg.d,
    defaultAccount = accById(d.accountId);
  if (!defaultAccount) return toast('Escolha uma conta.', 'info');
  const parsed = parseBulkText(d.text, { today: today() });
  if (!parsed.length) return fieldError('Escreva ao menos um lançamento.', '[data-dlg="text"]');
  d.rows = resolveBulkRows(d.text, d.accountId);
  d.step = 'review';
  render();
}
// Resolve as linhas de um texto em lote (conta, categoria, duplicata): o mesmo para o diálogo tx-bulk
// e para o painel inline do Resumo; sem ele, `rows` traz só o erro de cada linha.
export function resolveBulkRows(text, accountId) {
  const accounts = S.finance.accounts,
    defaultAccount = accById(accountId);
  if (!defaultAccount) return [];
  const parsed = parseBulkText(text, { today: today() });
  if (!parsed.length) return [];
  const categories = { out: categoryEntries('out'), in: categoryEntries('in') };
  const seen = new Set();
  return parsed.map((row) => {
    if (row.error) return row;
    const account = row.accountText ? findBulkAccount(accounts, row.accountText, accountDisplayName) : defaultAccount;
    const fail = (error) => ({ line: row.line, source: row.source, error });
    if (!account) return fail(`Não encontrei a conta "${row.accountText}".`);
    if (row.kind === 'in' && isCredit(account)) return fail('Uma receita não pode ir para um cartão de crédito.');
    const resolved = resolveBulkCategory(row, {
      categories,
      leafName: categoryLeafName,
      fallback: (item) => guessCategory(item.name, item.kind),
    });
    if (resolved.error) return fail(resolved.error);
    const nameKey = norm(row.name),
      installment = bulkRowInstallmentCents(row);
    const key = `${row.kind}|${row.repeat}|${nameKey}|${installment}|${row.date}|${account.id}`;
    const dup =
      seen.has(key) ||
      (row.repeat === 'fixed'
        ? recList().some(
            (item) =>
              item.type === row.kind &&
              item.cents === row.amountCents &&
              norm(item.desc || '') === nameKey &&
              item.day === Number(row.date.slice(8, 10)),
          )
        : S.finance.tx.some(
            (item) =>
              item.type === row.kind &&
              item.cents === installment &&
              item.date === row.date &&
              norm(String(item.desc || '').replace(/\s*\(\d+\/\d+\)$/, '')) === nameKey,
          ));
    seen.add(key);
    return {
      ...row,
      accountId: account.id,
      categoryPath: resolved.path,
      parent: resolved.parent,
      child: resolved.child,
      createParent: resolved.createParent,
      createChild: resolved.createChild,
      dup,
      on: !dup,
    };
  });
}
export function applyBulkEntry(rows = null) {
  const d = ui.dlg?.type === 'txbulk' ? ui.dlg.d : null;
  const chosen = ((rows ?? d?.rows) || []).filter((row) => !row.error && row.on);
  if (!chosen.length) return toast('Marque ao menos um lançamento.', 'info');
  const recIds = new Set(),
    txIds = new Set(),
    now = Date.now();
  let categoriesChanged = false;
  chosen.forEach((row, index) => {
    const account = accById(row.accountId);
    if (!account) return;
    let category = row.categoryPath;
    if (row.createParent || row.createChild) {
      const parentPath = addItem(row.kind, row.parent);
      category = row.child ? addItem(row.kind, row.child, parentPath) : parentPath;
      categoriesChanged = true;
    }
    category ||= catNames(row.kind)[0] || 'Outros';
    const { transactions, recurring } = buildBulkRecords(row, {
      newId,
      addMonths,
      account,
      isCredit,
      today: today(),
      category,
      now: now + index * 1000,
    });
    transactions.forEach((transaction) => {
      S.finance.tx.push(transaction);
      txIds.add(transaction.id);
    });
    if (recurring) {
      recList().push(recurring);
      recIds.add(recurring.id);
    }
  });
  genRecurring();
  const total = txIds.size + S.finance.tx.filter((transaction) => recIds.has(transaction.recId)).length;
  ui.finMonth = finMonthOf(chosen.map((row) => row.date).sort()[0]);
  ui.dlg = null;
  commit(...(categoriesChanged ? ['finance', 'settings'] : ['finance']));
  toast(
    total === chosen.length
      ? `${chosen.length} ${plural(chosen.length, 'lançamento cadastrado', 'lançamentos cadastrados')}.`
      : `${chosen.length} ${plural(chosen.length, 'lançamento cadastrado', 'lançamentos cadastrados')}, ${total} contando parcelas e meses das fixas.`,
    'action',
    () => {
      S.finance.tx = S.finance.tx.filter((transaction) => !txIds.has(transaction.id) && !recIds.has(transaction.recId));
      S.finance.recurring = recList().filter((item) => !recIds.has(item.id));
      commit('finance');
    },
  );
}
export function newTxDlg(kind = 'out', preferCredit = false, repeat = 'none', overrides = {}) {
  const accs = S.finance.accounts;
  const defaults = recentTransactionDefaults(kind, preferCredit);
  const first =
    (overrides.accountId ? accs.find((account) => account.id === overrides.accountId) : null) ||
    accs.find((account) => account.id === defaults.accountId) ||
    (preferCredit ? accs.find(isCredit) : null) ||
    accs.find((account) => !isCredit(account)) ||
    accs[0];
  const second =
    accs.find((account) => account.id === defaults.toAccountId && account.id !== first?.id) ||
    accs.find((account) => account.id !== first?.id && !isCredit(account)) ||
    accs.find((account) => account.id !== first?.id);
  const initialDate = overrides.date || today();
  dlgOpen('tx', {
    kind,
    amount: '',
    desc: overrides.desc || '',
    tags: '',
    category: overrides.category || defaults.category,
    categoryTouched: Boolean(overrides.category),
    accountId: first ? first.id : '',
    toAccountId: second?.id || '',
    date: initialDate,
    settledDate: initialDate <= today() ? initialDate : today(),
    paid: initialDate <= today(),
    interest: '0,00',
    repeat,
    currentInstallment: '1',
    installmentAmountMode: 'total',
    times: '2',
  });
}
export function prepareTransactionDialogForAnother(d, category) {
  Object.assign(d, {
    amount: '',
    desc: '',
    tags: '',
    category,
    interest: '0,00',
    repeat: 'none',
    currentInstallment: '1',
    installmentAmountMode: 'total',
    times: '2',
    backMode: '',
    backAmount: '',
    backPeople: '2',
    backFrom: '',
  });
  delete d.continueAfterSave;
  if (ui.dlg) ui.dlg.dirty = false;
  requestAnimationFrame(() => $('#dlg input[data-dlg="amount"]')?.focus());
}
export function recentTransactionDefaults(kind, preferCredit = false) {
  const categoryType = kind === 'in' ? 'in' : 'out';
  const categories = catNames(categoryType);
  const accountAllowed = (account) => account && (kind === 'tr' || kind === 'in' ? !isCredit(account) : true);
  const latest = S.finance.tx
    .map((transaction, index) => ({ transaction, index }))
    .filter(({ transaction }) => transaction.type === kind)
    .sort((a, b) => Number(b.transaction.createdAt || 0) - Number(a.transaction.createdAt || 0) || b.index - a.index)
    .map(({ transaction }) => transaction);
  const recent = latest.find((transaction) => {
    const account = S.finance.accounts.find((item) => item.id === transaction.accountId);
    return (
      accountAllowed(account) &&
      (kind === 'tr'
        ? S.finance.accounts.some((item) => item.id === transaction.toAccountId && item.id !== account.id)
        : categories.includes(transaction.category))
    );
  });
  const preferredCredit = preferCredit
    ? latest.find((transaction) => {
        const account = S.finance.accounts.find((item) => item.id === transaction.accountId);
        return isCredit(account) && categories.includes(transaction.category);
      })
    : null;
  return {
    accountId: (preferredCredit || recent)?.accountId || '',
    category: (preferredCredit || recent)?.category || categories[0],
    toAccountId: kind === 'tr' ? recent?.toAccountId || '' : '',
  };
}
export function dlgTx() {
  return financeDialogViews.transaction();
}
function dlgTxBulk() {
  return financeDialogViews.bulk();
}
function dlgCategoryManager() {
  const renderCategoryNode = (kind, category) => {
    const subcategories = Array.isArray(category.subcategories) ? category.subcategories : [];
    const editButton = (name, parent = '') =>
      h`<button type="button" class="ibtn category-manager-edit" data-action="category-edit" data-kind="${kind}"
        data-name="${name}" data-parent="${parent}"
        aria-label="Personalizar categoria ${name}">${icon('pencil', 16)}</button>`;
    return h`<li class="category-manager-item">
      ${catChip(catInfo(kind, category.name))}
      <span class="grow ttl">${kind === 'out' ? expenseTitle(category.name) : category.name}</span>
      ${
        subcategories.length
          ? h`<span
        class="muted small">${subcategories.length} subcategoria${subcategories.length > 1 ? 's' : ''}</span>`
          : ''
      }
      ${editButton(category.name)}
    </li>${
      subcategories.length
        ? h`<li class="category-manager-sublist"><ul
      class="list category-manager-list category-manager-subcategories">${subcategories.map(
        (subcategory) => h`<li>${catChip(catInfo(kind, `${category.name} > ${categoryLeafName(subcategory)}`))}<span
      class="grow ttl">${kind === 'out' ? expenseTitle(`${category.name} > ${categoryLeafName(subcategory)}`) : `${category.name} > ${categoryLeafName(subcategory)}`}</span>${editButton(categoryLeafName(subcategory), category.name)}</li>`,
      )}</ul></li>`
        : ''
    }`;
  };
  const categoryGroup = (kind, label) => h`<section class="category-manager-group">
    <div class="head"><h3>${label}</h3><button type="button" class="btn sm" data-action="category-new"
      data-kind="${kind}">${icon('plus', 16)}Adicionar</button></div>
    <ul class="list category-manager-list">${categoryEntries(kind).map((category) => renderCategoryNode(kind, category))}</ul>
  </section>`;
  const ruleKind = ui.dlg.d.ruleKind === 'in' ? 'in' : 'out';
  const ruleCategories = catNames(ruleKind);
  const rules = S.settings.prefs.financeCategoryRules;
  return dlgWrap(
    h`<div class="head"><div><h2 id="dt">Gerenciar categorias</h2><p
      class="small muted">Organize as categorias usadas em lançamentos e limites. Você pode criar categorias principais e subcategorias.</p></div>${closeBtn}</div>
    ${categoryGroup('out', 'Despesas')}
    ${categoryGroup('in', 'Receitas')}
    <section class="category-manager-group finance-category-rules"><div class="head"><div><h3>Regras automáticas</h3><p
      class="small muted">Na importação e em novos lançamentos, uma frase da descrição pode sugerir uma categoria.</p></div></div>
      <form class="form finance-category-rule-form" data-form="finance-category-rule">
        <label class="f"><span>Tipo</span><select data-change="finance-rule-kind" aria-label="Tipo da regra"><option
          value="out" ${ruleKind === 'out' ? raw('selected') : ''}>Despesa</option><option
          value="in" ${ruleKind === 'in' ? raw('selected') : ''}>Receita</option></select></label>
        <label class="f"><span>Frase na descrição</span><input name="phrase" type="text" maxlength="80" required
          placeholder="Ex.: Café Central"></label>
        <label class="f"><span>Categoria</span><select name="category"
          required>${ruleCategories.map(
            (category) => h`<option
          value="${category}" ${category === ui.dlg.d.ruleCategory ? raw('selected') : ''}>${category}</option>`,
          )}</select></label>
        <button class="btn sm" type="submit">${icon('plus', 16)}Adicionar regra</button>
      </form>
      ${
        rules.length
          ? h`<ul class="finance-category-rule-list"
            aria-label="Regras configuradas">${rules.map(
              (
                rule,
              ) => h`<li><span><b>“${rule.phrase}”</b><small>${rule.kind === 'in' ? 'Receita' : 'Despesa'} · ${rule.category}</small></span><button
            type="button" class="ibtn" data-action="finance-category-rule-delete" data-id="${rule.id}"
            aria-label="Excluir regra para ${rule.phrase}">${icon('trash', 16)}</button></li>`,
            )}</ul>`
          : areaEmpty(
              'Nenhuma regra cadastrada.',
              'Você pode sugerir uma categoria para lançamentos que contenham uma frase específica.',
              h`<button type="button" class="btn primary"
                data-action="finance-category-rule-focus">${icon('plus', 16)}Adicionar primeira regra</button>`,
              'tag',
              'h4',
              'finance-category-rule-empty',
            )
      }
    </section>`,
    h`<button type="button" class="btn back" data-action="dlg-close">Fechar</button>`,
  );
}
function dlgCategoryNew() {
  const d = ui.dlg.d,
    kind = d.kind,
    editing = !!d.editName;
  const label = kind === 'in' ? 'receita' : 'despesa';
  const parents = topCategoryNames(kind);
  const parentName = parents.find((name) => name === d.parent);
  const title = editing ? 'Personalizar categoria' : parentName ? 'Nova subcategoria' : `Nova categoria de ${label}`;
  const description = editing
    ? 'A cor e o ícone também aparecem nos lançamentos.'
    : parentName
      ? `Ela ficará dentro de ${kind === 'out' ? expenseTitle(parentName) : parentName}.`
      : 'Escolha um nome, ícone e cor para identificar esta categoria nos lançamentos.';
  return dlgWrap(
    h`<div class="head"><div><h2 id="dt">${title}</h2><p class="small muted">${description}</p></div>${closeBtn}</div>
    <form id="dlgform" class="form category-form" data-form="dlg-category">
      ${
        !editing && parents.length
          ? h`<div class="category-parent-field f full"><label class="lbl"
        for="category-parent">Categoria principal</label><select id="category-parent" data-dlg="parent"><option
        value="">Nova categoria principal</option>${parents.map(
          (name) => h`<option
        value="${name}" ${d.parent === name ? raw('selected') : ''}>${kind === 'out' ? expenseTitle(name) : name}</option>`,
        )}</select><span
        class="category-form-help">Escolha uma categoria para criar uma subcategoria; deixe a opção inicial para criar uma categoria principal.</span></div>`
          : ''
      }
      ${dlgField(
        'Nome',
        h`<input id="f0" type="text" data-dlg="name" value="${d.name || ''}" maxlength="30"
        placeholder="${kind === 'in' ? 'Ex.: Venda de itens' : 'Ex.: Pets'}" required autocomplete="off">`,
        'full',
      )}
      <fieldset class="category-icon-field full"><legend>Ícone</legend><div class="category-icon-picker">
        ${CAT_ICONS.map(
          (name) => h`<label title="${CATEGORY_ICON_LABELS[name]}"><input type="radio"
          name="category-icon" data-dlg="icon" value="${name}"
          aria-label="${CATEGORY_ICON_LABELS[name]}" ${name === (d.icon || 'tag') ? raw('checked') : ''}><span
          aria-hidden="true">${icon(name, 19)}</span><i class="sr">${CATEGORY_ICON_LABELS[name]}</i></label>`,
        )}
      </div></fieldset>
      <fieldset class="category-color-field full"><legend>Cor</legend><div class="category-color-picker">
        ${(LIST_COLORS.includes(d.color) || !d.color ? LIST_COLORS : [...LIST_COLORS, d.color]).map(
          (color) => h`<label><input type="radio" name="category-color" data-dlg="color"
          value="${color}" aria-label="Cor ${color}" ${color === (d.color || LIST_COLORS[0]) ? raw('checked') : ''}><span
          style="--swatch:${color}" aria-hidden="true">${icon('check', 16)}</span></label>`,
        )}
      </div></fieldset>
    </form>`,
    h`${
      d.fromTransaction
        ? h`<button type="button" class="btn back"
      data-action="dlg-close">Cancelar</button>`
        : h`<button type="button" class="btn back"
      data-action="category-manager">Voltar</button>`
    }<button type="submit" class="btn primary"
      form="dlgform">${editing ? 'Salvar' : 'Adicionar'}</button>`,
  );
}
export function invoicePlanPreviewText(d) {
  const principalCents = parseMoney(d.amount),
    interestCents = parseMoney(d.interest || ''),
    times = Number(d.times);
  const totalCents = principalCents + interestCents * times;
  if (
    Number.isSafeInteger(principalCents) &&
    principalCents > 0 &&
    Number.isSafeInteger(interestCents) &&
    interestCents >= 0 &&
    Number.isInteger(times) &&
    times >= 2 &&
    times <= 60 &&
    Number.isSafeInteger(totalCents)
  ) {
    const cost = invoicePlanCost({
      invoiceCents: principalCents,
      installmentCents: Math.round(principalCents / times) + interestCents,
      count: times,
    });
    const costText =
      cost && interestCents > 0
        ? ` Custo total: ${formatPercent(cost.monthlyRate)} ao mês, ${formatPercent(cost.yearlyRate, 1)} ao ano.`
        : interestCents === 0
          ? ' Sem juros.'
          : '';
    return `Principal em parcelas: ${brl(principalCents)}. Total programado com juros: ${brl(totalCents)}.${costText} A programação fica pendente e não reduz o saldo da conta até cada parcela ser marcada como paga.`;
  }
  return 'O principal será dividido em centavos pelas parcelas; os juros informados serão adicionados a cada uma. A programação fica pendente e não reduz o saldo da conta até cada parcela ser marcada como paga.';
}
function dlgPayInv() {
  const d = ui.dlg.d,
    card = accById(d.cardId),
    srcs = S.finance.accounts.filter((a) => !isCredit(a));
  const installments = d.mode === 'installments',
    partial = d.scope === 'part';
  return dlgWrap(
    h`<div class="head head-nowrap"><h2 id="dt">Pagar fatura</h2>${closeBtn}</div>
    <p class="small muted">${
      card
        ? h`<span
      class="user-value">${accountDisplayName(card)}</span>`
        : ''
    }: o pagamento sai da conta escolhida e reduz o valor em aberto do cartão.</p>
    <form id="dlgform" class="form" data-form="dlg-payinv">
      ${dlgField(
        'Forma de pagamento',
        h`<select data-dlg="mode"><option
        value="single" ${!installments ? raw('selected') : ''}>Pagamento único</option><option
        value="installments" ${installments ? raw('selected') : ''}>Parcelar fatura</option></select>`,
        'full',
      )}
      ${
        installments
          ? ''
          : dlgField(
              'Quanto pagar',
              h`<select data-dlg="scope"><option value="all" ${!partial ? raw('selected') : ''}>Fatura toda · ${money(d.fullCents)}</option><option
        value="part" ${partial ? raw('selected') : ''}>Outro valor</option></select>`,
              'full',
            )
      }
      ${dlgField(
        h`${installments ? 'Valor da fatura a parcelar' : 'Valor'} (<span class="money">R$</span>)`,
        h`<input
        id="f0" class="amt-in money-input" type="text" inputmode="decimal" data-dlg="amount"
        value="${formatMoneyInput(d.amount)}" ${!installments && !partial ? raw('readonly') : ''} required>`,
        'full',
      )}
      ${dlgField(
        'Pagar com',
        h`<select data-dlg="from">${srcs.map(
          (a) => h`<option class="user-value"
        value="${a.id}" ${a.id === d.from ? raw('selected') : ''}>${accountOptionLabel(a)} · ${money(accBalance(a))}</option>`,
        )}</select>`,
        'full',
      )}
      ${
        installments
          ? h`
        ${dlgField(
          'Número de parcelas',
          h`<input type="number" data-dlg="times" min="2" max="60" step="1"
          value="${d.times || '2'}" inputmode="numeric" required>`,
        )}
        ${dlgField(
          h`Juros em cada parcela (<span class="money">R$</span>)`,
          h`<input class="money-input" type="text"
          inputmode="decimal" data-dlg="interest" value="${formatMoneyInput(d.interest || '0,00')}" required>`,
        )}
        ${dlgField(
          'Vencimento da primeira parcela',
          h`<input type="date" data-dlg="firstDueDate"
          value="${d.firstDueDate || ''}" min="${today()}" required>`,
          'full',
        )}
        <p class="fine full" data-pay-invoice-preview>${invoicePlanPreviewText(d)}</p>
      `
          : ''
      }
    </form>`,
    h`<button class="btn back" data-action="dlg-close">Cancelar</button><button class="btn primary" type="submit"
      form="dlgform">${installments ? 'Programar parcelas' : 'Pagar'}</button>`,
  );
}
function dlgTxDel() {
  const d = ui.dlg.d,
    t = S.finance.tx.find((x) => x.id === d.id) || {},
    g = S.finance.tx.filter((x) => x.groupId === d.gid),
    after = g.filter((x) => x.date >= (t.date || ''));
  if (!d.gid)
    return dlgWrap(
      h`<div class="head head-nowrap"><h2 id="dt">Excluir lançamento?</h2>${closeBtn}</div>
    <p class="small"><span
      class="${t.type === 'out' ? 'expense-name' : 'user-value'}">${t.type === 'out' ? expenseTitle(t.desc || t.category || 'Este lançamento') : t.desc || t.category || 'Este lançamento'}</span> · ${t.date || ''} · ${t.cents ? money(t.cents) : ''}</p>
    <p class="small muted">O lançamento poderá ser restaurado pela lixeira por 30 dias.</p>`,
      h`<button class="btn back" data-action="dlg-close">Cancelar</button><button class="btn danger"
        data-action="txdel-do" data-k="one">Excluir</button>`,
    );
  const opt = (
    k,
    title,
    count,
  ) => h`<button type="button" class="opt finance-series-delete-option" data-action="txdel-do" data-k="${k}">
    <span class="mk" aria-hidden="true">${icon('trash', 18)}</span>
    <span class="tx"><b>${title}</b><span>${count} · pode ser restaurado pela lixeira por até 30 dias</span></span>
  </button>`;
  return dlgWrap(
    h`<div class="head head-nowrap"><h2 id="dt">Excluir da série</h2>${closeBtn}</div>
    <p class="small muted">Esta série tem ${g.length} lançamentos. Escolha quais deseja remover.</p>
    <div class="finance-series-delete-options">
      ${opt('one', 'Só este lançamento', `1 ${plural(1, 'lançamento', 'lançamentos')}`)}
      ${opt('next', 'Este e os próximos', `${after.length} ${plural(after.length, 'lançamento', 'lançamentos')}`)}
      ${opt('all', 'Toda a série', `${g.length} ${plural(g.length, 'lançamento', 'lançamentos')}`)}
    </div>`,
    h`<button class="btn back" data-action="dlg-close">Cancelar</button>`,
  );
}
function dlgInstallmentSummary() {
  const transaction = S.finance.tx.find((item) => item.id === ui.dlg.d.id);
  const summary = summarizeInstallments(S.finance.tx, ui.dlg.d.id, accById, today().slice(0, 7));
  if (!transaction || !summary) {
    return dlgWrap(
      h`<div class="head head-nowrap"><h2 id="dt">Parcelas indisponíveis</h2>${closeBtn}</div>
      <p class="small muted">Esta série não está mais disponível. Feche e atualize a lista de lançamentos.</p>`,
      h`<button class="btn back" data-action="dlg-close">Fechar</button>`,
    );
  }

  const title = (transaction.desc || transaction.category || 'Série parcelada').replace(/\s+\(\d+\/\d+\)$/, '');
  const dialogTitle =
    transaction.type === 'out'
      ? 'Compra parcelada'
      : transaction.type === 'in'
        ? 'Recebimento parcelado'
        : 'Fatura parcelada';
  const rowLabel = (installment, index) => {
    const number = installment.desc?.match(/\((\d+)\/(\d+)\)$/);
    return number ? `${number[1]} de ${number[2]}` : `${index + 1} de ${summary.installments.length}`;
  };
  const installmentStatus = (installment) =>
    summary.cardPurchase
      ? installment.date.slice(0, 7) < today().slice(0, 7)
        ? 'Mês anterior'
        : 'Prevista'
      : isPaid(installment)
        ? 'Paga'
        : 'Pendente';

  return dlgWrap(
    h`<div class="head head-nowrap"><div><h2 id="dt">${dialogTitle}</h2><p
      class="small muted">${title}</p></div>${closeBtn}</div>
    <dl class="installment-summary-stats">
      <div><dt>Última parcela</dt><dd>${longDate(summary.endDate)} de ${summary.endDate.slice(0, 4)}</dd></div>
      <div><dt>Valor restante</dt><dd>${money(summary.remainingCents)}</dd></div>
      <div><dt>Parcelas restantes</dt><dd>${summary.remainingCount}</dd></div>
    </dl>
    <p class="fine">${
      summary.cardPurchase
        ? 'No cartão, o valor inclui as parcelas deste mês e dos próximos. O pagamento da fatura é separado.'
        : 'O valor restante soma as parcelas que ainda não foram marcadas como pagas.'
    }</p>
    <button type="button" class="btn sm full" data-action="edit-tx" data-id="${transaction.id}">${icon('pencil', 15)}Editar compra e total de parcelas</button>
    <section class="installment-summary-schedule" aria-label="Parcelas da série">
      <h3>Parcelas</h3>
      <p class="fine">Toque em uma parcela para editá-la.</p>
      <ul class="list">${summary.installments.map(
        (installment, index) => h`<li>
        <button type="button" class="installment-summary-row" data-action="edit-tx" data-id="${installment.id}"
          aria-current="${index === summary.selectedIndex ? 'step' : 'false'}"
          aria-label="Editar parcela ${rowLabel(installment, index)}">
          <span class="grow"><b>Parcela ${rowLabel(installment, index)}</b><small>${shortDate(installment.date)} · ${installmentStatus(installment)}${index === summary.selectedIndex ? ' · Selecionada' : ''}</small></span>
          <span class="amt ${installment.type}">${money(installment.cents)}</span>
        </button>
      </li>`,
      )}</ul>
    </section>
    ${
      transaction.type === 'out' && summary.remainingCount > 0
        ? h`<button type="button" class="btn sm fin-sim-link" data-action="fin-sim" data-k="antecipar"
          data-installment="${summary.installments[summary.installments.length - 1].cents}"
          data-times="${summary.remainingCount}">${icon('clock', 15)}Vale a pena antecipar?</button>`
        : ''
    }`,
    h`<button class="btn back" data-action="dlg-close">Fechar</button>`,
  );
}
function dlgTxAnticipate() {
  const d = ui.dlg.d,
    transaction = S.finance.tx.find((item) => item.id === d.id);
  const installments = anticipationCandidates(d.groupId, d.fromDate),
    card = isCredit(accById(transaction?.accountId));
  return dlgWrap(
    h`<div class="head head-nowrap"><h2 id="dt">Antecipar parcelas</h2>${closeBtn}</div>
    ${
      card
        ? h`<p class="small muted">Selecione as parcelas e a data do registro. No cartão, a antecipação fica anotada sem criar pagamento nem alterar saldos; o pagamento da fatura continua sendo uma transferência separada.</p>`
        : h`<p class="small muted">Selecione as parcelas e a data em que foram pagas. Os meses originais permanecem; o pagamento será considerado no fluxo de caixa nessa data.</p>`
    }
    ${
      installments.length
        ? h`<form id="dlgform" class="form" data-form="dlg-txanticipate">
      ${dlgField(
        'Data da antecipação',
        h`<input id="f0" type="date" data-dlg="date" value="${d.date}" max="${today()}"
        required>`,
        'full',
      )}
      <fieldset class="finance-anticipation-list full"><legend
        class="small">Parcelas disponíveis</legend>${installments.map(
          (item) => h`<label class="row"><input
        type="checkbox" data-advance-id="${item.id}"><span
        class="grow">${item.desc || 'Parcela'} · ${shortDate(item.date)}</span><b>${money(item.cents)}</b></label>`,
        )}</fieldset>
    </form>`
        : h`<p class="fine">Não há parcelas futuras disponíveis para antecipar.</p>`
    }`,
    h`<button class="btn back" data-action="dlg-close">Cancelar</button>${
      installments.length
        ? h`<button
      class="btn primary" type="submit" form="dlgform">Confirmar antecipação</button>`
        : ''
    }`,
  );
}

export function registerFinanceDialogs() {
  Object.assign(DLG, {
    txbulk: dlgTxBulk,
    txdel: dlgTxDel,
    txanticipate: dlgTxAnticipate,
    'installment-summary': dlgInstallmentSummary,
    tx: dlgTx,
    'category-manager': dlgCategoryManager,
    'category-new': dlgCategoryNew,
    payinv: dlgPayInv,
    ...ACCOUNT_DIALOGS,
  });
}
