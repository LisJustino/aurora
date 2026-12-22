import { lastCategoryFor } from '../features/finance/month-plans.js';
import { h, raw } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { formatMoneyInput, parseMoney } from '../utils/currency.js';
import { MESES, pad, shortDate, today } from '../utils/dates.js';
import { newId } from '../utils/ids.js';
import { reportMonthStats } from '../features/finance/calculations.js';
import { budgetIncludesSubs } from '../features/finance/budget-scope.js';
import { matchCategoryRule } from '../features/finance/category-rules.js';
import {
  cleanStatementName,
  decodeStatement,
  isCardPayment,
  isPaymentReceived,
  keywordCategory,
  pickStatementAccount,
  statementOrigin,
  statementPlaceKey,
} from '../features/finance/statement-read.js';
import { ACTIONS } from './actions.js';
import { plural } from './core.js';
import { askDiscardDialog, closeBtn, createDialog, dlgClose, dlgField, dlgOpen, dlgWrap } from './dialogs.js';
import { moneyIn } from './finance-dialogs.js';
import {
  accById,
  accName,
  accountOptionLabel,
  byCategory,
  catMeta,
  isCredit,
  isPaid,
  outMeta,
  shiftMonth,
  ymLabel,
} from './finance-view.js';
import { CHANGES, FORMS, num } from './forms.js';
import { DLG } from './onboarding.js';
import { commit, createTrashRecord, moveRecordsToTrash, restoreTrashEntry } from './persistence.js';
import { render } from './render.js';
import { toast } from './samples-backup.js';
import { areaEmpty, cap, expenseTitle, money, fieldError } from './shell.js';
import { catNames, S, ui } from './state.js';
import { finMonthOf, finStartDay, thisFinMonth } from './finance-period.js';
import { normalizePayCode } from '../features/finance/extras.js';
import { copyText } from '../utils/clipboard.js';

// Finanças 2: lançamentos fixos, importação de extratos e relatórios
export const recList = () => S.finance.recurring || (S.finance.recurring = []);
export function reconcileRecurringTransactions() {
  const winners = new Map();
  S.finance.tx.forEach((transaction) => {
    if (!transaction.recId) return;
    const key = `${transaction.recId}:${transaction.date}`;
    const previous = winners.get(key);
    // A mesma fixa só pode gerar um lançamento por mês. Em duplicatas antigas,
    // preservamos o registro já quitado, quando houver um.
    if (!previous || (isPaid(transaction) && !isPaid(previous))) winners.set(key, transaction);
  });
  const next = S.finance.tx.filter(
    (transaction) => !transaction.recId || winners.get(`${transaction.recId}:${transaction.date}`) === transaction,
  );
  const changed = next.length !== S.finance.tx.length;
  if (changed) S.finance.tx = next;
  return changed;
}
export function genRecurring() {
  const F = S.finance,
    rs = F.recurring;
  if (!rs || !rs.length) return false;
  const hz = shiftMonth(today().slice(0, 7), 3);
  let ch = false;
  rs.forEach((r) => {
    const acc = accById(r.accountId);
    if (!acc || r.paused) return;
    let ym = r.lastYM ? shiftMonth(r.lastYM, 1) : r.startYM,
      g = 0;
    while (ym <= hz && (!r.endYM || ym <= r.endYM) && g++ < 60) {
      const dim = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5)), 0).getDate(),
        date = `${ym}-${pad(Math.min(r.day, dim))}`;
      if (!F.tx.some((transaction) => transaction.recId === r.id && transaction.date === date)) {
        const paid = isCredit(acc) ? true : ym === r.startYM && r.firstPaid !== undefined ? r.firstPaid : false;
        F.tx.push({
          id: newId(),
          type: r.type,
          accountId: r.accountId,
          category: r.category,
          desc: r.desc,
          cents: r.cents,
          date,
          ...(paid && !isCredit(acc) ? { settledDate: date } : {}),
          paid,
          createdAt: Date.now() + g,
          recId: r.id,
        });
      }
      r.lastYM = ym;
      ch = true;
      ym = shiftMonth(ym, 1);
    }
    delete r.firstPaid;
  });
  return ch;
}
export const recById = (id) => recList().find((r) => r.id === id);
const recWhen = (r) => `dia ${r.day} · ${accName(r.accountId)} · ${r.category}`;

