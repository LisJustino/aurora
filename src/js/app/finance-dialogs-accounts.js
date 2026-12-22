import { h, raw } from '../utils/dom.js';
import { MEI_CONTROLS } from '../features/finance/insights.js';
import { icon } from '../utils/icons.js';
import { platformName } from '../utils/platform.js';
import { formatMoneyInput } from '../utils/currency.js';
import { MESES, MESES_L, today } from '../utils/dates.js';
import { ACCOUNT_TYPES } from '../features/finance/accounts.js';
import { BUDGET_ALERT_OPTIONS, budgetHistory, suggestBudgetCents } from '../features/finance/budget-insights.js';
import { bankFieldValue, BANKS, findBankByName, OTHER_BANK, plural } from './core.js';
import {
  ACCOUNT_DELETE_STEPS,
  ACCOUNT_DELETE_WORD,
  ACCOUNT_DELETION_REASONS,
  accountDeleteStep,
  accountDeletionReason,
} from '../constants/account-deletion.js';
import { closeBtn, dlgField, dlgWrap } from './dialogs.js';
import { recList } from './finance-extras.js';
import {
  ACC_ICON,
  accById,
  accountDisplayName,
  accountOptionLabel,
  catChip,
  isCredit,
  shiftMonth,
} from './finance-view.js';
import { expenseTitle, money } from './shell.js';
import { S, accountSession, catNames, ui } from './state.js';
import { finStartDay } from './finance-period.js';
import { balanceHistory } from '../features/finance/extras.js';

// No app Android a lista abre inteira ao tocar no campo e cobre a tela: lá ela só entra depois da primeira letra.
const bankSuggestions = (value) => (platformName() === 'android' && !value ? '' : raw('list="finance-bank-options"'));

// Saldo do investimento mês a mês, com quanto mudou desde o mês guardado antes.
function investmentHistory(d) {
  if (d.type !== 'investment') return '';
  const month = today().slice(0, 7);
  const rows = balanceHistory(d.id ? accById(d.id)?.balances : null);
  const label = (ym) => `${MESES_L[Number(ym.slice(5, 7)) - 1]} de ${ym.slice(0, 4)}`;
  return h`<section class="account-dialog-section full" aria-labelledby="account-investment-history-title">
    <h3 id="account-investment-history-title">Saldo por mês</h3>
    <p class="small muted">Ao salvar, o saldo atual fica guardado como o de ${label(month)}. Atualize uma vez por mês para ver quanto rendeu.</p>
    ${
      rows.length
        ? h`<ul class="investment-history">${rows.map(
            (row) =>
              h`<li><span>${label(row.month).replace(/^./, (c) => c.toUpperCase())}</span><span class="investment-history-value">${money(row.cents)}${
                row.delta != null
                  ? h` <small class="${row.delta < 0 ? 'is-neg' : 'is-pos'}">${row.delta < 0 ? '−' : '+'}${money(Math.abs(row.delta))}</small>`
                  : ''
              }</span></li>`,
          )}</ul>`
        : ''
    }
  </section>`;
}

// Diálogos de Finançasimport { moneyIn } from './finance-dialogs.js';

