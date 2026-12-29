// Objetivos, o que se repete todo mês e as simulações.
import { shortDate } from '../../utils/dates.js';
import { goalMonthlyPlan } from '../../features/finance/calculations.js';
import { goalsWithProgress, monthlyItems } from '../../features/finance/wallet.js';
import { goalRow } from '../../ui/goal.js';
import { duo } from '../../ui/icons.js';
import { block, emptyState, list, listRow } from '../../ui/lists.js';
import { brl } from '../../utils/currency.js';
import { h } from '../../utils/dom.js';
import { SIMULATIONS } from '../sheets/simulation.js';
import { financeHeader } from './finance-header.js';

const num = (cents, sign = '') => h`<span class="num">${sign}${brl(cents)}</span>`;

function goalNote({ goal, cents, share }, today) {
  if (share >= 1) return 'Pronto';
  const { overdue, perMonthCents } = goalMonthlyPlan(goal, cents, today);
  const plan = overdue
    ? `, o prazo era ${shortDate(goal.deadline)}`
    : perMonthCents
      ? `, guarde ${brl(perMonthCents)} por mês até ${shortDate(goal.deadline)}`
      : '';
  return h`${num(cents)} de ${num(goal.targetCents)}${plan}`;
}

/** @param {import('../app.js').App} app */
export function plansScreen(app) {
  const goals = (finance) =>
    h`${goalsWithProgress(finance).map((item) =>
      goalRow({
        title: item.goal.name,
        note: goalNote(item, app.today),
        share: item.share,
        data: { action: 'goal', id: item.goal.id },
        action: h`<button class="btn btn-light btn-sm" type="button" data-action="save-for" data-id="${item.goal.id}"
          aria-label="Guardar em ${item.goal.name}">Guardar</button>`,
      }),
    )}${list([listRow({ lead: duo('piggy-bank'), title: 'Novo objetivo', data: { action: 'new-goal' } })])}`;

  const monthlyRow = (item) =>
    listRow({
      date: `dia ${item.day}`,
      title: item.desc || item.category,
      note: item.note,
      trail: num(item.cents, item.type === 'in' ? '+ ' : ''),
      data: { action: item.kind === 'fixed' ? 'fixed' : 'entry', id: item.id },
    });

  const monthlyGroup = (title, { items, cents }) =>
    items.length > 0 &&
    h`<div class="list-head"><small>${title}</small><small>${num(cents)}</small></div>${list(items.map(monthlyRow))}`;

  return {
    dock: () => ({}),
    draw() {
      const { finance } = app.account;
      const { income, expenses } = monthlyItems(finance, app.today);
      return h`${financeHeader('planos', { finance, prefs: app.account.settings.prefs })}<div class="answer-columns"><div>${
        finance.goals.length
          ? block('Objetivos', goals(finance))
          : emptyState({
              icon: 'piggy-bank',
              title: 'Juntar para quê?',
              text: 'Diga o que você quer e quanto custa. O sol mostra quanto falta.',
              actions: h`<button class="btn btn-primary" type="button" data-action="new-goal">Novo objetivo</button>`,
            })
      }</div><div>${block(
        'Todo mês',
        income.items.length || expenses.items.length
          ? h`${monthlyGroup('Entra', income)}${monthlyGroup('Sai', expenses)}`
          : h`<p class="block-empty">Ao lançar, ligue “Todo mês”. No dia certo, volta para Hoje.</p>`,
      )}${block(
        'Simular antes de decidir',
        list(
          Object.entries(SIMULATIONS).map(([id, { title, note, icon }]) =>
            listRow({ lead: duo(icon), title, note, data: { action: 'simulate', id } }),
          ),
        ),
      )}</div></div>`;
    },
    actions: {
      'new-goal': () => app.money.goal(''),
      goal: ({ id }) => app.money.goal(id),
      'save-for': ({ id }) => app.money.save(id),
      fixed: ({ id }) => app.money.fixed(id),
      simulate: ({ id }) => app.money.simulate(id),
    },
  };
}
