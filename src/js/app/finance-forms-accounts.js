import { h } from '../utils/dom.js';
import { MEI_CONTROLS } from '../features/finance/insights.js';
import { parseMoney } from '../utils/currency.js';
import { isDay, today, addMonths } from '../utils/dates.js';
import { newId } from '../utils/ids.js';
import { ACCOUNT_TYPES, accountFormBalance } from '../features/finance/accounts.js';
import { normalizeBudgetSettings } from '../features/finance/budget-insights.js';
import { hexOk } from '../features/appearance/palettes.js';
import { findBankByName, norm, OTHER_BANK, CAT_ICONS, categoryLeafName } from './core.js';
import { createDialog } from './dialogs.js';
import {
  isCredit,
  accById,
  accBalance,
  accountDisplayName,
  cardInfo,
  scheduledInvoicePrincipal,
} from './finance-view.js';
import { listArr, findCategory, replaceCategoryReferences, addItem } from './onboarding.js';
import { commit, saveSlices } from './persistence.js';
import { render } from './render.js';
import { toast } from './samples-backup.js';
import { fieldError, money } from './shell.js';
import { S, ui, isSafeInteger } from './state.js';
import { finMonthOf } from './finance-period.js';
import { withMonthBalance } from '../features/finance/extras.js';

export const FINANCE_ACCOUNT_FORMS = {
  'dlg-account': () => {
    const d = ui.dlg.d,
      name = d.name.trim(),
      current = d.id ? accById(d.id) : null;
    if (!name) return toast('Dê um nome à conta.', 'info');
    if (!Object.hasOwn(ACCOUNT_TYPES, d.type) || (d.id && !current))
      return toast('Confira o tipo e a conta selecionados.', 'warning');
    const linkedAccount = d.type === 'credit' && d.linkedAccountId ? accById(d.linkedAccountId) : null;
    if (d.type === 'credit' && d.linkedAccountId && (!linkedAccount || isCredit(linkedAccount)))
      return toast('Escolha uma conta válida para pagar a fatura.', 'info');
    const bankName = String(d.bank || '')
      .trim()
      .slice(0, 40);
    const knownBank = findBankByName(bankName);
    const bank = norm(bankName) === norm('Outro / não listado') ? OTHER_BANK : knownBank ? knownBank[0] : bankName;
    const typed = d.balance.trim() ? parseMoney(d.balance) : 0,
      lim = d.limit && d.limit.trim() ? parseMoney(d.limit) : 0;
    const bal = accountFormBalance(d.type, typed);
    if (!Number.isSafeInteger(bal) || !Number.isSafeInteger(lim) || lim < 0)
      return toast('Confira os valores digitados. Use valores em reais, como 1.234,56.', 'warning');
    const cl = d.closing.trim() ? Number(d.closing) : 0,
      du = d.due.trim() ? Number(d.due) : 0;
    if (
      d.type === 'credit' &&
      ((d.closing.trim() && (!Number.isInteger(cl) || cl < 1 || cl > 31)) ||
        (d.due.trim() && (!Number.isInteger(du) || du < 1 || du > 31)))
    )
      return toast('Os dias de fechamento e vencimento devem ser números inteiros de 1 a 31.', 'info');
    const patch = {
      name: accountDisplayName({ name: name.slice(0, 40), bank }),
      type: d.type,
      bank,
      initialCents: d.id ? current.initialCents + (bal - (d.cur0 || 0)) : bal,
      limitCents: d.type === 'credit' && lim > 0 ? lim : 0,
      closingDay: d.type === 'credit' && cl >= 1 && cl <= 31 ? cl : 0,
      dueDay: d.type === 'credit' && du >= 1 && du <= 31 ? du : 0,
    };
    if (linkedAccount) patch.linkedAccountId = linkedAccount.id;
    let account = current;
    if (d.id) {
      Object.assign(current, patch);
      if (d.type === 'credit' && !linkedAccount) delete current.linkedAccountId;
    } else S.finance.accounts.push((account = { id: newId(), ...patch }));
    // Investimento: cada vez que o saldo é salvo, ele fica guardado como o saldo do mês.
    if (account.type === 'investment') {
      const balances = withMonthBalance(account.balances, today().slice(0, 7), accBalance(account));
      if (balances) account.balances = balances;
    } else delete account.balances;
    // Conta da empresa (MEI): fica nas preferências da conta no servidor, como o saldo do investimento.
    // Conta MEI é sempre da empresa; `mei` guarda o que a pessoa escolheu acompanhar.
    if (d.mei === true) account.mei = MEI_CONTROLS.map(([key]) => key).filter((key) => d[`mei_${key}`] !== false);
    else delete account.mei;
    if (d.pj === true || d.mei === true) account.pj = true;
    else delete account.pj;
    ui.dlg = null;
    commit('finance');
  },
  'dlg-budget': () => {
    const d = ui.dlg.d,
      c = parseMoney(d.limit);
    if (!(c > 0)) return fieldError('Informe um limite maior que zero.', '[name="limit"]');
    Object.defineProperty(S.finance.budgets, d.cat, {
      value: { cents: c },
      enumerable: true,
      writable: true,
      configurable: true,
    });
    S.settings.prefs.financeBudgetSettings = normalizeBudgetSettings({
      ...S.settings.prefs.financeBudgetSettings,
      [d.cat]: { alertPct: Number(d.alertPct), pinned: d.pinned === true, subs: d.subs === true },
    });
    ui.dlg = null;
    commit('finance', 'settings');
  },
  'dlg-category': () => {
    const d = ui.dlg.d,
      name = String(d.name || '')
        .trim()
        .slice(0, 30),
      parentName = String(d.parent || '').trim();
    if (d.kind !== 'out' && d.kind !== 'in') return toast('Escolha um tipo de categoria válido.', 'info');
    const transactionDialog = d.fromTransaction ? ui.categoryReturnDialog : null;
    if (
      d.fromTransaction &&
      (transactionDialog?.type !== 'tx' || (transactionDialog.d.kind === 'in' ? 'in' : 'out') !== d.kind)
    ) {
      return toast('Não foi possível retornar ao lançamento. Feche esta janela e tente novamente.', 'info');
    }
    if (!name) return fieldError('Informe o nome da categoria.', '[name="name"]');
    if (!CAT_ICONS.includes(d.icon) || !hexOk(d.color)) return toast('Escolha um ícone e uma cor válidos.', 'info');
    const parentEntry = parentName
      ? listArr(d.kind).find((category) => norm(category.name) === norm(parentName))
      : null;
    if (parentName && !parentEntry) return toast('Escolha uma categoria pai válida.', 'info');
    const existing = d.editName ? findCategory(d.kind, d.editName, parentName) : null;
    if (d.editName && !existing) return toast('Não foi possível localizar essa categoria.', 'info');
    const siblings = parentEntry ? parentEntry.subcategories || [] : listArr(d.kind);
    const duplicate = siblings.some(
      (category) =>
        category !== existing && norm(parentEntry ? categoryLeafName(category) : category.name) === norm(name),
    );
    if (duplicate) return toast('Já existe uma categoria com esse nome.', 'info');
    const financeChanges = [];
    let addedPath = '';
    if (existing) {
      const oldName = categoryLeafName(existing);
      const oldPath = parentName ? `${parentName} > ${oldName}` : oldName;
      const newPath = parentName ? `${parentName} > ${name}` : name;
      const paths = [[oldPath, newPath]];
      if (!parentName) {
        (existing.subcategories || []).forEach((subcategory) => {
          const child = categoryLeafName(subcategory);
          paths.push([`${oldName} > ${child}`, `${name} > ${child}`]);
        });
      }
      if (paths.some(([oldValue, newValue]) => oldValue !== newValue && Object.hasOwn(S.finance.budgets, newValue))) {
        return toast('Já existe um limite com o novo nome. Ajuste esse limite antes de renomear a categoria.', 'info');
      }
      existing.name = name;
      existing.color = d.color;
      existing.icon = d.icon;
      paths.forEach(([oldValue, newValue]) => {
        const changed = replaceCategoryReferences(oldValue, newValue);
        if (changed === null) financeChanges.push(false);
        else if (changed) financeChanges.push(true);
      });
    } else {
      addedPath = addItem(d.kind, name, parentName, d.color, d.icon);
    }
    if (d.fromTransaction) {
      if (!addedPath)
        return toast('Não foi possível adicionar a categoria. Confira os dados e tente novamente.', 'warning');
      transactionDialog.d.category = addedPath;
      transactionDialog.d.categoryTouched = true;
      transactionDialog.dirty = true;
      ui.categoryReturnDialog = null;
      ui.dlg = transactionDialog;
      commit('settings');
      toast('Categoria adicionada e selecionada no lançamento.', 'success');
      return;
    }
    ui.dlg = createDialog('category-manager', {});
    commit(...(financeChanges.includes(true) ? ['settings', 'finance'] : ['settings']));
    toast(existing ? 'Categoria atualizada.' : 'Categoria adicionada.', 'success');
  },
  'dlg-goal': () => {
    const d = ui.dlg.d,
      name = d.name.trim(),
      target = parseMoney(d.target);
    const linkedAccount = d.linkedAccountId ? accById(d.linkedAccountId) : null;
    const saved = d.linkedAccountId ? 0 : d.saved.trim() ? parseMoney(d.saved) : 0;
    if (!name || name.length > 50) return fieldError('Informe um nome com até 50 caracteres.', '[data-dlg="name"]');
    if (!Number.isSafeInteger(target) || target <= 0)
      return fieldError('Informe um valor maior que zero.', '[data-dlg="target"]');
    if (!d.linkedAccountId && (!Number.isSafeInteger(saved) || saved < 0)) {
      return fieldError('Informe um valor válido, igual ou maior que zero.', '[data-dlg="saved"]');
    }
    if (d.deadline && !isDay(d.deadline)) return fieldError('Informe um prazo válido.', '[data-dlg="deadline"]');
    if (d.linkedAccountId && (!linkedAccount || isCredit(linkedAccount))) {
      return fieldError('Escolha uma conta disponível, sem ser cartão de crédito.', '[data-dlg="linkedAccountId"]');
    }
    if (
      d.linkedAccountId &&
      S.finance.goals.some((goal) => goal.id !== d.id && goal.linkedAccountId === d.linkedAccountId)
    ) {
      return fieldError(
        'Esta conta já acompanha outro objetivo. Escolha outra ou desvincule-a primeiro.',
        '[data-dlg="linkedAccountId"]',
      );
    }
    const values = {
      name,
      targetCents: target,
      savedCents: linkedAccount
        ? d.id
          ? (S.finance.goals.find((goal) => goal.id === d.id)?.savedCents ?? 0)
          : 0
        : saved,
      ...(linkedAccount ? { linkedAccountId: linkedAccount.id } : {}),
      deadline: d.deadline || '',
    };
    if (d.id) {
      const goal = S.finance.goals.find((item) => item.id === d.id);
      if (!goal) return toast('Objetivo não encontrado.', 'info');
      Object.assign(goal, values);
      if (!linkedAccount) delete goal.linkedAccountId;
    } else S.finance.goals.push({ id: newId(), ...values });
    ui.dlg = null;
    commit('finance');
  },
  'dlg-deposit': () => {
    const d = ui.dlg.d,
      goal = S.finance.goals.find((item) => item.id === d.id),
      amount = parseMoney(d.amount);
    if (!goal) return toast('Objetivo não encontrado.', 'info');
    if (!Number.isSafeInteger(amount) || amount === 0)
      return fieldError('Informe um valor diferente de zero.', '[data-dlg="amount"]');
    const total = goal.savedCents + amount;
    if (!Number.isSafeInteger(total)) return fieldError('Informe um valor menor.', '[data-dlg="amount"]');
    goal.savedCents = Math.max(0, total);
    ui.dlg = null;
    const saved = saveSlices('finance');
    render();
    if (saved) toast(amount > 0 ? 'Valor guardado.' : 'Valor retirado.', 'info');
  },
  'dlg-payinv': () => {
    const d = ui.dlg.d,
      cents = parseMoney(d.amount),
      card = accById(d.cardId),
      source = accById(d.from);
    if (!Number.isSafeInteger(cents) || cents <= 0)
      return fieldError('Informe um valor maior que zero.', '[name="amount"]');
    if (!card || !isCredit(card) || !source || isCredit(source) || source.id === card.id)
      return toast('Escolha um cartão e uma conta de origem válidos.', 'info');
    const outstanding = cardInfo(card).used;
    if (outstanding <= 0) return toast('Este cartão não tem valores em aberto.', 'info');
    if (d.mode === 'installments') {
      const times = Number(d.times),
        interestCents = parseMoney(d.interest);
      const available = Math.max(0, outstanding - scheduledInvoicePrincipal(card.id));
      if (!Number.isInteger(times) || times < 2 || times > 60)
        return fieldError('Informe de 2 a 60 parcelas.', '[name="times"]');
      if (!isSafeInteger(interestCents) || interestCents < 0)
        return fieldError('Informe um valor válido de juros por parcela.', '[name="interest"]');
      if (!isDay(d.firstDueDate) || d.firstDueDate < today())
        return fieldError('Informe o vencimento de hoje ou de uma data futura.', '[name="firstDueDate"]');
      if (cents > available)
        return toast(
          h`O valor a parcelar não pode ultrapassar ${money(available)} (saldo em aberto descontadas outras parcelas programadas).`,
          'info',
        );
      const groupId = newId(),
        baseCents = Math.floor(cents / times),
        remainder = cents % times;
      const plan = Array.from({ length: times }, (_, index) => {
        const principalPart = baseCents + (index === 0 ? remainder : 0);
        const installmentCents = principalPart + interestCents;
        if (!isSafeInteger(installmentCents) || installmentCents <= 0) return null;
        return {
          id: newId(),
          type: 'tr',
          accountId: source.id,
          toAccountId: card.id,
          cents: installmentCents,
          interestCents,
          category: 'Transferência',
          desc: `Fatura parcelada (${index + 1}/${times})`,
          date: addMonths(d.firstDueDate, index),
          paid: false,
          invoiceInstallment: true,
          groupId,
          createdAt: Date.now() + index,
        };
      });
      if (plan.some((transaction) => !transaction || !isDay(transaction.date))) {
        return toast('Não foi possível gerar as datas ou os valores das parcelas. Revise os dados.', 'info');
      }
      S.finance.tx.push(...plan);
      ui.finMonth = finMonthOf(plan[0].date);
      ui.dlg = null;
      commit('finance');
      const total = plan.reduce((sum, transaction) => sum + transaction.cents, 0);
      return toast(
        h`${times} parcelas programadas, totalizando ${money(total)}. O saldo da conta não foi alterado.`,
        'info',
      );
    }
    if (d.mode !== 'single') return toast('Escolha uma forma de pagamento válida.', 'info');
    if (cents > outstanding)
      return toast(h`O pagamento não pode ultrapassar o valor em aberto de ${money(outstanding)}.`, 'info');
    S.finance.tx.push({
      id: newId(),
      type: 'tr',
      accountId: source.id,
      toAccountId: card.id,
      cents,
      category: 'Transferência',
      desc: 'Pagamento da fatura',
      date: today(),
      paid: true,
      createdAt: Date.now(),
    });
    ui.dlg = null;
    commit('finance');
    toast('Pagamento registrado.', 'success');
  },
};