// ferramentas da aba Lançamentos
export function finTools() {
  return h`<div class="fin-tools"><div class="row fin-tools-actions"><details class="task-menu fin-tools-menu">
      <summary class="btn sm" aria-label="Mais ações de movimentações">${icon('more', 16)}<span>Mais ações</span></summary>
      <div class="task-menu-panel" role="group" aria-label="Mais ações de movimentações">
        <button type="button" class="task-menu-item" data-action="tx-bulk">${icon('list', 15)}<span>Cadastrar vários</span></button>
        <button type="button" class="task-menu-item" data-action="fin-import-open">${icon('upload', 15)}<span>Importar extrato</span></button>
        <button type="button" class="task-menu-item" data-action="fin-csv" data-period="month">${icon('download', 15)}<span>Planilha
          do mês</span></button>
        <button type="button" class="task-menu-item" data-action="fin-csv" data-period="year">${icon('download', 15)}<span>Planilha
          do ano</span></button>
      </div>
    </details></div></div>`;
}
// fixas: lista e edição
function dlgRecurList() {
  const rs = recList();
  return dlgWrap(
    h`<div class="head head-nowrap"><h2 id="dt">Lançamentos fixos</h2>${closeBtn}</div>
    <p class="small muted">Contas e receitas que se repetem todo mês. O Aurora cria os próximos meses sozinho. Para criar uma, use Lançamento e escolha "Fixa mensal".</p>
    ${
      rs.length
        ? h`<ul class="list more">${rs.map(
            (r) => h`<li><button type="button" class="mrow"
      data-action="rec-edit" data-id="${r.id}"><span
      class="mk">${icon(catMeta({ type: r.type, category: r.category }).i, 20)}</span><span class="grow"><b><span
      class="${r.type === 'out' ? 'expense-name' : 'user-value'}">${r.type === 'out' ? expenseTitle(r.desc || r.category) : r.desc || r.category}</span>${r.paused ? ' · pausada' : ''}</b><small>${r.type === 'in' ? '+' : '−'}${money(r.cents)} · <span
      class="user-value">${recWhen(r)}</span></small></span>${icon('chevRight', 16)}</button></li>`,
          )}</ul>`
        : areaEmpty(
            'Nenhum lançamento fixo ainda.',
            'Se quiser, registre uma despesa ou receita mensal para acompanhar aqui.',
            h`<button
      type="button" class="btn primary"
      data-action="tx-new">${icon('plus', 16)}Criar lançamento fixo</button>`,
            'repeat',
            'h3',
          )
    }`,
    h`<button class="btn back" data-action="dlg-close">Fechar</button>`,
  );
}
function dlgRecur() {
  const d = ui.dlg.d,
    kind = d.kind,
    cats = catNames(kind),
    cl = cats.includes(d.category) ? cats : [d.category, ...cats],
    accs = S.finance.accounts;
  return dlgWrap(
    h`<div class="head head-nowrap"><h2 id="dt">Editar fixa</h2>${closeBtn}</div>
    <form id="dlgform" class="form" data-form="dlg-recur">
      ${dlgField(
        'Descrição',
        h`<input id="f0" type="text" data-dlg="desc" value="${d.desc}" maxlength="80"
        autocomplete="off">`,
        'full',
      )}
      ${dlgField(
        h`Valor (<span class="money">R$</span>)`,
        h`<input type="text" class="amt-in money-input"
        inputmode="decimal" data-dlg="amount" value="${formatMoneyInput(d.amount)}"
        required>`,
      )}${dlgField(
        'Dia do mês',
        h`<input type="number" min="1" max="31" data-dlg="day" value="${d.day}"
        inputmode="numeric">`,
      )}
      ${dlgField(
        'Categoria',
        h`<select data-dlg="category">${cl.map(
          (c) => h`<option
        class="${kind === 'out' ? 'expense-name' : 'user-value'}"
        value="${c}" ${c === d.category ? raw('selected') : ''}>${kind === 'out' ? expenseTitle(c) : c}</option>`,
        )}</select>`,
      )}${dlgField(
        'Conta',
        h`<select
        data-dlg="accountId">${accs.map(
          (a) => h`<option class="user-value"
        value="${a.id}" ${a.id === d.accountId ? raw('selected') : ''}>${accountOptionLabel(a)}</option>`,
        )}</select>`,
      )}
      ${
        kind === 'out'
          ? dlgField(
              'Código do boleto ou Pix (opcional)',
              h`<textarea data-dlg="payCode" rows="2" maxlength="600" autocomplete="off" spellcheck="false"
        class="user-value" placeholder="Cole aqui para copiar na hora de pagar">${d.payCode || ''}</textarea>`,
              'full',
            )
          : ''
      }
      <label class="row full form-choice-row"><input type="checkbox"
        data-dlg="future" ${d.future ? raw('checked') : ''}><span
        class="small"><b>Aplicar aos próximos já criados</b><br><span
        class="muted">Atualiza os meses futuros que ainda não foram pagos.</span></span></label>
      <label class="row full form-choice-row"><input type="checkbox"
        data-dlg="paused" ${d.paused ? raw('checked') : ''}><span class="small"><b>Pausar</b><br><span
        class="muted">Para de criar novos meses.</span></span></label>
      ${
        d.confirmDel
          ? h`<p class="notice warn full"
        role="alert">A fixa e os próximos meses ainda não pagos irão para a lixeira por 30 dias. Os meses já pagos ficam. Toque em "Confirmar exclusão".</p>`
          : ''
      }
    </form>`,
    h`<button type="button" class="btn danger back"
      data-action="rec-del">${d.confirmDel ? 'Confirmar exclusão' : icon('trash', 18)}</button><button
      class="btn primary" type="submit" form="dlgform">Salvar</button>`,
  );
}

