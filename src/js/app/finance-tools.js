// Finanças: simulações (parcelar a fatura, rotativo, antecipar, à vista ou parcelado), limite mês a mês,
// melhor dia de compra, assinaturas, reserva de emergência, resumo do ano e MEI.
// As simulações vivem só no diálogo aberto; nada é guardado no aparelho.
import { $, h, raw } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { formatMoneyInput, parseMoney } from '../utils/currency.js';
import { pk, shiftMonth, shortDate, today, ymLabel } from '../utils/dates.js';
import {
  anticipationValue,
  cashOrInstallments,
  formatPercent,
  invoicePlanCost,
  parsePercent,
  revolvingCost,
} from '../features/finance/simulations.js';
import {
  bestPurchaseDay,
  emergencyFund,
  futureLimitByMonth,
  meiSummary,
  subscriptionSummary,
  yearSummary,
} from '../features/finance/insights.js';
import { accountBalanceOn, linkedGoalProgressCents } from '../features/finance/calculations.js';
import { norm, plural } from './core.js';
import { closeBtn, dlgField, dlgOpen, dlgWrap } from './dialogs.js';
import { recList } from './finance-extras.js';
import { accById, accountDisplayName, catChip, catMeta, isCredit } from './finance-view.js';
import { newTxDlg, moneyIn } from './finance-dialogs.js';
import { finStartDay, thisFinMonth } from './finance-period.js';
import { DLG } from './onboarding.js';
import { render } from './render.js';
import { brl, cap, expenseTitle, money } from './shell.js';
import { catNames, S, ui } from './state.js';
import { ACTIONS } from './actions.js';
import { FORMS } from './forms.js';

const helpers = { shiftMonth, parseDate: pk };
const pct = (rate) => formatPercent(rate, rate != null && rate < 0.1 ? 2 : 1);

// ---------- Simulações ----------
const SIMS = {
  fatura: {
    title: 'Parcelar a fatura ou rotativo',
    icon: 'card',
    lead: 'Veja quanto custa a oferta do banco antes de aceitar.',
  },
  antecipar: {
    title: 'Vale a pena antecipar parcelas?',
    icon: 'clock',
    lead: 'Compare o desconto com o rendimento do seu dinheiro.',
  },
  avista: {
    title: 'À vista ou parcelado?',
    icon: 'bag',
    lead: 'Descubra qual sai mais barato na hora da compra.',
  },
};

const moneyField = (label, key, d, extra = '') =>
  dlgField(
    h`${label} (<span class="money">R$</span>)`,
    h`<input class="money-input" type="text" inputmode="decimal" data-dlg="${key}"
      value="${formatMoneyInput(d[key] || '')}" placeholder="0,00" autocomplete="off">${extra}`,
  );
const countField = (label, key, d) =>
  dlgField(
    label,
    h`<input type="number" min="1" max="60" step="1" inputmode="numeric" data-dlg="${key}"
      value="${d[key] || ''}" placeholder="Ex.: 10">`,
  );
const rateField = (label, key, d, hint) =>
  dlgField(
    label,
    h`<span class="fin-sim-rate"><input type="text" inputmode="decimal" data-dlg="${key}" value="${d[key] || ''}"
      placeholder="Ex.: 1,2" autocomplete="off"><span aria-hidden="true">%</span></span>${hint ? h`<span class="small muted">${hint}</span>` : ''}`,
  );

const cents = (value) => {
  const parsed = parseMoney(String(value || ''));
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 0;
};
const count = (value) => {
  const number = Number(value);
  return Number.isInteger(number) && number >= 1 && number <= 60 ? number : 0;
};

function resultLine(label, value, tone = '') {
  return h`<div class="fin-sim-line${tone ? ' ' + tone : ''}"><span>${label}</span><b>${value}</b></div>`;
}