function dlgAccount() {
  const d = ui.dlg.d,
    edit = !!d.id,
    card = d.type === 'credit';
  const types = Object.entries(ACCOUNT_TYPES).filter(([key]) => key !== 'credit');
  const paymentAccounts = S.finance.accounts.filter((account) => !isCredit(account));
  const typeDetails = {
    checking: 'Uso diário: pagar e receber.',
    savings: 'Dinheiro guardado e separado.',
    investment: 'Investimentos acompanhados junto ao saldo total.',
  };
  const bankValue = bankFieldValue(d.bank);
  const initialBank = findBankByName(bankValue, true);
  const selectedBank = findBankByName(bankValue);
  const showCustomBank = !selectedBank && Boolean(bankValue) && d.bank !== OTHER_BANK;
  return dlgWrap(
    h`<div class="head head-nowrap"><div><p class="dialog-eyebrow">${card ? 'Cartão de crédito' : 'Conta'}</p><h2
      id="dt">${edit ? (card ? 'Editar cartão' : 'Editar conta') : card ? 'Novo cartão' : 'Nova conta'}</h2></div>${closeBtn}</div>
    <form id="dlgform" class="form" data-form="dlg-account">
      ${
        card
          ? h`<section class="account-dialog-section full" aria-labelledby="account-card-identity-title">
        <h3 id="account-card-identity-title">Identificação</h3>
        ${dlgField(
          'Nome do cartão',
          h`<input id="f0" type="text" data-dlg="name" value="${d.name}" maxlength="40"
          required placeholder="Ex.: Nubank Platinum" autocomplete="off">`,
          'full',
        )}
        ${dlgField(
          'Banco ou instituição',
          h`<span class="bank-name-control"><select data-dlg="bankOption"
          aria-label="Banco ou instituição"><option
          value="" ${!bankValue ? raw('selected') : ''}>Selecione uma instituição</option>${Object.entries(BANKS).map(
            ([key, bank]) => h`<option
          value="${key}" ${selectedBank?.[0] === key ? raw('selected') : ''}>${bank.name}</option>`,
          )}<option
          value="${OTHER_BANK}" ${!selectedBank && bankValue ? raw('selected') : ''}>Outro / não listado</option></select><span
          class="bank-name-preview" data-bank-preview aria-hidden="true"><span class="bank-logo bank-preview-logo"
          data-bank-preview-logo ${initialBank ? '' : raw('hidden')}><img
          src="${initialBank ? initialBank[1].logo : ''}" alt=""></span><span
          data-bank-preview-fallback ${initialBank ? raw('hidden') : ''}>${catChip({ c: '#6f8c5b', i: 'bank' })}</span></span></span><span
          class="bank-custom-entry" ${showCustomBank ? '' : raw('hidden')}><input type="text" data-dlg="bank"
          value="${showCustomBank ? bankValue : ''}" maxlength="40" placeholder="Digite o nome do banco"
          autocomplete="off" ${showCustomBank ? raw('required') : ''}></span>`,
          'full bank-name-field',
        )}
      </section>`
          : dlgField(
              'Nome da conta',
              h`<input id="f0" type="text" data-dlg="name" value="${d.name}" maxlength="40" required
                placeholder="Ex.: Nubank 1" autocomplete="off">`,
              'full',
            )
      }
      ${
        !card
          ? h`<fieldset class="f full account-type-field"><legend class="f-label">Tipo da conta</legend><p
        class="account-type-help">Contas correntes, poupanças e investimentos fazem parte do saldo total. Cartões são cadastrados separadamente.</p><div
        class="account-type-picker" role="radiogroup" aria-label="Tipo da conta">${types.map(
          ([key, label]) => h`<label
        class="account-type-choice"><input type="radio" name="account-type" data-dlg="type"
        value="${key}" ${key === d.type ? raw('checked') : ''}><span
        class="account-type-choice-icon">${catChip({ c: '#6f8c5b', i: ACC_ICON[key] || 'bank' })}</span><span
        class="account-type-choice-copy"><b>${label}</b><small>${typeDetails[key]}</small></span><span
        class="account-type-choice-check"
        aria-hidden="true">${icon('check', 14)}</span></label>`,
        )}</div></fieldset>`
          : ''
      }
      ${
        !card
          ? dlgField(
              'Banco ou instituição',
              h`<span class="bank-name-control"><input type="text" data-dlg="bank"
        value="${bankValue}" maxlength="40" ${bankSuggestions(bankValue)} placeholder="Ex.: Nubank"
        autocomplete="off"><span class="bank-name-preview" data-bank-preview aria-hidden="true"><span
        class="bank-logo bank-preview-logo" data-bank-preview-logo ${initialBank ? '' : raw('hidden')}><img
        src="${initialBank ? initialBank[1].logo : ''}" alt=""></span><span
        data-bank-preview-fallback ${initialBank ? raw('hidden') : ''}>${catChip({ c: '#6f8c5b', i: 'bank' })}</span></span></span><datalist
        id="finance-bank-options">${Object.values(BANKS).map(
          (bank) => h`<option
        value="${bank.name}"></option>`,
        )}</datalist><span
        class="small muted">O ícone aparece ao reconhecer o nome. Você também pode informar outra instituição.</span>`,
              'full bank-name-field',
            )
          : ''
      }
      ${
        !card
          ? h`<p
        class="small muted full">O Aurora não se conecta a bancos; as informações são registradas manualmente.</p>`
          : ''
      }
      ${
        card
          ? h`<section class="account-dialog-section full" aria-labelledby="account-card-payment-title">
        <h3 id="account-card-payment-title">Pagamento da fatura</h3>
        ${dlgField(
          'Conta usada para pagar',
          h`<select data-dlg="linkedAccountId"><option
          value="" ${d.linkedAccountId ? '' : raw('selected')}>Escolher ao pagar</option>${paymentAccounts.map(
            (account) => h`<option
          class="user-value"
          value="${account.id}" ${account.id === d.linkedAccountId ? raw('selected') : ''}>${accountOptionLabel(account)}</option>`,
          )}</select><span
          class="small muted">Você poderá confirmar outra conta antes de pagar.</span>`,
          'full',
        )}
      </section>`
          : ''
      }
      ${
        d.type === 'credit'
          ? h`<section class="account-dialog-section account-card-values full"
            aria-labelledby="account-card-values-title">
        <h3 id="account-card-values-title">Limite e datas</h3>
        ${dlgField(
          edit
            ? h`Dívida atual (<span class="money">R$</span>)`
            : h`Dívida inicial (<span
          class="money">R$</span>)`,
          h`<input type="text" class="money-input" inputmode="decimal" data-dlg="balance"
          value="${formatMoneyInput(d.balance)}" placeholder="0,00"><span
          class="small muted">Informe o total já usado no cartão, se houver.</span>`,
        )}
        ${dlgField(
          h`Limite total (<span class="money">R$</span>)`,
          h`<input type="text" class="money-input"
          inputmode="decimal" data-dlg="limit" value="${formatMoneyInput(d.limit)}" placeholder="0,00">`,
          '',
        )}
        ${dlgField(
          'Dia de fechamento',
          h`<input type="number" min="1" max="31" data-dlg="closing" value="${d.closing}"
          inputmode="numeric" placeholder="Ex.: 20">`,
        )}
        ${dlgField(
          'Dia de vencimento',
          h`<input type="number" min="1" max="31" data-dlg="due" value="${d.due}"
          inputmode="numeric" placeholder="Ex.: 27">`,
        )}
      </section>`
          : dlgField(
              edit ? h`Saldo atual (<span class="money">R$</span>)` : h`Saldo inicial (<span class="money">R$</span>)`,
              h`<input type="text" class="money-input" inputmode="decimal" data-dlg="balance"
                value="${formatMoneyInput(d.balance)}" placeholder="0,00">`,
            )
      }
      <label class="row full tx-settlement-toggle account-pj-field"><input type="checkbox" data-dlg="pj" ${d.pj ? raw('checked') : ''}><span class="small tx-settlement-toggle-copy"><b>Conta da empresa (PJ)</b><span class="muted">Separa o que é da empresa do que é seu.</span></span></label>
      <label class="row full tx-settlement-toggle account-pj-field"><input type="checkbox" data-dlg="mei" ${d.mei ? raw('checked') : ''}><span class="small tx-settlement-toggle-copy"><b>Sou MEI e esta é a conta do MEI</b><span class="muted">Depois de marcar, escolha o que quer acompanhar.</span></span></label>
      <fieldset class="row full account-mei-controls"><legend class="small">Acompanhar nesta conta</legend>${MEI_CONTROLS.map(
        ([key, label]) =>
          h`<label class="row tx-settlement-toggle"><input type="checkbox" data-dlg="mei_${key}" ${d[`mei_${key}`] === false ? '' : raw('checked')}><span class="small">${label}</span></label>`,
      )}</fieldset>
      ${investmentHistory(d)}
    </form>`,
    h`${
      edit
        ? h`<button class="btn danger back" data-action="acct-del"
      aria-label="Excluir conta">${icon('trash', 18)}</button><button class="btn primary" type="submit"
      form="dlgform">Salvar</button>`
        : h`<button class="btn back" data-action="dlg-close">Cancelar</button><button
      class="btn primary" type="submit" form="dlgform">Salvar</button>`
    }`,
  );
}
function dlgAccountDelete() {
  const d = ui.dlg.d,
    a = accById(d.id);
  if (!a)
    return dlgWrap(
      h`<div class="head"><h2 id="dt">Conta não encontrada</h2>${closeBtn}</div><p
        class="small muted">A conta já não está disponível.</p>`,
      h`<button class="btn back" data-action="dlg-close">Fechar</button>`,
    );
  const txCount = S.finance.tx.filter((t) => t.accountId === a.id || t.toAccountId === a.id).length;
  const recurringCount = recList().filter((r) => r.accountId === a.id).length;
  return dlgWrap(
    h`<div class="head head-nowrap"><h2 id="dt">Excluir conta?</h2>${closeBtn}</div>
    <p class="small"><span
      class="user-value">${accountDisplayName(a)}</span>: a conta, ${txCount} ${plural(txCount, 'lançamento', 'lançamentos')} e ${recurringCount} ${plural(recurringCount, 'lançamento fixo', 'lançamentos fixos')} associados irão juntos para a lixeira.</p>
    <p class="notice warn"
      role="alert">Você poderá restaurar esses dados por 30 dias. Depois, serão removidos automaticamente.</p>`,
    h`<button class="btn back" data-action="dlg-close">Cancelar</button><button class="btn danger"
      data-action="acct-del-confirm">Mover para a lixeira</button>`,
  );
}
// Apagar a conta em três passos: por que (opcional), baixar os dados e digitar APAGAR.
// Nada é apagado antes do último passo; voltar não perde a escolha feita.
const stepHead = (step, title) =>
  h`<div class="head head-nowrap account-delete-head"><div><p class="account-delete-step">Passo ${step} de ${ACCOUNT_DELETE_STEPS}</p><h2
    id="dt">${title}</h2></div>${closeBtn}</div>
  <ol class="account-delete-progress" aria-hidden="true">${Array.from(
    { length: ACCOUNT_DELETE_STEPS },
    (_, index) => h`<li class="${index + 1 < step ? 'is-done' : index + 1 === step ? 'is-current' : ''}"></li>`,
  )}</ol>`;