// importar extrato (CSV / OFX)
// Categoria sugerida e de onde ela veio: 'rule' (regra criada), 'last' (como da última vez), 'guess' ou 'default'.
export function guessCategoryInfo(desc, kind) {
  const names = catNames(kind);
  const known = (category, source) => (category && names.includes(category) ? { category, source } : null);
  const place = statementPlaceKey(desc);
  // O lançamento mais recente com o mesmo nome manda: se a pessoa trocou a categoria, a próxima vem trocada.
  return (
    known(matchCategoryRule(desc, kind, S.settings.prefs.financeCategoryRules)?.category, 'rule') ||
    known(lastCategoryFor(S.finance.tx, desc, kind), 'last') ||
    known(place.length >= 4 ? lastPlaceCategory(place, kind) : '', 'last') ||
    known(knownPlaceCategory(desc, kind, names), 'guess') || {
      category: names.find((name) => /outro/i.test(name)) || names[0],
      source: 'default',
    }
  );
}
// O limite do mês vale para a categoria exata, então a subcategoria só é sugerida a quem já separa os gastos assim.
function knownPlaceCategory(text, kind, names) {
  const category = keywordCategory(text, kind, names);
  const parent = category.split(' > ')[0];
  if (parent === category || !names.includes(parent)) return category;
  const splits = S.finance.tx.some((tx) => tx.type === kind && tx.category?.startsWith(`${parent} > `));
  return S.finance.budgets[category] ||
    (splits && (!S.finance.budgets[parent] || budgetIncludesSubs(S.settings.prefs.financeBudgetSettings, parent)))
    ? category
    : parent;
}
function lastPlaceCategory(place, kind) {
  let best = null;
  for (const tx of S.finance.tx) {
    if (tx.type !== kind || !tx.category || !tx.desc) continue;
    const other = statementPlaceKey(tx.desc);
    if (other.length < 4 || !(other === place || ` ${place} `.includes(` ${other} `))) continue;
    if (!best || tx.date > best.date) best = tx;
  }
  return best?.category || '';
}
export const guessCategory = (desc, kind) => guessCategoryInfo(desc, kind).category;

