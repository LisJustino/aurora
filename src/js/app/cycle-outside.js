import { today } from '../utils/dates.js';
import { isAreaOn } from '../features/cycle/access.js';
import { cyclePhaseCalendar } from '../features/cycle/ahead.js';
import { cycleGoalKind } from '../features/cycle/goal.js';
import { hasCurrentCycleDataConsent } from '../services/cycle-consent.js';
import { accountSession, S, ui } from './state.js';

// Fase do ciclo para mostrar fora do Ciclo (os dias da semana do Planejar e as ideias de Hábitos).
// Segue as mesmas condições da agenda: nada em demonstração, com exemplos, no modo discreto,
// com o Ciclo desligado ou sem o consentimento atual.
export function cyclePhasesOutside() {
  const prefs = S.settings?.prefs || {};
  if (ui.preview || prefs.sample || prefs.cycleDiscreet || !isAreaOn(S.settings?.areas, 'cycle', S.settings?.profile))
    return null;
  if (!hasCurrentCycleDataConsent(accountSession?.user)) return null;
  const goal = prefs.cycleGoal || { kind: 'track' };
  const goalKind = cycleGoalKind(goal);
  return cyclePhaseCalendar({
    cycleLog: S.cycleLog,
    cycle: S.cycle,
    asOfDate: today(),
    goalKind,
    onPill: Boolean(goal.pill) && ['track', 'perimenopause'].includes(goalKind),
  });
}