function invoiceResult(d) {
  const invoice = cents(d.invoice);
  if (!invoice) return h`<p class="fine">Informe o valor da fatura e a oferta do banco para ver quanto custa.</p>`;
  const plan = invoicePlanCost({
    invoiceCents: invoice,
    downCents: cents(d.down),
    installmentCents: cents(d.installment),
    count: count(d.times),
  });
  const rate = parsePercent(d.rate);
  const revolving =
    d.payToday !== undefined && d.payToday !== '' && rate != null
      ? revolvingCost({ invoiceCents: invoice, paidCents: cents(d.payToday), monthlyRate: rate })
      : null;
  const parts = [];
  if (plan) {
    parts.push(h`<section class="fin-sim-block" aria-label="Parcelando a fatura">
      <h3>Parcelando</h3>
      ${resultLine('Você paga no total', money(plan.totalCents))}
      ${resultLine('Só de juros', money(plan.interestCents), plan.interestCents ? 'is-cost' : '')}
      ${resultLine('Custo total ao mês', pct(plan.monthlyRate))}
      ${resultLine('Custo total ao ano', pct(plan.yearlyRate))}
    </section>`);
  } else {
    parts.push(
      h`<p class="fine">Para ver o parcelamento, preencha quantas parcelas e o valor de cada uma, como o banco mostra na oferta.</p>`,
    );
  }
  if (revolving) {
    parts.push(h`<section class="fin-sim-block" aria-label="Deixando no rotativo">
      <h3>No rotativo</h3>
      ${resultLine('Fica para o mês seguinte', money(revolving.leftCents))}
      ${resultLine('Vira na próxima fatura', money(revolving.nextCents), revolving.interestCents ? 'is-cost' : '')}
      ${resultLine('Custo ao ano', pct(revolving.yearlyRate))}
    </section>`);
  } else {
    parts.push(
      h`<p class="fine">Para comparar com o rotativo, informe quanto você consegue pagar agora e os juros do rotativo ao mês, que aparecem na fatura.</p>`,
    );
  }
  let verdict = '';
  if (plan && revolving && revolving.leftCents) {
    verdict =
      plan.monthlyRate <= rate
        ? 'Parcelar sai mais barato que o rotativo.'
        : 'O rotativo cobra menos por um mês, mas ele só pode durar um mês. Depois, o banco parcela o que sobrou.';
  } else if (plan && plan.interestCents === 0) {
    verdict = 'Essa oferta não cobra juros.';
  }
  return h`${verdict ? h`<p class="fin-sim-verdict" role="status">${verdict}</p>` : ''}${parts}
    <p class="fine">O custo total ao mês, que o banco chama de CET, é quanto a dívida cresce a cada mês somando juros, IOF e tarifas que já estão nas parcelas. Quanto menor, melhor.</p>
    ${revolving ? h`<p class="fine">Por lei, os juros do rotativo não podem passar do valor da dívida, e depois de um mês o banco precisa oferecer o parcelamento. A conta do rotativo não inclui o IOF.</p>` : ''}`;
}

function anticipateResult(d) {
  const value = anticipationValue({
    installmentCents: cents(d.installment),
    count: count(d.times),
    payNowCents: cents(d.payNow),
    savingsRate: parsePercent(d.savings),
  });
  if (!value) return h`<p class="fine">Informe o valor de cada parcela e quantas faltam.</p>`;
  const savings = parsePercent(d.savings);
  const verdict =
    value.worth === 'no-discount'
      ? 'Sem desconto, antecipar não economiza nada. Só vale se você quer liberar o limite ou terminar a dívida antes.'
      : savings == null
        ? h`O desconto equivale a render ${pct(value.earnedRate)} ao mês. Informe quanto seu dinheiro rende para comparar.`
        : value.worth === 'yes'
          ? h`Vale a pena: o desconto equivale a render ${pct(value.earnedRate)} ao mês, mais que os ${pct(savings)} do seu dinheiro.`
          : h`Não compensa: seu dinheiro rende ${pct(savings)} ao mês, mais que os ${pct(value.earnedRate)} do desconto.`;
  return h`<p class="fin-sim-verdict" role="status">${verdict}</p>
    <section class="fin-sim-block" aria-label="Antecipando">
      ${resultLine('Parcelas que faltam', money(value.totalCents))}
      ${resultLine('Para quitar hoje', money(value.payNowCents))}
      ${resultLine('Desconto', h`${money(value.discountCents)} (${pct(value.discountRate)})`, value.discountCents ? 'is-gain' : '')}
    </section>
    <p class="fine">No cartão, antecipar também devolve ${money(value.totalCents)} ao limite assim que o banco registrar.</p>`;
}