// Prévia do extrato. `statement` traz as funções de leitura, carregadas só quando alguém escolhe um arquivo.
let statement;
const CARD_PREFIX = 'cartao:';
const creditCards = () => S.finance.accounts.filter(isCredit);
const payableCards = (d, row) => (row.kind === 'out' && !isCredit(accById(d.accountId)) ? creditCards() : []);
const rowChoices = (d, row) => [
  ...catNames(row.kind),
  ...payableCards(d, row).map((card) => `${CARD_PREFIX}${card.id}`),
];
export function impRecalc(d) {
  const onCard = isCredit(accById(d.accountId));
  const bank = accById(d.accountId)?.bank;
  d.rows.forEach((r) => {
    const amount = d.invert ? -r.cents : r.cents;
    r.kind = amount > 0 ? 'in' : 'out';
    r.abs = Math.abs(amount);
    // Pagar a fatura não é um gasto novo: as compras já contam no cartão. Vira transferência para ele.
    const cards = payableCards(d, r);
    r.invoice = cards.length > 0 && isCardPayment(r.raw);
    r.received = onCard && r.kind === 'in' && isPaymentReceived(r.raw);
    if (!r.touched || !rowChoices(d, r).includes(r.cat)) {
      r.touched = false;
      const sameBank = cards.filter((card) => bank && card.bank === bank);
      const card = cards.length === 1 ? cards[0] : sameBank.length === 1 ? sameBank[0] : null;
      const guess = guessCategoryInfo(r.desc, r.kind);
      const fallback = guess.source === 'default' ? knownPlaceCategory(r.raw, r.kind, catNames(r.kind)) : '';
      r.cat = r.invoice ? `${CARD_PREFIX}${(card || cards[0]).id}` : fallback || guess.category;
      // Sem pista nenhuma, a linha vai para o começo da lista e espera a escolha da pessoa.
      r.unsure = r.invoice ? !card : guess.source === 'default' && !fallback;
    }
  });
  const repeats = statement.markStatementRepeats(
    d.rows.map((r) => ({
      accountId: d.accountId,
      date: r.date,
      cents: r.abs,
      type: r.invoice ? 'tr' : r.kind,
      desc: r.desc,
    })),
    S.finance.tx,
  );
  d.rows.forEach((r, index) => {
    r.repeat = repeats[index];
    r.on = !r.repeat && !r.received;
  });
}
// Trocar a categoria de um lugar vale para as outras linhas do mesmo lugar que ainda não foram mexidas.
export function impSpreadCategory(d, index) {
  const row = d.rows[index];
  if (!row) return;
  row.touched = true;
  const place = statementPlaceKey(row.desc);
  if (place.length < 4) return;
  d.rows.forEach((other) => {
    if (other.touched || other.kind !== row.kind || other.invoice !== row.invoice) return;
    if (statementPlaceKey(other.desc) === place) other.cat = row.cat;
  });
}
const rowNote = (r) =>
  r.repeat
    ? ' · parece já lançado'
    : r.received
      ? ' · pagamento da fatura, entra pela conta'
      : r.invoice
        ? ' · paga a fatura, não conta como gasto'
        : '';
