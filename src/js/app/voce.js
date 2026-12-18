import { h } from '../utils/dom.js';
import { fullDayLabel, today } from '../utils/dates.js';

// "Cuidados" junta Hábitos, Diário e Ciclo numa aba só (direção A). As três seguem sendo telas
// próprias (/habitos e /ciclo); este cabeçalho dá a elas o mesmo título e uma fileira de abas.
// Quem chama diz quais áreas estão ligadas, para este módulo não depender do shell.
// `picker` é o seletor da tela (view-picker.js): o segundo nível de abas, ao lado do título.
export function voceHead(current, { habits = true, cycle = true, actions = '', picker = '' } = {}) {
  const tabs = [habits ? ['habitos', 'Hábitos'] : null, ['diario', 'Diário'], cycle ? ['ciclo', 'Ciclo'] : null].filter(
    Boolean,
  );
  return h`<header class="screen-head voce-head"><p class="voce-kicker">${fullDayLabel(today())}</p><div
    class="voce-head-row"><h1>Cuidados</h1>${picker}${actions}</div></header><div class="seg voce-seg" role="group"
    aria-label="Cuidados">${tabs.map(
      ([id, label]) =>
        h`<button type="button" class="${id === current ? 'is-active' : ''}" data-action="voce-tab" data-v="${id}"
      aria-pressed="${String(id === current)}">${label}</button>`,
    )}</div>`;
}