function cashResult(d) {
  const savings = parsePercent(d.savings);
  const value = cashOrInstallments({
    cashCents: cents(d.cash),
    installmentCents: cents(d.installment),
    count: count(d.times),
    savingsRate: savings,
  });
  if (!value) return h`<p class="fine">Informe o preço à vista, quantas parcelas e o valor de cada uma.</p>`;
  const verdict =
    value.best === 'cash'
      ? h`À vista sai mais barato: você economiza ${money(value.advantageCents)}${savings ? ', mesmo contando o rendimento' : ''}.`
      : value.best === 'installments'
        ? h`Parcelado compensa: deixando o dinheiro rendendo, você fica ${money(value.advantageCents)} à frente.`
        : 'Tanto faz: os dois saem pelo mesmo valor.';
  return h`<p class="fin-sim-verdict" role="status">${verdict}</p>
    <section class="fin-sim-block" aria-label="Comparação">
      ${resultLine('Parcelado no total', money(value.totalCents))}
      ${resultLine('Diferença para o à vista', money(Math.max(0, value.extraCents)), value.extraCents > 0 ? 'is-cost' : '')}
      ${resultLine('Juros embutidos no parcelado', value.embeddedRate ? h`${pct(value.embeddedRate)} ao mês` : 'Nenhum')}
    </section>
    ${savings == null ? h`<p class="fine">Informe quanto seu dinheiro rende ao mês para contar o que ele ganharia enquanto você paga as parcelas.</p>` : ''}`;
}

export function simulationResult(d) {
  if (d.kind === 'antecipar') return anticipateResult(d);
  if (d.kind === 'avista') return cashResult(d);
  return invoiceResult(d);
}

const savingsHint = 'Veja no app do banco quanto rende a sua conta ou o seu investimento.';

function dlgSimulation() {
  const d = ui.dlg.d,
    sim = SIMS[d.kind] || SIMS.fatura;
  let fields;
  if (d.kind === 'antecipar') {
    fields = h`${moneyField('Valor de cada parcela', 'installment', d)}
      ${countField('Quantas faltam', 'times', d)}
      ${moneyField('Para quitar hoje', 'payNow', d, h`<span class="small muted">O valor que o banco ou a loja oferece. Vazio, sem desconto.</span>`)}
      ${rateField('Quanto seu dinheiro rende ao mês', 'savings', d, savingsHint)}`;
  } else if (d.kind === 'avista') {
    fields = h`${moneyField('Preço à vista', 'cash', d)}
      ${countField('Número de parcelas', 'times', d)}
      ${moneyField('Valor de cada parcela', 'installment', d)}
      ${rateField('Quanto seu dinheiro rende ao mês', 'savings', d, savingsHint)}`;
  } else {
    fields = h`${moneyField('Valor da fatura', 'invoice', d)}
      <fieldset class="fin-sim-group full"><legend>Oferta para parcelar</legend>
        ${moneyField('Entrada, se houver', 'down', d)}
        ${countField('Número de parcelas', 'times', d)}
        ${moneyField('Valor de cada parcela', 'installment', d)}
      </fieldset>
      <fieldset class="fin-sim-group full"><legend>Rotativo</legend>
        ${moneyField('Quanto você paga agora', 'payToday', d)}
        ${rateField('Juros do rotativo ao mês', 'rate', d, 'Aparece na fatura, perto do pagamento mínimo.')}
      </fieldset>`;
  }
  return dlgWrap(
    h`<div class="head head-nowrap"><div><p class="dialog-eyebrow">Simular</p><h2 id="dt">${sim.title}</h2></div>${closeBtn}</div>
    <p class="small muted">${sim.lead} A conta é feita na hora e nada fica guardado.</p>
    <form id="dlgform" class="form fin-sim-form" data-form="dlg-finsim">${fields}</form>
    <div class="fin-sim-result" id="fin-sim-result" aria-live="polite">${simulationResult(d)}</div>`,
    h`<button type="button" class="btn back" data-action="dlg-close">Fechar</button>`,
  );
}

export function refreshSimulationResult() {
  const slot = $('#fin-sim-result');
  if (slot && ui.dlg?.type === 'finsim') slot.innerHTML = simulationResult(ui.dlg.d).s;
}