function dlgImport2() {
  const d = ui.dlg.d,
    selected = d.rows.filter((r) => r.on),
    n = selected.length;
  const totals = { in: 0, out: 0 };
  selected.forEach((r) => {
    if (!r.cat.startsWith(CARD_PREFIX)) totals[r.kind] += r.abs;
  });
  const repeats = d.rows.filter((r) => r.repeat).length;
  const indexed = d.rows.map((r, i) => ({ r, i }));
  const waiting = indexed.filter(({ r }) => r.unsure && !r.repeat && !r.received);
  const ready = indexed.filter((item) => !waiting.includes(item));
  const option = (value, label, current) =>
    h`<option class="user-value" value="${value}" ${value === current ? raw('selected') : ''}>${label}</option>`;
  const line = ({ r, i }) => h`<li><label class="row import-row-label"><input type="checkbox"
        data-dlg="rows.${i}.on" ${r.on ? raw('checked') : ''} aria-label="Importar ${r.desc}"><span class="grow"><b
        class="ellip ${r.kind === 'out' ? 'expense-name' : 'user-value'}">${r.kind === 'out' ? expenseTitle(r.desc) : r.desc}</b><span
        class="small muted">${shortDate(r.date)}${rowNote(r)}</span></span><span
        class="amt ${r.kind}">${r.kind === 'in' ? '+' : '−'}${money(r.abs)}</span></label>
      ${
        r.on
          ? h`<select class="impcat" data-dlg="rows.${i}.cat"
        aria-label="Categoria de ${r.desc}">${catNames(r.kind).map((c) => option(c, c, r.cat))}${payableCards(d, r).map(
          (card) => option(`${CARD_PREFIX}${card.id}`, `Pagar fatura: ${accountOptionLabel(card)}`, r.cat),
        )}</select>`
          : ''
      }</li>`;
  const group = (title, help, rows) =>
    rows.length
      ? h`<section class="imp-group"><h3>${title} <span class="muted">${rows.length}</span></h3>${
          help ? h`<p class="small muted">${help}</p>` : ''
        }<ul class="list imp">${rows.map(line)}</ul></section>`
      : '';
  return dlgWrap(
    h`<div class="head head-nowrap"><h2 id="dt">Importar extrato</h2>${closeBtn}</div>
    <p class="small muted" role="status"
      aria-live="polite">${n} de ${d.rows.length} selecionados · despesas ${money(totals.out)} · receitas ${money(totals.in)}${
        repeats
          ? `. ${repeats} ${plural(repeats, 'parece já lançado e ficou desmarcado', 'parecem já lançados e ficaram desmarcados')}`
          : ''
      }.</p>
    ${
      d.truncated
        ? h`<p class="notice warn full"
      role="status">O arquivo tem mais de 500 lançamentos. A prévia inclui os primeiros 500; importe o restante em outro arquivo para não deixar registros de fora.</p>`
        : ''
    }
    <div class="form">${dlgField(
      'Importar para',
      h`<select
      data-dlg="accountId">${S.finance.accounts.map((a) => option(a.id, accountOptionLabel(a), d.accountId))}</select>`,
      'full',
    )}
      <label class="row full form-choice-row"><input type="checkbox"
        data-dlg="invert" ${d.invert ? raw('checked') : ''}><span
        class="small"><b>Trocar entradas e saídas</b><br><span
        class="muted">Marque se as compras aparecem com sinal de mais.</span></span></label></div>
    ${group('Escolha a categoria', 'O Aurora não reconheceu estes. Na próxima vez, ele lembra.', waiting)}
    ${group(waiting.length ? 'Já separados' : 'Lançamentos', '', ready)}`,
    h`<button class="btn back" data-action="dlg-close">Cancelar</button><button class="btn primary"
      data-action="imp-apply" ${n ? '' : raw('disabled')}>Importar ${n ? '(' + n + ')' : ''}</button>`,
  );
}
function dlgImportStart() {
  return dlgWrap(
    h`<div class="head head-nowrap"><h2 id="dt">Trazer do banco</h2>${closeBtn}</div>
    <p>Em vez de digitar gasto por gasto, traga o extrato ou a fatura inteira de uma vez.</p>
    <ol class="imp-steps">
      <li>Abra o app ou o site do seu banco e procure por “Exportar extrato”.</li>
      <li>Escolha o formato <b>OFX</b>. Se não houver, use CSV.</li>
      <li>Salve o arquivo no aparelho e escolha aqui embaixo.</li>
    </ol>
    <p class="small muted">Você confere tudo antes de salvar. O arquivo é lido no seu aparelho e não é guardado.</p>`,
    h`<button class="btn back" data-action="dlg-close">Agora não</button><label class="btn primary fin-import-action">${icon('upload', 16)}Escolher arquivo<input
      type="file" class="sr" data-change="fin-import" aria-label="Escolher arquivo do extrato, OFX ou CSV"></label>`,
  );
}

