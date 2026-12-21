import { parseMoney } from '../utils/currency.js';
import { isDay, today, pk, addMonths } from '../utils/dates.js';
import { newId } from '../utils/ids.js';
import { composeDescWithTags, parseQuickFinanceEntry } from '../features/finance/quick-entry.js';
import { matchCategoryRule } from '../features/finance/category-rules.js';
import { plural } from './core.js';
import { dlgClose } from './dialogs.js';
import {
  anticipationCandidates,
  prepareTransactionDialogForAnother,
  recentTransactionDefaults,
} from './finance-dialogs.js';
import { recList, genRecurring, guessCategory, guessCategoryInfo } from './finance-extras.js';
import { isCredit, isPaid, accById, accountDisplayName } from './finance-view.js';
import { resolveNew } from './onboarding.js';
import { commit } from './persistence.js';
import { toast } from './samples-backup.js';
import { brl, fieldError, vibrateFeedback } from './shell.js';
import { S, ui, catNames } from './state.js';
import { finMonthOf } from './finance-period.js';
import { backFromDialog } from '../features/finance/extras.js';
import { renumberInstallments, resizeInstallments } from '../features/finance/installment-resize.js';

// O que o leitor do "+" (capture-read.js) precisa de Finanças para montar a prévia.
export const CAPTURE_FINANCE_TOOLS = {
  accountDisplayName: (account) => accountDisplayName(account),
  guessCategory: (...args) => guessCategory(...args),
  guessCategoryInfo: (...args) => guessCategoryInfo(...args),
  isCredit: (account) => isCredit(account),
  recentTransactionDefaults: (kind) => recentTransactionDefaults(kind),
};

export function saveQuickFinanceEntryText(
  rawText,
  { focusSelector = '#finance-quick-input', silentInvalid = false, onSaved = null } = {},
) {
  const outDefaults = recentTransactionDefaults('out');
  const inDefaults = recentTransactionDefaults('in');
  const parsed = parseQuickFinanceEntry(rawText, {
    todayIso: today(),
    accounts: S.finance.accounts,
    accountDisplayName,
    isCredit,
    guessCategory,
    defaultOutAccountId: outDefaults.accountId,
    defaultInAccountId: inDefaults.accountId,
  });
  if (!parsed.valid) {
    if (!silentInvalid && !parsed.empty && parsed.error) toast(parsed.error, 'info');
    return false;
  }
  const createdIds = [];
  const gid = parsed.installments > 1 ? newId() : undefined;
  for (let index = 0; index < parsed.installments; index++) {
    const part =
      parsed.installments > 1
        ? Math.floor(parsed.cents / parsed.installments) +
          (index === 0 ? parsed.cents - Math.floor(parsed.cents / parsed.installments) * parsed.installments : 0)
        : parsed.cents;
    const txDate = addMonths(parsed.date, index);
    const paid = parsed.isCreditAccount ? true : index === 0 ? parsed.paid : false;
    const id = newId();
    createdIds.push(id);
    S.finance.tx.push({
      id,
      type: parsed.kind,
      accountId: parsed.accountId,
      category: parsed.category,
      desc:
        parsed.installments > 1
          ? composeDescWithTags(`${parsed.cleanDesc} (${index + 1}/${parsed.installments})`, parsed.tags)
          : parsed.desc,
      cents: part,
      date: txDate,
      ...(paid && !parsed.isCreditAccount ? { settledDate: txDate <= today() ? txDate : today() } : {}),
      paid,
      ...(gid ? { groupId: gid } : {}),
      createdAt: Date.now() + index,
    });
  }
  ui.finMonth = finMonthOf(parsed.date);
  commit('finance');
  vibrateFeedback('success');
  const label = parsed.kind === 'in' ? 'Receita' : 'Despesa';
  const summary = `${label} registrada: ${parsed.cleanDesc} · ${brl(parsed.cents)}.`;
  const undo = () => {
    const idSet = new Set(createdIds);
    S.finance.tx = S.finance.tx.filter((item) => !idSet.has(item.id));
    commit('finance');
  };
  // Quem registra várias coisas de uma vez mostra um aviso só e junta os desfazeres.
  if (onSaved) onSaved(undo);
  else toast(summary, 'action', undo);
  if (focusSelector) {
    requestAnimationFrame(() => document.querySelector(focusSelector)?.focus({ preventScroll: true }));
  }
  // Devolve a frase do que foi registrado: a folha do "+" mostra na lista do que entrou agora.
  return summary;
}