export function finSimulations() {
  return h`<section class="card fin-sims" aria-labelledby="fin-sims-title">
    <div class="head"><div><h2 id="fin-sims-title">Simular antes de decidir</h2><p class="small muted">Contas rápidas de juros, com palavras simples. Nada do que você digita fica guardado.</p></div></div>
    <ul class="fin-sim-list">${Object.entries(SIMS).map(
      ([kind, sim]) =>
        h`<li><button type="button" class="fin-sim-option" data-action="fin-sim" data-k="${kind}">${catChip({
          c: 'var(--accent)',
          i: sim.icon,
        })}<span class="grow"><b>${sim.title}</b><small>${sim.lead}</small></span>${icon('chevRight', 16)}</button></li>`,
    )}</ul>
  </section>`;
}

// ---------- Cartão: melhor dia de compra e limite mês a mês ----------
export function cardBestDay(card) {
  const best = bestPurchaseDay(card, today(), helpers);
  if (!best) return '';
  const pay = best.todayDueDate
    ? h` Comprando hoje, você paga em ${shortDate(best.todayDueDate)}${best.todayDaysToPay > 0 ? `, daqui a ${best.todayDaysToPay} ${plural(best.todayDaysToPay, 'dia', 'dias')}` : ''}.`
    : '';
  return h`<p class="small cc-best-day">${icon('calendar', 14)}<span><b>Melhor dia de compra: dia ${best.bestDay}.</b>${pay}${
    best.goodTimeNow ? ' Agora é uma boa hora para compras maiores.' : ''
  }</span></p>`;
}

export function cardLimitByMonth(card) {
  const rows = futureLimitByMonth(S.finance, card, today(), helpers);
  if (!rows.length) return '';
  const key = `limit-months-${card.id}`;
  return h`<details class="cc-limit-months" id="d-${key}" ${ui.openDetails[key] ? raw('open') : ''}>
    <summary><span>Limite nos próximos meses</span>${icon('chevDown', 14)}</summary>
    <p class="small muted">Quanto já está em cada fatura${card.limitCents ? ' e quanto do limite fica livre depois de pagá-la' : ''}.</p>
    <ul class="list cc-limit-month-list">${rows.map(
      (row) =>
        h`<li><span class="grow"><b>${cap(ymLabel(row.month))}</b><small>${
          row.dueDate ? `vence ${shortDate(row.dueDate)}` : 'sem vencimento'
        }</small></span><span class="cc-limit-month-values"><span>${money(row.cents)}</span>${
          row.freeAfterCents != null ? h`<small>livre depois: ${money(row.freeAfterCents)}</small>` : ''
        }</span></li>`,
    )}</ul>
  </details>`;
}

// ---------- Assinaturas ----------
export function finSubscriptions() {
  const summary = subscriptionSummary(recList(), S.finance.tx, today());
  if (!summary.fixedCount) return '';
  const title = (item) => expenseTitle(item.desc || item.category);
  return h`<section class="card finance-subscriptions" aria-labelledby="fin-subs-title">
    <div class="head"><div><h2 id="fin-subs-title">Assinaturas</h2><p class="small muted">${
      summary.items.length
        ? h`${summary.items.length} ${plural(summary.items.length, 'assinatura', 'assinaturas')}: ${money(summary.monthlyCents)} por mês, <b>${money(summary.yearlyCents)} por ano</b>.`
        : 'Use a categoria Assinaturas nas suas fixas para vê-las separadas aqui.'
    }</p></div></div>
    ${
      summary.increases.length
        ? h`<ul class="fin-sub-alerts" role="list">${summary.increases.map(
            (item) =>
              h`<li class="notice warn">${icon('arrowUp', 15)}<span><b>${title(item.recurrence)}</b> subiu de ${money(item.fromCents)} para ${money(item.toCents)}${
                item.since ? ` em ${shortDate(item.since)}` : ''
              }.</span></li>`,
          )}</ul>`
        : ''
    }
    ${
      summary.items.length
        ? h`<ul class="list fin-sub-list">${summary.items.map((item) => {
            const meta = catMeta({ type: 'out', category: item.category });
            return h`<li class="fr"><button type="button" class="fr-main" data-action="rec-edit" data-id="${item.id}"
              aria-label="Editar assinatura ${title(item)}">${catChip(meta)}<span class="grow"><span class="fr-line1"><span
              class="ttl expense-name">${title(item)}</span><span class="amt out">−${money(item.cents)}</span></span><span
              class="meta2"><span class="fr-line2">Todo dia ${item.day} · ${money(item.cents * 12)} por ano</span></span></span></button></li>`;
          })}</ul>`
        : ''
    }
    <p class="fine">Todas as suas fixas somam ${money(summary.fixedMonthlyCents)} por mês, ${money(summary.fixedMonthlyCents * 12)} por ano.</p>
  </section>`;
}