// comparar meses
const monthOpts = () => Array.from({ length: 12 }, (_, i) => shiftMonth(thisFinMonth(), -i));
export function finCompare() {
  const A = ui.cmpA || ui.finMonth,
    B = ui.cmpB || shiftMonth(A, -1);
  const sa = reportMonthStats(S.finance.tx, A, accById, ui.repBasis, finStartDay());
  const sb = reportMonthStats(S.finance.tx, B, accById, ui.repBasis, finStartDay());
  const ca = Object.fromEntries(byCategory(sa.tx, 'out')),
    cb = Object.fromEntries(byCategory(sb.tx, 'out'));
  const names = [...new Set([...Object.keys(ca), ...Object.keys(cb)])]
      .sort((x, y) => Math.max(cb[y] || 0, ca[y] || 0) - Math.max(cb[x] || 0, ca[x] || 0))
      .slice(0, 8),
    mx = Math.max(1, ...names.map((n) => Math.max(ca[n] || 0, cb[n] || 0)));
  const dl = (a, b, good) => {
    if (!b && !a) return '—';
    const d = a - b,
      p = b ? Math.round((d / b) * 100) : null;
    return h`<span
      class="cmp-delta ${d === 0 ? 'muted' : d > 0 === good ? 'okc' : 'err'}"><span>${d > 0 ? '+' : d < 0 ? '−' : ''}${money(Math.abs(d))}</span>${p !== null ? h`<small class="cmp-pct">(${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(p)}%)</small>` : ''}</span>`;
  };
  const sel = (k, v) =>
    h`<select data-change="cmp-${k}"
      aria-label="Mês ${k === 'a' ? 'principal' : 'de comparação'}">${monthOpts().map(
        (m) => h`<option
      value="${m}" ${m === v ? raw('selected') : ''}>${cap(ymLabel(m))}</option>`,
      )}</select>`;
  return h`<section class="card"><h2>Comparar meses</h2>
    <div class="form">${dlgField('Mês', sel('a', A))}${dlgField('Comparar com', sel('b', B))}</div>
    <div class="finance-compare-table-wrap" role="region" aria-label="Comparação dos valores dos meses selecionados"
      tabindex="0"><table
      class="cmp"><thead><tr><th></th><th>${MESES[Number(A.slice(5)) - 1]}</th><th>${MESES[Number(B.slice(5)) - 1]}</th><th>Diferença</th></tr></thead><tbody>
      <tr><td>Receitas</td><td>${money(sa.inAll)}</td><td>${money(sb.inAll)}</td><td>${dl(sa.inAll, sb.inAll, true)}</td></tr>
      <tr><td>Despesas</td><td>${money(sa.outAll)}</td><td>${money(sb.outAll)}</td><td>${dl(sa.outAll, sb.outAll, false)}</td></tr>
      <tr><td>Resultado</td><td>${money(sa.inAll - sa.outAll)}</td><td>${money(sb.inAll - sb.outAll)}</td><td>${dl(sa.inAll - sa.outAll, sb.inAll - sb.outAll, true)}</td></tr></tbody></table></div>
    ${
      names.length
        ? h`<div class="f"><span class="lbl">Despesas por categoria</span><ul class="list cmpl">${names.map(
            (n) => h`<li><div class="grow"><div class="row finance-compare-row"><b
              class="expense-name">${expenseTitle(n)}</b><span
              class="small">${dl(ca[n] || 0, cb[n] || 0, false)}</span></div>
      <div class="pair" aria-hidden="true"><span
        style="width:${((ca[n] || 0) / mx) * 100}%;background:${outMeta(n).c}"></span></div><div class="pair b"
        aria-hidden="true"><span style="width:${((cb[n] || 0) / mx) * 100}%;background:${outMeta(n).c}"></span></div>
      <div class="small muted">${money(ca[n] || 0)} · ${money(cb[n] || 0)}</div></div></li>`,
          )}</ul><p class="fine">Barra cheia: ${cap(ymLabel(A))}. Barra clara: ${cap(ymLabel(B))}.</p></div>`
        : areaEmpty(
            'Nenhuma despesa para comparar.',
            'Quando houver despesas nos períodos selecionados, a comparação por categoria aparecerá aqui.',
            h`<button type="button" class="btn primary" data-action="tx-new">${icon('plus', 16)}Criar despesa</button>`,
            'pie',
            'h3',
            'finance-compare-empty',
          )
    }
    </section>`;
}