export const FINANCE_TRANSACTION_FORMS = {
  'dlg-txanticipate': () => {
    const d = ui.dlg.d,
      eligible = anticipationCandidates(d.groupId, d.fromDate);
    const selectedIds = new Set(
      Array.from(document.querySelectorAll('#dlg [data-advance-id]:checked')).map((input) => input.dataset.advanceId),
    );
    const selected = eligible.filter((transaction) => selectedIds.has(transaction.id));
    if (!isDay(d.date) || d.date > today())
      return fieldError('Informe uma data válida de antecipação, até hoje.', '[data-dlg="date"]');
    if (!selected.length || selected.length !== selectedIds.size)
      return toast('Selecione uma ou mais parcelas disponíveis.', 'error');
    const card = isCredit(accById(selected[0].accountId));
    const previous = selected.map((transaction) => ({
      transaction,
      paid: Object.hasOwn(transaction, 'paid') ? transaction.paid : undefined,
      settledDate: Object.hasOwn(transaction, 'settledDate') ? transaction.settledDate : undefined,
      anticipatedDate: Object.hasOwn(transaction, 'anticipatedDate') ? transaction.anticipatedDate : undefined,
    }));
    selected.forEach((transaction) => {
      transaction.anticipatedDate = d.date;
      if (!card) {
        transaction.paid = true;
        transaction.settledDate = d.date;
      }
    });
    ui.dlg = null;
    commit('finance');
    toast(
      `${selected.length} ${plural(selected.length, 'parcela antecipada', 'parcelas antecipadas')}.`,
      'action',
      () => {
        previous.forEach(({ transaction, paid, settledDate, anticipatedDate }) => {
          if (paid === undefined) delete transaction.paid;
          else transaction.paid = paid;
          if (settledDate === undefined) delete transaction.settledDate;
          else transaction.settledDate = settledDate;
          if (anticipatedDate === undefined) delete transaction.anticipatedDate;
          else transaction.anticipatedDate = anticipatedDate;
        });
        commit('finance');
      },
    );
  },
  'finance-quick-add': (f) => {
    const input = f.querySelector('#finance-quick-input');
    const rawText = input?.value || '';
    const saved = saveQuickFinanceEntryText(rawText, { focusSelector: '#finance-quick-input' });
    if (!saved) input?.focus();
  },
  'dlg-tx': () => {
    const d = ui.dlg.d,
      continueAfterSave = !ui.dlg.d.id && ui.dlg.d.continueAfterSave === true;
    delete d.continueAfterSave;
    const cents = parseMoney(d.amount),
      tr = d.kind === 'tr',
      acc = accById(d.accountId);
    if (!(cents > 0)) return fieldError('Informe um valor maior que zero.', '[data-dlg="amount"]');
    if (!['out', 'in', 'tr'].includes(d.kind)) return toast('Escolha um tipo de lançamento válido.', 'info');
    if (!tr && !resolveNew(d.kind === 'in' ? 'in' : 'out', d, 'category')) return;
    if (!acc) return toast('Escolha uma conta.', 'info');
    if (tr && (!d.toAccountId || d.toAccountId === d.accountId))
      return toast('Escolha duas contas diferentes.', 'info');
    if (!isDay(d.date)) return fieldError('Informe a data.', '[name="date"]');
    if (tr && d.date > today())
      return toast('Uma transferência futura não pode ser registrada como realizada.', 'error');
    if (!tr && !isCredit(acc) && d.date > today() && d.paid)
      return toast('Para um lançamento futuro, desmarque a opção de pagamento realizado.', 'info');
    if (!tr && !isCredit(acc) && d.paid && (!isDay(d.settledDate) || d.settledDate > today())) {
      return fieldError('Informe uma data válida de pagamento ou recebimento, até hoje.', '[name="settledDate"]');
    }
    if (!d.id && d.repeat === 'parcel') {
      const currentInstallment = Number(d.currentInstallment),
        totalInstallments = Number(d.times),
        installmentAmountMode = d.installmentAmountMode || 'total';
      if (!Number.isInteger(totalInstallments) || totalInstallments < 2 || totalInstallments > 60)
        return fieldError('Informe um total entre 2 e 60 parcelas.', '[name="times"]');
      if (!Number.isInteger(currentInstallment) || currentInstallment < 1 || currentInstallment > totalInstallments)
        return toast('A parcela atual deve estar entre 1 e o total de parcelas.', 'info');
      if (!['total', 'installment'].includes(installmentAmountMode))
        return toast('Escolha como informar o valor do parcelamento.', 'info');
      if (installmentAmountMode === 'total' && cents < totalInstallments) {
        return fieldError('O valor total precisa ser de pelo menos R$ 0,01 por parcela.', '[data-dlg="amount"]');
      }
    }
    const totalInstallments = d.repeat === 'parcel' ? Number(d.times) : 1;
    const firstInstallment = d.repeat === 'parcel' ? Number(d.currentInstallment) : 1;
    const interestInput =
      d.kind === 'out' && (d.id ? d.groupId : d.repeat === 'parcel') ? String(d.interest || '').trim() : '';
    const interestCents = interestInput ? parseMoney(interestInput) : undefined;
    const installmentCents =
      d.repeat === 'parcel' && d.installmentAmountMode !== 'installment'
        ? Math.floor(cents / totalInstallments) + (firstInstallment === 1 ? cents % totalInstallments : 0)
        : cents;
    if (
      interestInput &&
      (!Number.isSafeInteger(interestCents) || interestCents < 0 || interestCents > installmentCents)
    ) {
      return fieldError('Informe juros válidos, entre zero e o valor da parcela.', '[data-dlg="interest"]');
    }
    const canGoBack = d.kind === 'out' && (d.id ? !d.groupId && !d.recId : d.repeat === 'none');
    const backResult = canGoBack ? backFromDialog(d, cents, parseMoney) : { back: null };
    if (backResult.error) return toast(backResult.error, 'info');
    const back = backResult.back;
    const matchedRule =
      !d.id && !d.categoryTouched && !tr
        ? matchCategoryRule(d.desc, d.kind, S.settings.prefs.financeCategoryRules)
        : null;
    const category = matchedRule && catNames(d.kind).includes(matchedRule.category) ? matchedRule.category : d.category;
    const base = {
      type: d.kind,
      accountId: d.accountId,
      category: tr ? 'Transferência' : category,
      desc: composeDescWithTags(d.desc, d.tags),
    };
    if (tr) base.toAccountId = d.toAccountId;
    const paid = tr || isCredit(acc) ? true : !!d.paid;
    const settledDate = !tr && !isCredit(acc) && paid ? d.settledDate : '';
    if (d.id) {
      const t = S.finance.tx.find((x) => x.id === d.id);
      if (!t) return dlgClose();
      // Se a série não aceitar a mudança, volta tudo como estava e mostra o erro junto ao campo.
      const snapshot = S.finance.tx.map((x) => ({ ...x }));
      const failSeries = (message, selector) => {
        S.finance.tx = snapshot;
        return fieldError(message, selector);
      };
      Object.assign(t, base, { cents, date: d.date, paid });
      if (d.groupId && d.times) {
        const resized = resizeInstallments(S.finance.tx, d.groupId, Number(d.times), {
          isPaid,
          isCredit: (item) => isCredit(accById(item.accountId)),
          newId,
        });
        if (resized.error) return failSeries(resized.error, '[name="times"]');
        S.finance.tx = resized.tx;
        const renumbered = renumberInstallments(S.finance.tx, d.groupId, d.id, Number(d.currentInstallment));
        if (renumbered.error) return failSeries(renumbered.error, '[name="currentInstallment"]');
      }
      if (!tr) delete t.toAccountId;
      if (base.type === 'out' && d.groupId && interestCents !== undefined) t.interestCents = interestCents;
      else delete t.interestCents;
      if (base.type !== 'out' || (!isCredit(acc) && !paid)) delete t.anticipatedDate;
      if (settledDate) t.settledDate = settledDate;
      else delete t.settledDate;
      if (back) t.back = back;
      else if (canGoBack || base.type !== 'out') delete t.back;
      ui.finMonth = finMonthOf(d.date);
      ui.dlg = null;
      commit('finance');
      return toast('Lançamento atualizado.', 'success');
    }
    if (d.repeat === 'fixed' && !tr) {
      const r = {
        id: newId(),
        type: d.kind,
        accountId: d.accountId,
        category: base.category,
        desc: base.desc,
        cents,
        day: pk(d.date).getDate(),
        startYM: d.date.slice(0, 7),
        lastYM: null,
        firstPaid: paid,
      };
      recList().push(r);
      genRecurring();
      ui.finMonth = finMonthOf(d.date);
      if (continueAfterSave) {
        prepareTransactionDialogForAnother(d, base.category);
        commit('finance');
        toast('Fixa criada. Você já pode cadastrar outra.', 'success');
        return;
      }
      ui.dlg = null;
      commit('finance');
      toast('Fixa criada. Os próximos meses aparecem sozinhos.', 'success');
      return;
    }
    const installmentsToCreate = totalInstallments - firstInstallment + 1;
    const gid = totalInstallments > 1 ? newId() : undefined;
    for (let offset = 0; offset < installmentsToCreate; offset++) {
      const installmentNumber = firstInstallment + offset;
      const part =
        d.repeat === 'parcel'
          ? d.installmentAmountMode === 'installment'
            ? cents
            : Math.floor(cents / totalInstallments) +
              (installmentNumber === 1 ? cents - Math.floor(cents / totalInstallments) * totalInstallments : 0)
          : cents;
      const installmentDate = addMonths(d.date, offset);
      const installmentPaid = isCredit(acc) ? true : offset === 0 ? paid : false;
      S.finance.tx.push({
        id: newId(),
        ...base,
        cents: part,
        date: installmentDate,
        paid: installmentPaid,
        ...(!isCredit(acc) && installmentPaid ? { settledDate: offset === 0 ? settledDate : installmentDate } : {}),
        ...(interestCents !== undefined ? { interestCents: offset === 0 ? interestCents : 0 } : {}),
        createdAt: Date.now() + offset,
        ...(back ? { back } : {}),
        ...(totalInstallments > 1
          ? { groupId: gid, desc: `${base.desc || base.category} (${installmentNumber}/${totalInstallments})` }
          : {}),
      });
    }
    ui.finMonth = finMonthOf(d.date);
    if (continueAfterSave) {
      prepareTransactionDialogForAnother(d, base.category);
      commit('finance');
      toast(
        installmentsToCreate > 1
          ? `${installmentsToCreate} lançamentos criados. Você já pode cadastrar outro.`
          : 'Lançamento adicionado. Você já pode cadastrar outro.',
        'success',
      );
      return;
    }
    ui.dlg = null;
    commit('finance');
    toast(
      installmentsToCreate > 1 ? `${installmentsToCreate} lançamentos criados.` : 'Lançamento adicionado.',
      'success',
    );
  },
};
