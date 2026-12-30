// Os ciclos que passaram, os próximos períodos previstos e o que costuma se repetir.
import { TOPICS } from '../../features/cycle/day-log.js';
import { optionIcon } from '../../features/cycle/option-icons.js';
import { cycleOverview, goalOf } from '../../features/cycle/overview.js';
import { capitalize, dateLabel, plural } from '../../features/day/labels.js';
import { topicColor } from '../cycle-log.js';
import { backLink } from '../../ui/controls.js';
import { duo } from '../../ui/icons.js';
import { block, emptyState, list, listRow } from '../../ui/lists.js';
import { MESES, shortDate } from '../../utils/dates.js';
import { h } from '../../utils/dom.js';
import { hrefOf } from '../navigation.js';
import { openPeriodSheet } from '../sheets/period.js';

const days = (count) => plural(count, 'dia', 'dias');
const infoRow = (title, note, drawing = 'info-circle', color = '') =>
  listRow({ lead: h`<span style="${color && `--duo:${color}`}">${duo(drawing)}</span>`, title, note });

/** @param {import('../app.js').App} app */
export function cycleHistoryScreen(app) {
  function past({ history, stats, day }) {
    if (!history.length) return '';
    const longest = Math.max(...history.map(({ length }) => length || day), 1);
    const row = ({ start, length, periodLength }) => {
      const total = Math.max(length || day, periodLength);
      const text = length ? days(length) : `dia ${day}`;
      return h`<button class="bar-row is-cycle" type="button" data-action="period" data-value="${start}"
        data-days="${periodLength}" aria-label="${MESES[Number(start.slice(5, 7)) - 1]} ${text}, ciclo de ${dateLabel(start)}, período de ${days(periodLength)}"><small>${MESES[Number(start.slice(5, 7)) - 1]}</small>
        <i style="--share:${Math.max(6, Math.round((total / longest) * 100))}%;--period:${Math.round((periodLength / total) * 100)}%"></i><b>${text}</b></button>`;
    };
    return block(
      'Seus ciclos',
      h`${history.map(row)}<p class="form-text">O começo de cada barra é o período.${
        stats.min !== stats.max && ` Os ciclos vão de ${stats.min} a ${stats.max} dias.`
      }</p>${list([listRow({ lead: duo('plus-lg'), title: 'Período anterior', data: { action: 'period', value: '' } })])}`,
      stats.avg && `em média, ${stats.avg} dias`,
    );
  }

  const ahead = ({ forecasts }) =>
    forecasts.length > 0 &&
    block(
      'O que vem',
      list(
        forecasts.map(({ start, end, fertileStart, fertileEnd }) =>
          infoRow(
            `${shortDate(start)} a ${shortDate(end)}`,
            fertileStart && `Janela fértil de ${shortDate(fertileStart)} a ${shortDate(fertileEnd)}`,
            'calendar-heart',
            'var(--c-red)',
          ),
        ),
      ),
    );

  const repeats = (view) =>
    view.repeats.length > 0 &&
    block(
      'O que se repete',
      list(
        view.repeats.map(({ category, value, title, when, count }) =>
          infoRow(
            title,
            capitalize(`${when}, ${count}`),
            optionIcon(category, value) || TOPICS.find(({ id }) => id === category)?.icon,
            topicColor(category),
          ),
        ),
      ),
    );

  function content() {
    const { account, today, hasCycle } = app;
    // Escondido, desligado ou sem autorização, a explicação e o botão estão na tela do Ciclo.
    const isClosed = !hasCycle || account.settings.prefs.cycleDiscreet === true;
    const view = isClosed || goalOf(account).kind === 'pregnant' ? null : cycleOverview(account, today);
    if (!view || !(view.history.length + view.forecasts.length + view.repeats.length))
      return emptyState({
        icon: 'calendar-heart',
        title: 'Nada para mostrar agora',
        text: isClosed ? 'O Ciclo está desligado ou escondido.' : 'Anote um período para ver os ciclos e as previsões.',
      });
    return h`<div class="answer-columns"><div>${past(view)}</div><div>${ahead(view)}${repeats(view)}</div></div>`;
  }

  return {
    draw: () =>
      h`${backLink({ title: 'Ciclo', href: hrefOf('ciclo') })}<div class="page-title"><h1 tabindex="-1">Histórico e previsões</h1></div>${content()}`,
    actions: {
      period: ({ value, days: length }) =>
        openPeriodSheet(app, value ? { start: value, days: Number(length) || 1 } : undefined),
    },
  };
}