function reasonStep(draft) {
  const selected = accountDeletionReason(draft.reason);
  return dlgWrap(
    h`${stepHead(1, 'Por que você quer apagar a conta?')}
    <fieldset class="account-delete-reasons"><legend class="sr">Motivo</legend>${ACCOUNT_DELETION_REASONS.map(
      (reason) => h`<label class="account-delete-reason"><input type="radio" name="account-delete-reason"
        data-dlg="reason" value="${reason.id}" ${reason.id === selected ? raw('checked') : ''}><span>${reason.label}</span></label>`,
    )}<label class="account-delete-reason"><input type="radio" name="account-delete-reason" data-dlg="reason" value=""
        ${selected ? '' : raw('checked')}><span>Prefiro não dizer</span></label></fieldset>
    <p class="small muted account-delete-note">Guardamos só o motivo escolhido, sem nada que mostre quem apagou. Ajuda a melhorar o Aurora.</p>`,
    h`<button type="button" class="btn back" data-action="dlg-close">Cancelar</button><button type="button"
      class="btn primary" data-action="account-delete-next">Continuar</button>`,
    'account-delete-body',
  );
}

// O passo 2 abre a janela única de exportação (Ajustes > Privacidade e dados).
// Depois de baixar, a pessoa volta em Apagar conta e segue do começo.
function exportStep() {
  return dlgWrap(
    h`${stepHead(2, 'Baixe seus dados antes')}
    <p class="small">Depois de apagar, não dá para recuperar nada. Baixe uma cópia de tarefas, hábitos, finanças e ciclo
      para guardar onde quiser.</p>
    <button type="button" class="btn account-delete-export" data-action="data-export-open">${icon('download', 16)}Baixar
      meus dados</button>
    <p class="small muted account-delete-note">Isso abre a janela de exportação. Depois de baixar, volte em Apagar conta
      para terminar. Os arquivos que você baixou continuam com você.</p>`,
    h`<button type="button" class="btn back" data-action="account-delete-back">Voltar</button><button type="button"
      class="btn primary" data-action="account-delete-next">Continuar sem baixar</button>`,
    'account-delete-body',
  );
}