// ---------- Reserva de emergência ----------
const RESERVE_NAME = /reserva/;
const reserveGoal = () => (S.finance.goals || []).find((goal) => RESERVE_NAME.test(norm(goal.name)));
const reserveMonths = () => ([3, 6, 12].includes(ui.finReserveMonths) ? ui.finReserveMonths : 6);

function reserveData() {
  return emergencyFund(
    {
      transactions: S.finance.tx,
      accounts: S.finance.accounts,
      recurring: recList(),
      currentMonth: thisFinMonth(),
      accountForId: accById,
      startDay: finStartDay(),
      shiftMonth,
    },
    reserveMonths(),
  );
}

export function finEmergencyFund() {
  const data = reserveData();
  const goal = reserveGoal();
  const saved = goal ? linkedGoalProgressCents(goal, S.finance.accounts, S.finance.tx) : data.savedCents;
  const covered = data.monthlyCents > 0 ? Math.floor((saved / data.monthlyCents) * 10) / 10 : null;
  const percent = data.targetCents ? Math.min(100, Math.round((saved / data.targetCents) * 100)) : 0;
  const months = reserveMonths();
  return h`<section class="card finance-reserve" aria-labelledby="fin-reserve-title">
    <div class="head"><div><h2 id="fin-reserve-title">Reserva de emergência</h2><p class="small muted">Dinheiro para viver alguns meses se a renda parar.</p></div></div>
    ${
      !data.basis
        ? h`<p class="small">Registre seus gastos de um mês, ou suas contas fixas, para o Aurora calcular quanto guardar.</p>`
        : h`<p class="small">${
            data.basis === 'average'
              ? h`Você gasta em média <b>${money(data.monthlyCents)}</b> por mês (${data.monthsUsed === 1 ? 'último mês' : `últimos ${data.monthsUsed} meses`}).`
              : h`Suas despesas fixas somam <b>${money(data.monthlyCents)}</b> por mês.`
          }</p>
          <div class="seg fin-reserve-months" role="group" aria-label="Quantos meses guardar">${[3, 6, 12].map(
            (n) =>
              h`<button type="button" data-action="fin-reserve-months" data-n="${n}" aria-pressed="${months === n}">${n} meses</button>`,
          )}</div>
          <div class="fin-reserve-numbers"><span class="small muted">Meta para ${months} meses</span><b class="fh-v">${money(data.targetCents)}</b></div>
          <div class="bar goal-progress" role="progressbar" aria-valuenow="${percent}" aria-valuemin="0" aria-valuemax="100"
            aria-label="Reserva de emergência: ${percent}% da meta"><span style="width:${percent}%"></span></div>
          <p class="small muted">${
            goal
              ? h`No objetivo ${goal.name}: ${money(saved)}`
              : data.hasSavingsAccount
                ? h`Em poupança e investimentos: ${money(saved)}`
                : 'Ainda não há conta de poupança ou investimento cadastrada'
          }${covered != null && saved > 0 && covered >= 0.1 ? h`, o que cobre ${String(covered).replace('.', ',')} ${plural(covered, 'mês', 'meses')}.` : '.'}</p>
          <div class="row"><button type="button" class="btn sm primary" data-action="fin-reserve-goal">${icon('target', 15)}${
            goal ? h`Atualizar objetivo para ${brl(data.targetCents)}` : h`Criar objetivo de ${brl(data.targetCents)}`
          }</button></div>`
    }
  </section>`;
}

// ---------- Ano: imposto de renda e MEI ----------
const currentYear = () => Number(today().slice(0, 4));
const reportYear = () => (Number.isInteger(ui.finYear) ? ui.finYear : currentYear());

