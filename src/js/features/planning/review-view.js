import { h } from '../../utils/dom.js';
import { brl } from '../../utils/currency.js';

// Revisão semanal: recebe os dados já calculados e só desenha a tela.
export function renderWeeklyReviewView(model, { taskRow }) {
  const { review, week, weekMoney = null, currentReflection = '', reflectionEditing = false, formatDay } = model;
  const { highlights = [], weekSuns = '' } = model;
  return h`<div class="weekly-review">
    <section class="weekly-review-hero"><h2>Sua semana</h2><p>${model.range || `De ${formatDay(week[0])} a ${formatDay(week[6])}.`}</p>${weekSuns}</section>
    <section class="weekly-review-highlights" aria-label="Destaques da semana">${highlights.map(
      (item) =>
        h`<div class="weekly-highlight"><b>${item.value}</b><span>${item.label}</span>${
          item.compare ? h`<small>${item.compare}</small>` : ''
        }</div>`,
    )}</section>
    ${
      weekMoney
        ? h`<section class="card weekly-review-money" aria-labelledby="weekly-money-title">
      <div class="head"><h3 id="weekly-money-title">Contas e limites</h3></div>
      ${
        weekMoney.budget
          ? h`<p class="small muted">${
              weekMoney.hidden
                ? `Limites do mês: ${weekMoney.budget.over.length ? `${weekMoney.budget.over.length} acima do combinado.` : 'tudo dentro do combinado.'}`
                : `Limites do mês: ${brl(weekMoney.budget.spent)} de ${brl(weekMoney.budget.limit)}${weekMoney.budget.over.length ? `. Acima do limite: ${weekMoney.budget.over.slice(0, 3).join(', ')}${weekMoney.budget.over.length > 3 ? ` e mais ${weekMoney.budget.over.length - 3}` : ''}.` : ', dentro do combinado.'}`
            }</p>`
          : ''
      }
      ${
        weekMoney.dues.length
          ? h`<p class="small muted">Vencem na próxima semana: ${weekMoney.dues
              .slice(0, 3)
              .map((item) => `${item.label}${weekMoney.hidden ? '' : ` (${brl(item.cents)})`}`)
              .join(', ')}${weekMoney.dues.length > 3 ? ` e mais ${weekMoney.dues.length - 3}` : ''}.</p>`
          : h`<p class="small muted">Nenhuma conta vence na próxima semana.</p>`
      }
    </section>`
        : ''
    }
    <section class="card weekly-review-tasks" aria-labelledby="weekly-overdue-title">
      <div class="head"><h3 id="weekly-overdue-title">Tarefas atrasadas</h3>${
        review.tasks.overdue > 0
          ? h`<button type="button" class="btn sm" data-action="tasks-reschedule-overdue"
              data-when="today">Mover para hoje</button>`
          : h`<span class="small muted">0</span>`
      }</div>
      ${
        review.tasks.overdueTasks.length
          ? h`<ul class="list">${review.tasks.overdueTasks.map((task) => taskRow(task))}</ul>`
          : h`<p class="small muted" role="status">Nenhuma tarefa atrasada.</p>`
      }
    </section>
    <section class="card weekly-review-tasks" aria-labelledby="weekly-next-title">
      <div class="head"><div><h3 id="weekly-next-title">Próxima semana</h3><p
        class="small muted">${formatDay(review.nextWeek.start)} a ${formatDay(review.nextWeek.end)}</p></div><span
        class="small muted">${review.nextWeek.tasks.length ? `${review.nextWeek.tasks.length} ${review.nextWeek.tasks.length === 1 ? 'tarefa' : 'tarefas'}` : ''}</span></div>
      ${
        review.nextWeek.tasks.length
          ? h`<ul class="list">${review.nextWeek.tasks.map((task) => taskRow(task, true))}</ul>`
          : h`<p class="small muted" role="status">Nenhuma tarefa planejada para a próxima semana.</p>`
      }
    </section>
    ${
      currentReflection && !reflectionEditing
        ? h`<section class="card weekly-reflection is-answered" aria-labelledby="weekly-reflection-title">
      <div class="head"><div><p class="section-kicker">Para a próxima semana</p><h2
        id="weekly-reflection-title">${currentReflection}</h2></div><button type="button" class="btn sm"
        data-action="weekly-reflection-edit">Mudar</button></div>
      <p class="small muted" role="status">Sua resposta está salva na revisão desta semana.</p>
    </section>`
        : h`<section class="card weekly-reflection" aria-labelledby="weekly-reflection-title">
      <div class="head"><div><p class="section-kicker">Reflexão da semana</p><h2
        id="weekly-reflection-title">O que você quer levar para a próxima semana?</h2></div></div>
      <p class="small muted">Escolha um atalho ou escreva uma nota curta.</p>
      <div class="weekly-review-choices" role="group" aria-label="Respostas rápidas">
        ${['Menos tarefas', 'Mais pausas', 'Manter assim'].map(
          (choice) => h`<button type="button" class="btn"
          data-action="weekly-reflection-save" data-v="${choice}"
          aria-pressed="${String(currentReflection === choice)}">${choice}</button>`,
        )}
      </div>
      <form class="weekly-reflection-form" data-form="weekly-reflection-custom">
        <label class="sr" for="weekly-reflection-text">Escreva sua própria reflexão</label>
        <textarea id="weekly-reflection-text" name="text" rows="2" maxlength="500"
          placeholder="Ou escreva o que quer priorizar na próxima semana…">${
            ['Menos tarefas', 'Mais pausas', 'Manter assim'].includes(currentReflection) ? '' : currentReflection
          }</textarea>
        <button type="submit" class="btn sm primary">Salvar nota</button>
      </form>
    </section>`
    }
  </div>`;
}