function confirmStep() {
  return dlgWrap(
    h`${stepHead(3, `Digite ${ACCOUNT_DELETE_WORD} para confirmar`)}
    <p class="small">Sua conta e todos os dados (tarefas, hábitos, finanças, ciclo e listas) serão apagados para sempre.
      Um novo cadastro com este e-mail só é possível depois que a exclusão terminar.</p>
    <form id="dlgform" class="form" data-form="account-delete">
      ${dlgField(
        `Digite ${ACCOUNT_DELETE_WORD}`,
        h`<input id="f0" type="text" name="deleteConfirmation" data-dlg="deleteConfirmation" maxlength="12"
        autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="done" required>`,
        'full',
      )}
      <p class="notice warn full" data-account-delete-message role="alert" hidden></p>
    </form>`,
    h`<button type="button" class="btn back" data-action="account-delete-back">Voltar</button><button type="submit"
      class="btn danger" form="dlgform" data-account-delete-submit>Apagar conta e dados</button>`,
    'account-delete-body',
  );
}

function dlgPermanentlyDeleteAccount() {
  const draft = ui.dlg.d;
  const step = accountDeleteStep(draft);
  if (step === 2) return exportStep();
  if (step === 3) return confirmStep(draft);
  return reasonStep(draft);
}

function dlgBudget() {
  const d = ui.dlg.d;
  const history = budgetHistory(S.finance.tx, d.cat, ui.finMonth, 3, shiftMonth, finStartDay(), {
    [d.cat]: { subs: d.subs },
  });
  const suggestion = suggestBudgetCents(history);
  const historyLine = history.some((entry) => entry.cents > 0)
    ? h`<p class="small muted budget-history">Últimos 3 meses: ${history.map((entry, index) => h`${index ? ' · ' : ''}${MESES[Number(entry.month.slice(5)) - 1]} ${money(entry.cents)}`)}</p>`
    : '';
  const suggestionLine = suggestion
    ? h`<p class="small budget-suggestion">Pela sua média, um limite de ${money(suggestion.cents)} seria realista. <button
      type="button" class="btn ghost sm" data-action="budget-use-suggestion"
      data-cents="${suggestion.cents}">Usar sugestão</button></p>`
    : '';
  const alertField = dlgField(
    'Avisar ao chegar em',
    h`<select data-dlg="alertPct">${BUDGET_ALERT_OPTIONS.map(
      (pct) => h`<option
      value="${pct}" ${String(pct) === String(d.alertPct) ? raw('selected') : ''}>${pct}% do limite</option>`,
    )}</select>`,
  );
  const firstSub = catNames('out').find((name) => name.startsWith(`${d.cat} > `));
  const subsField = firstSub
    ? h`<label class="row full form-choice-row"><input type="checkbox"
    data-dlg="subs" ${d.subs ? raw('checked') : ''}><span class="small"><b>Incluir subcategorias</b><br><span
    class="muted">Soma também o que está em “${firstSub}” e nas outras.</span></span></label>`
    : '';
  const pinnedField = h`<label class="row full form-choice-row"><input type="checkbox"
    data-dlg="pinned" ${d.pinned ? raw('checked') : ''}><span class="small"><b>Mostrar na Visão geral</b><br><span
    class="muted">Fixa este limite lá, mesmo longe do alerta.</span></span></label>`;
  return dlgWrap(
    h`<div class="head head-nowrap"><h2 id="dt">Limite de <span
      class="expense-name">${expenseTitle(d.cat)}</span></h2>${closeBtn}</div>
    <p class="small muted">Quanto você quer gastar por mês nesta categoria? O Aurora avisa quando chegar perto.</p>
    ${
      d.confirmClear
        ? h`<p class="notice warn"
      role="alert">O orçamento irá para a lixeira por 30 dias. Confirme para continuar.</p>`
        : ''
    }
    <form id="dlgform" class="form" data-form="dlg-budget">${dlgField(
      h`Limite mensal (<span
      class="money">R$</span>)`,
      h`<input id="f0" class="amt-in money-input" type="text" inputmode="decimal"
      data-dlg="limit" value="${formatMoneyInput(d.limit)}"
      placeholder="00,00">`,
      'full',
    )}${alertField}${subsField}${pinnedField}</form>${historyLine}${suggestionLine}`,
    h`${
      d.confirmClear
        ? h`<button type="button" class="btn back"
      data-action="budget-clear-cancel">Cancelar remoção</button><button type="button" class="btn danger"
      data-action="budget-clear">Confirmar remoção</button>`
        : h`${
            d.limit
              ? h`<button type="button" class="btn back"
      data-action="budget-clear">Remover limite</button>`
              : h`<button type="button" class="btn back"
      data-action="dlg-close">Cancelar</button>`
          }<button class="btn primary" type="submit"
      form="dlgform">Salvar</button>`
    }`,
  );
}
function dlgGoal() {
  const d = ui.dlg.d;
  const linkedAccountIds = new Set(
    S.finance.goals.filter((goal) => goal.id !== d.id && goal.linkedAccountId).map((goal) => goal.linkedAccountId),
  );
  const linkedAccount = accById(d.linkedAccountId);
  return dlgWrap(
    h`<div class="head head-nowrap"><h2 id="dt">${d.id ? 'Editar objetivo' : 'Novo objetivo'}</h2>${closeBtn}</div>
    <form id="dlgform" class="form" data-form="dlg-goal" novalidate>
      ${dlgField(
        'Nome',
        h`<input id="f0" type="text" data-dlg="name" value="${d.name}" maxlength="50" required
        placeholder="Ex.: Viagem, reserva de emergência">`,
        'full',
      )}
      ${dlgField(
        h`Valor do objetivo (<span class="money">R$</span>)`,
        h`<input type="text" class="money-input"
        inputmode="decimal" data-dlg="target" value="${formatMoneyInput(d.target)}" placeholder="00,00" required>`,
      )}
      ${dlgField(
        h`Já guardado (<span class="money">R$</span>)`,
        h`<input type="text" class="money-input"
        inputmode="decimal" data-dlg="saved" value="${formatMoneyInput(d.saved)}"
        placeholder="00,00" ${d.linkedAccountId ? raw('disabled') : ''}>`,
      )}
      ${dlgField(
        'Acompanhar saldo da conta (opcional)',
        h`<select data-dlg="linkedAccountId"><option
        value="">Acompanhamento manual</option>${S.finance.accounts
          .filter((account) => !isCredit(account))
          .map(
            (account) => h`<option
        value="${account.id}" ${account.id === d.linkedAccountId ? raw('selected') : ''} ${linkedAccountIds.has(account.id) ? raw('disabled') : ''}>${accountOptionLabel(account)}${linkedAccountIds.has(account.id) ? ' · já vinculada a outro objetivo' : ''}</option>`,
          )}</select>`,
        'full',
      )}
      <p class="fine full">${
        d.linkedAccountId
          ? linkedAccount
            ? h`O saldo total de ${accountDisplayName(linkedAccount)} será usado como progresso e acompanhará os lançamentos dessa conta. Vincule uma conta dedicada a este objetivo.`
            : 'A conta vinculada não está disponível. Escolha outra conta ou volte ao acompanhamento manual.'
          : 'No modo manual, o valor guardado é editado aqui. Ao vincular uma conta, o saldo total dela passa a representar o progresso; não há movimentação automática.'
      }</p>
      ${dlgField('Prazo (opcional)', h`<input type="date" data-dlg="deadline" value="${d.deadline}">`, 'full')}
    </form>`,
    h`<button class="btn back" data-action="dlg-close">Cancelar</button><button class="btn primary" type="submit"
      form="dlgform">${d.id ? 'Salvar' : 'Criar objetivo'}</button>`,
  );
}
function dlgDeposit() {
  const d = ui.dlg.d,
    g = S.finance.goals.find((x) => x.id === d.id);
  return dlgWrap(
    h`<div class="head head-nowrap"><h2 id="dt">Guardar em <span
      class="user-value">${g ? g.name : 'objetivo'}</span></h2>${closeBtn}</div>
    <p class="small muted">Este valor atualiza apenas o acompanhamento do objetivo; não altera o saldo de uma conta nem cria um lançamento. Para retirar, informe um valor negativo.</p>
    <form id="dlgform" class="form" data-form="dlg-deposit" novalidate>${dlgField(
      h`Valor (<span
      class="money">R$</span>)`,
      h`<input id="f0" class="amt-in money-input" type="text" inputmode="decimal"
      data-dlg="amount" value="${formatMoneyInput(d.amount)}" placeholder="00,00" required>`,
      'full',
    )}</form>`,
    h`<button class="btn back" data-action="dlg-close">Cancelar</button><button class="btn primary" type="submit"
      form="dlgform">Confirmar</button>`,
  );
}