export function finMeiCard(year) {
  // Só aparece para quem marcou a conta como MEI no cadastro.
  const accounts = S.finance.accounts.map((account) => ({ ...account, pj: Array.isArray(account.mei) }));
  const mei = meiSummary(S.finance.tx, accounts, year, today());
  if (!mei.hasBusinessAccount) return '';
  const show = (key) => mei.businessAccounts.some((account) => account.mei.includes(key));
  const percent = Math.min(100, mei.percent);
  const das = mei.das;
  const firstPj = mei.businessAccounts[0];
  return h`<section class="card finance-mei" aria-labelledby="fin-mei-title">
    <div class="head"><div><h2 id="fin-mei-title">MEI em ${year}</h2></div></div>
    <ul class="fin-year-list">${mei.businessAccounts.map(
      (account) =>
        h`<li><span>Saldo em ${accountDisplayName(account)}</span><b>${money(accountBalanceOn(account, S.finance.tx, today()))}</b></li>`,
    )}</ul>
    ${
      show('revenue')
        ? h`<div class="fin-reserve-numbers"><span class="small muted">Faturamento no ano</span><b class="fh-v">${money(mei.revenueCents)}</b></div>
    <div class="bar ${mei.percent >= 100 ? 'over' : mei.percent >= 80 ? 'near' : ''}" role="progressbar" aria-valuenow="${percent}"
      aria-valuemin="0" aria-valuemax="100" aria-label="Teto do MEI: ${mei.percent}% usado"><span style="width:${percent}%"></span></div>
    <p class="small">${
      mei.overTolerance
        ? h`<b class="m-bad">Passou mais de 20% do teto de ${brl(mei.capCents)}.</b> Nesse caso o MEI deixa de valer desde janeiro; fale com um contador.`
        : mei.overCap
          ? h`<b class="m-bad">Passou do teto de ${brl(mei.capCents)}.</b> Até 20% acima, você paga a diferença e vira microempresa no ano seguinte.`
          : h`${mei.percent}% do teto de ${brl(mei.capCents)}. Ainda cabem ${money(mei.roomCents)}${
              mei.perMonthRoomCents ? h`, cerca de ${money(mei.perMonthRoomCents)} por mês até dezembro` : ''
            }.`
    }</p>`
        : ''
    }
    ${
      das && show('das')
        ? h`<div class="fin-mei-das ${das.paid ? 'is-ok' : das.late ? 'is-late' : ''}">${icon(das.paid ? 'check' : 'calendar', 16)}<span>${
            das.paid
              ? 'O DAS deste mês está pago.'
              : das.registered
                ? das.late
                  ? 'O DAS deste mês venceu dia 20 e ainda não está marcado como pago.'
                  : 'O DAS deste mês vence dia 20.'
                : 'Nenhum DAS registrado neste mês. Ele vence todo dia 20.'
          }</span>${
            !das.registered
              ? h`<button type="button" class="btn sm" data-action="fin-das-fixed" data-id="${firstPj.id}">Lembrar todo mês</button>`
              : ''
          }</div>`
        : ''
    }
    <ul class="fin-year-list">
      ${show('draws') ? h`<li><span>Você tirou da empresa para você</span><b>${money(mei.withdrawalsCents)}</b></li>` : ''}
      ${show('expenses') ? h`<li><span>Despesas pagas pela empresa</span><b>${money(mei.businessExpensesCents)}</b></li>` : ''}
      ${show('dasn') ? h`<li><span>Declaração anual (DASN-SIMEI) de ${year}</span><b>até 31/05/${year + 1}</b></li>` : ''}
    </ul>
    ${show('revenue') ? h`<details class="fin-mei-how"><summary>Como calculamos</summary><p class="fine">Conta como faturamento o que entrou na conta da empresa, sem as transferências entre suas contas. O teto de ${brl(mei.capCents)} vale para ${year}; no ano em que o CNPJ abriu, ele é proporcional aos meses. Separe as contas: gastos pessoais na conta da empresa confundem a declaração.</p></details>` : ''}
  </section>`;
}