export function registerFinanceExtras() {
  Object.assign(DLG, { recurlist: dlgRecurList, recur: dlgRecur, impfin: dlgImport2, impstart: dlgImportStart });
  Object.assign(ACTIONS, {
    'rec-list': () => dlgOpen('recurlist', {}),
    'fin-import-open': () => {
      if (!S.finance.accounts.length) return toast('Crie uma conta antes de importar.', 'info');
      dlgOpen('impstart', {});
    },
    'fin-back-done': (el) => {
      const t = S.finance.tx.find((item) => item.id === el.dataset.id);
      if (!t?.back || t.back.done) return;
      t.back = { ...t.back, done: true };
      commit('finance');
      toast('Marcado como devolvido.', 'success');
    },
    'fin-copy-code': async (el) => {
      const code = recById(el.dataset.id)?.payCode;
      if (!code) return;
      toast((await copyText(code)) ? 'Código copiado.' : 'Não consegui copiar o código.', 'info');
    },
    'rec-edit': (el) => {
      const r = recById(el.dataset.id);
      if (r)
        dlgOpen('recur', {
          id: r.id,
          kind: r.type,
          desc: r.desc || '',
          amount: moneyIn(r.cents),
          day: r.day,
          category: r.category,
          accountId: r.accountId,
          future: true,
          paused: !!r.paused,
          payCode: r.payCode || '',
        });
    },
    'rec-del': () => {
      const d = ui.dlg.d;
      if (!d.confirmDel && ui.dlg.dirty) {
        const original = JSON.parse(ui.dlg.initial);
        original.confirmDel = true;
        askDiscardDialog(createDialog('recur', original));
        return;
      }
      if (!d.confirmDel) {
        d.confirmDel = true;
        ui.dlg.dirty = false;
        render();
        return;
      }
      const recurring = recById(d.id);
      if (!recurring) return dlgClose();
      const pendingTransactions = S.finance.tx.filter(
        (transaction) => transaction.recId === d.id && !isPaid(transaction) && transaction.date >= today(),
      );
      const records = [
        createTrashRecord('finance.recurring', recurring.id, S.finance.recurring.indexOf(recurring), recurring),
        ...pendingTransactions.map((transaction) =>
          createTrashRecord('finance.tx', transaction.id, S.finance.tx.indexOf(transaction), transaction),
        ),
      ];
      const entry = moveRecordsToTrash(
        `Fixa financeira: ${recurring.desc || recurring.category}`,
        records,
        ['finance'],
        () => {
          S.finance.recurring = recList().filter((item) => item.id !== recurring.id);
          const ids = new Set(pendingTransactions.map((transaction) => transaction.id));
          S.finance.tx = S.finance.tx.filter((transaction) => !ids.has(transaction.id));
          ui.dlg = null;
        },
      );
      if (entry) toast('Fixa movida para a lixeira.', 'action', () => restoreTrashEntry(entry.id));
    },
    'imp-apply': () => {
      const d = ui.dlg.d,
        ids = [];
      d.rows
        .filter((r) => r.on)
        .forEach((r, i) => {
          const id = newId();
          ids.push(id);
          const account = accById(d.accountId),
            paid = isCredit(account) || r.date <= today(),
            card = r.cat.startsWith(CARD_PREFIX) ? accById(r.cat.slice(CARD_PREFIX.length)) : null;
          if (card) {
            S.finance.tx.push({
              id,
              type: 'tr',
              accountId: d.accountId,
              toAccountId: card.id,
              category: 'Transferência',
              desc: 'Pagamento da fatura',
              cents: r.abs,
              date: r.date,
              paid,
              createdAt: Date.now() + i,
            });
            return;
          }
          S.finance.tx.push({
            id,
            type: r.kind,
            accountId: d.accountId,
            category: r.cat,
            desc: r.desc,
            cents: r.abs,
            date: r.date,
            ...(paid && account && !isCredit(account) ? { settledDate: r.date } : {}),
            paid,
            createdAt: Date.now() + i,
          });
        });
      const mo = d.rows
        .filter((r) => r.on)
        .map((r) => r.date)
        .sort()
        .pop();
      if (mo) ui.finMonth = finMonthOf(mo);
      ui.dlg = null;
      commit('finance');
      toast(
        `${ids.length} ${plural(ids.length, 'lançamento importado', 'lançamentos importados')}${d.truncated ? '. O restante do arquivo não foi incluído; importe-o em partes.' : '.'}`,
        'action',
        () => {
          S.finance.tx = S.finance.tx.filter((t) => !ids.includes(t.id));
          commit('finance');
        },
      );
    },
  });
  Object.assign(FORMS, {
    'dlg-recur': () => {
      const d = ui.dlg.d,
        r = recById(d.id),
        cents = parseMoney(d.amount),
        day = Math.round(num(d.day));
      if (!r) return dlgClose();
      if (!(cents > 0)) return fieldError('Informe um valor maior que zero.', '[name="amount"]');
      if (!(day >= 1 && day <= 31)) return toast('O dia deve ser de 1 a 31.', 'error');
      Object.assign(r, {
        desc: d.desc.trim().slice(0, 80),
        cents,
        day,
        category: d.category,
        accountId: d.accountId,
        paused: !!d.paused,
      });
      const payCode = r.type === 'out' ? normalizePayCode(d.payCode) : '';
      if (payCode) r.payCode = payCode;
      else delete r.payCode;
      if (d.future)
        S.finance.tx.forEach((t) => {
          if (t.recId === r.id && !isPaid(t) && t.date >= today()) {
            const dim = new Date(Number(t.date.slice(0, 4)), Number(t.date.slice(5, 7)), 0).getDate();
            Object.assign(t, {
              desc: r.desc,
              cents,
              category: r.category,
              accountId: r.accountId,
              date: `${t.date.slice(0, 7)}-${pad(Math.min(day, dim))}`,
            });
          }
        });
      ui.dlg = null;
      genRecurring();
      commit('finance');
      toast('Fixa atualizada.', 'success');
    },
  });
  Object.assign(CHANGES, {
    'fin-import': async (el) => {
      const f = el.files && el.files[0];
      el.value = '';
      if (!f) return;
      if (f.size > 2 * 1024 * 1024) return toast('Arquivo grande demais (máx. 2 MB).', 'error');
      if (!S.finance.accounts.length) return toast('Crie uma conta antes de importar.', 'info');
      let text = '';
      try {
        text = decodeStatement(await f.arrayBuffer());
      } catch (e) {
        return toast('Não consegui ler o arquivo.', 'error');
      }
      try {
        statement = await import('../features/finance/statement.js');
      } catch (error) {
        console.error('Aurora: não foi possível carregar a leitura de extratos.', error);
        toast('Não foi possível preparar a leitura do extrato. Tente novamente.', 'info');
        return;
      }
      const parsed = statement.parseStatement(text, f.name);
      if (!parsed.transactions.length)
        return toast(
          'Não encontrei lançamentos nesse arquivo. Baixe o extrato em OFX ou CSV; PDF não funciona.',
          'error',
        );
      const origin = statementOrigin(text);
      const acc = pickStatementAccount(S.finance.accounts, origin, isCredit),
        d = {
          accountId: acc.id,
          // Fatura em CSV costuma trazer as compras como valores positivos.
          invert:
            isCredit(acc) && parsed.transactions.filter((r) => r.cents > 0).length > parsed.transactions.length / 2,
          truncated: parsed.truncated,
          rows: parsed.transactions.map((r) => ({ ...r, raw: r.desc, desc: cleanStatementName(r.desc).slice(0, 80) })),
        };
      impRecalc(d);
      dlgOpen('impfin', d);
    },
  });
  Object.assign(CHANGES, {
    'cmp-a': (el) => {
      ui.cmpA = el.value;
      ui.cmpB = ui.cmpB && ui.cmpB !== el.value ? ui.cmpB : shiftMonth(el.value, -1);
      render();
    },
    'cmp-b': (el) => {
      ui.cmpB = el.value;
      render();
    },
  });
}