function dlgAccountEmail() {
  const current = accountSession?.user?.email || '';
  return dlgWrap(
    h`<div class="head head-nowrap"><h2 id="dt">Alterar e-mail</h2>${closeBtn}</div>
    <p class="small muted">Hoje você entra com <b>${current || '—'}</b>. Ao pedir a troca, enviamos uma confirmação para o novo e-mail${current ? ' e para o atual' : ''}; a troca só vale depois que você confirmar pelo link.</p>
    <form id="dlgform" class="form" data-form="dlg-account-email" novalidate>${dlgField(
      'Novo e-mail',
      h`<input id="f0" type="email" name="email" data-dlg="email" value="" maxlength="120" autocomplete="email" placeholder="voce@exemplo.com" required>`,
      'full',
    )}<p class="notice warn" data-email-change-message role="alert" hidden></p></form>`,
    h`<button class="btn back" data-action="dlg-close">Cancelar</button><button class="btn primary" type="submit"
      form="dlgform">Enviar confirmação</button>`,
  );
}

export const ACCOUNT_DIALOGS = {
  account: dlgAccount,
  acctdelete: dlgAccountDelete,
  acctemail: dlgAccountEmail,
  'account-delete': dlgPermanentlyDeleteAccount,
  budget: dlgBudget,
  goal: dlgGoal,
  deposit: dlgDeposit,
};
