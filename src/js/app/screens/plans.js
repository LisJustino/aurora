// Objetivos, o que se repete todo mês e as simulações.
import { shortDate } from '../../utils/dates.js';
import { goalMonthlyPlan } from '../../features/finance/calculations.js';
import { categoryColor, categoryIcon } from '../../features/finance/colors.js';
import { goalsWithProgress, monthlyItems } from '../../features/finance/wallet.js';
import { goalIcon } from '../../features/planning/goal-icons.js';
import { iconButton } from '../../ui/controls.js';
import { goalHue, goalRow } from '../../ui/goal.js';
import { duo } from '../../ui/icons.js';
import { block, emptyState, list, listRow } from '../../ui/lists.js';
import { brl } from '../../utils/currency.js';
import { h } from '../../utils/dom.js';
import { SIMULATIONS } from '../sheets/simulation.js';
import { financeHeader } from './finance-header.js';

const num = (cents, sign = '') => h`<span class="num">${sign}${brl(cents)}</span>`;

/** O dia do prazo, com o ano quando não é este. */
const deadlineLabel = (deadline, today) =>
  `${shortDate(deadline)}${deadline.slice(0, 4) === today.slice(0, 4) ? '' : ` de ${deadline.slice(0, 4)}`}`;

function goalNote({ goal, cents, share }, today) {
  if (share >= 1) return 'Pronto';
  const { overdue, perMonthCents, remainingCents } = goalMonthlyPlan(goal, cents, today);
  const plan = overdue
    ? h`o prazo era ${deadlineLabel(goal.deadline, today)}`
    : perMonthCents
      ? h`guarde ${num(perMonthCents)} por mês até ${deadlineLabel(goal.deadline, today)}`
      : h`faltam ${num(remainingCents)}`;
  return h`${num(cents)} de ${num(goal.targetCents)} · <span>${plan}</span>`;
}

/** @param {import('../app.js').App} app */
export function plansScreen(app) {
  const goals = (finance) =>
    h`${goalsWithProgress(finance).map((item, index) =>
      goalRow({
        title: item.goal.name,
        note: goalNote(item, app.today),
        share: item.share,
        color: goalHue(index),
        icon: goalIcon({ title: item.goal.name, link: 'finance-goal' }),
        data: { action: 'goal', id: item.goal.id },
        action: iconButton({
          title: `Guardar em ${item.goal.name}`,
          icon: 'plus-lg',
          data: { action: 'save-for', id: item.goal.id },
        }),
      }),
    )}${list([listRow({ lead: duo('piggy-bank'), title: 'Novo objetivo', data: { action: 'new-goal' } })])}`;

  const monthlyRow = (item) =>
    listRow({
      lead: h`<i class="item-mark entry-mark"${item.category && h` style="--hue:${categoryColor(app.account, item.category)}"`}>${duo(categoryIcon(app.account, item.category || ''))}</i>`,
      title: item.desc || item.category,
      note: `Dia ${item.day}${item.note && ` · ${item.note}`}`,
      trail: num(item.cents, item.type === 'in' ? '+ ' : ''),
      data: { action: item.kind === 'fixed' ? 'fixed' : 'entry', id: item.id },
    });

  /** Um bloco para o que sai e outro para o que entra, cada um com o total. */
  const monthlyGroup = (title, { items, cents }) =>
    items.length > 0 && block(title, list(items.map(monthlyRow)), num(cents));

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
              text: 'Diga o que você quer e quanto custa. A barra mostra quanto falta.',
              actions: h`<button class="btn btn-primary" type="button" data-action="new-goal">Novo objetivo</button>`,
            })
      }</div><div>${
        income.items.length || expenses.items.length
          ? h`${monthlyGroup('Sai todo mês', expenses)}${monthlyGroup('Entra todo mês', income)}`
          : block('Todo mês', h`<p class="block-empty">Ao lançar, ligue “Todo mês”. No dia certo, volta para Hoje.</p>`)
      }${block(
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