export function finYearReport() {
  const year = reportYear();
  const summary = yearSummary(S.finance.tx, S.finance.accounts, year);
  const topIncome = summary.incomeByCategory.slice(0, 6);
  return h`<div class="mnav fin-year-nav"><button class="ibtn" data-action="fin-year" data-n="-1" aria-label="Ano anterior">${icon('chevLeft', 20)}</button><span
      class="mlabel" aria-live="polite">${year}</span>${
        year !== currentYear()
          ? h`<button class="btn sm" type="button" data-action="fin-year" data-n="0">Este ano</button>`
          : ''
      }<button class="ibtn" data-action="fin-year" data-n="1" aria-label="Próximo ano" ${year >= currentYear() ? raw('disabled') : ''}>${icon('chevRight', 20)}</button></div>
    <section class="card finance-year" aria-labelledby="fin-year-title">
      <div class="head"><div><h2 id="fin-year-title">Para o imposto de renda</h2><p class="small muted">O que você registrou em ${year}, separado como a declaração pede.</p></div></div>
      <div class="fin-reserve-numbers"><span class="small muted">Recebido no ano</span><b class="fh-v fin-income">${money(summary.incomeCents)}</b></div>
      ${
        topIncome.length
          ? h`<ul class="fin-year-list">${topIncome.map(([name, value]) => h`<li><span>${name}</span><b>${money(value)}</b></li>`)}</ul>`
          : h`<p class="small muted">Nenhuma receita registrada em ${year}.</p>`
      }
      <h3>Despesas que podem abater</h3>
      <ul class="fin-year-list">${summary.deductible.map(
        (item) =>
          h`<li><span>${item.label}${item.count ? h` <small class="muted">(${item.count} ${plural(item.count, 'lançamento', 'lançamentos')})</small>` : ''}</span><b>${money(item.cents)}</b></li>`,
      )}</ul>
      ${
        summary.investments.length
          ? h`<h3>Saldo em 31 de dezembro</h3><ul class="fin-year-list">${summary.investments.map(
              ({ account, cents }) =>
                h`<li><span class="user-value">${accountDisplayName(account)}</span><b>${money(cents)}</b></li>`,
            )}</ul>`
          : ''
      }
      <p class="fine">Saúde abate sem limite e educação tem um limite por pessoa, só com recibo ou nota no seu CPF. O Aurora só soma o que você registrou; confira com os informes do banco e da empresa.</p>
    </section>
    ${finMeiCard(year)}`;
}

// ---------- Ações ----------
export const FINANCE_TOOL_ACTIONS = {
  'fin-sim': (el) => {
    const kind = Object.hasOwn(SIMS, el.dataset.k) ? el.dataset.k : 'fatura';
    const d = { kind };
    if (el.dataset.installment) d.installment = moneyIn(Number(el.dataset.installment));
    if (el.dataset.times) d.times = el.dataset.times;
    if (el.dataset.invoice) d.invoice = moneyIn(Number(el.dataset.invoice));
    dlgOpen('finsim', d);
  },
  'fin-reserve-months': (el) => {
    const n = Number(el.dataset.n);
    ui.finReserveMonths = [3, 6, 12].includes(n) ? n : 6;
    render();
  },
  'fin-reserve-goal': () => {
    const data = reserveData();
    if (!data.targetCents) return;
    const goal = reserveGoal();
    if (goal) {
      dlgOpen('goal', {
        id: goal.id,
        name: goal.name,
        target: moneyIn(data.targetCents),
        saved: moneyIn(linkedGoalProgressCents(goal, S.finance.accounts, S.finance.tx)),
        linkedAccountId: goal.linkedAccountId || '',
        deadline: goal.deadline || '',
      });
      return;
    }
    const savingsAccount = S.finance.accounts.find((account) => account.type === 'savings');
    dlgOpen('goal', {
      name: 'Reserva de emergência',
      target: moneyIn(data.targetCents),
      saved: savingsAccount ? '' : moneyIn(data.savedCents),
      linkedAccountId: savingsAccount?.id || '',
      deadline: '',
    });
  },
  'fin-year': (el) => {
    const n = Number(el.dataset.n);
    const year = reportYear();
    ui.finYear = n === 0 ? currentYear() : Math.min(currentYear(), year + (n > 0 ? 1 : -1));
    render();
  },
  'fin-das-fixed': (el) => {
    const account = accById(el.dataset.id);
    const now = today();
    const day20 = `${now.slice(0, 7)}-20`;
    const date = day20 >= now ? day20 : `${shiftMonth(now.slice(0, 7), 1)}-20`;
    const category = catNames('out').find((name) => /^impost/.test(norm(name)));
    newTxDlg('out', false, 'fixed', {
      accountId: account && !isCredit(account) ? account.id : undefined,
      date,
      desc: 'DAS MEI',
      ...(category ? { category } : {}),
    });
  },
};

export function registerFinanceTools() {
  Object.assign(DLG, { finsim: dlgSimulation });
  Object.assign(ACTIONS, FINANCE_TOOL_ACTIONS);
  // Enter num campo da simulação não envia nada: a conta já aparece enquanto se digita.
  Object.assign(FORMS, { 'dlg-finsim': () => {} });
}
