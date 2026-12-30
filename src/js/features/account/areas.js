// @ts-check
// O que aparece no app. Desligar uma parte só esconde: o que foi registrado continua na conta.
import { isAreaOn } from '../cycle/access.js';

export const AREAS = [
  { id: 'finances', title: 'Finanças', note: 'Contas, cartão e saldo', icon: 'pie-chart', hue: 'purple' },
  { id: 'habits', title: 'Hábitos', note: 'O que você faz todo dia', icon: 'heart', hue: 'teal' },
  { id: 'diary', title: 'Diário', note: 'Como foi o seu dia', icon: 'chat-square-text', hue: 'yellow' },
  { id: 'cycle', title: 'Ciclo', note: 'Período, sintomas e previsão', icon: 'droplet', hue: 'red' },
];

/** @param {{ areas: any, profile: any }} settings */
export const areasOf = ({ areas, profile }) =>
  AREAS.map((area) => ({ ...area, isOn: isAreaOn(areas, area.id, profile) }));

export function setArea(account, id, isOn) {
  account.settings.areas = {
    ...account.settings.areas,
    [id]: isOn,
    ...(id === 'cycle' ? { cycleChosen: true } : {}),
  };
}
