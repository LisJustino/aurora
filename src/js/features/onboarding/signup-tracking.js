import { MENU_ITEMS, normalizeVisibleMenuItems } from '../navigation/menu.js';

// Primeira pergunta do cadastro: "O que você quer acompanhar?".
// Tarefas e o dia já vêm em toda conta; aqui a pessoa liga as outras áreas.
export const SIGNUP_TRACKING_OPTIONS = [
  { id: 'habits', title: 'Hábitos', description: 'Rotina e constância, dia após dia.' },
  { id: 'finances', title: 'Finanças', description: 'Contas, cartões, gastos e objetivos.' },
  { id: 'cycle', title: 'Ciclo', description: 'Sinais do dia e estimativas do ciclo.' },
];

const SIGNUP_TRACKING_IDS = new Set(SIGNUP_TRACKING_OPTIONS.map((option) => option.id));

export function normalizeSignupTracking(value) {
  if (!Array.isArray(value)) return null;
  return [...new Set(value.filter((id) => SIGNUP_TRACKING_IDS.has(id)))];
}

// Liga as áreas escolhidas no cadastro. Só vale para conta nova, que ainda não passou pela
// personalização inicial; ela abre depois direto na cor do app, sem repetir a pergunta.
export function applySignupTracking(settings, tracking) {
  const chosen = normalizeSignupTracking(tracking);
  if (!chosen || !settings || settings.onboardingComplete) return null;
  chosen.forEach((area) => {
    if (!Object.hasOwn(settings.areas, area)) return;
    settings.areas[area] = true;
    const menuItem = MENU_ITEMS.find((item) => item.area === area);
    if (menuItem) {
      settings.prefs.visibleMenuItems = normalizeVisibleMenuItems([...settings.prefs.visibleMenuItems, menuItem.id]);
    }
  });
  return chosen;
}
