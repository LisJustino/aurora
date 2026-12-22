import { h, raw } from '../utils/dom.js';
import { brandMarkSvg, BRAND_ICON_COLORS } from '../utils/brand-mark.js';
import { icon } from '../utils/icons.js';
import { isNativeApp } from '../utils/platform.js';
import {
  APP_ICONS,
  appIconOk,
  CUSTOM_DEFAULT,
  CUSTOM_PALETTE,
  hexOk,
  LOOK_DEFAULT,
  normalizeThemeId,
  PALETTES,
  TEXT_SCALE_MAX,
  TEXT_SCALE_MIN,
} from '../features/appearance/palettes.js';
import { renderSettingsSegment as settingsSegment } from '../features/settings/view.js';
import { accessibilityOption } from './render.js';
import { isWaterHabit } from '../features/habits/model.js';
import { waterGoalForHabit } from '../features/habits/water-goal.js';
import { S, settingsView } from './state.js';

// Ajustes: aparência
export const HOME_MESSAGE_PRESETS = Object.freeze([
  'Um passo de cada vez.',
  'Foco no que importa hoje.',
  'Ritmo leve, mente tranquila.',
  'Constância vence intensidade.',
]);
const WATER_GOAL_PRESETS = Object.freeze([
  [1500, '1,5 L'],
  [2000, '2 L'],
  [2500, '2,5 L'],
  [3000, '3 L'],
]);
const settingsGroup = (id, title, description, content) =>
  h`<section class="appearance-settings-group" aria-labelledby="${id}"><div class="appearance-settings-copy"><h3
    id="${id}">${title}</h3><p>${description}</p></div>${content}</section>`;

export function aparencia(s) {
  s = settingsView();
  const L = s.look;
  const theme = normalizeThemeId(s.theme, L);
  const customSelected = theme === CUSTOM_PALETTE;
  const customColor = hexOk(L.custom) ? L.custom : CUSTOM_DEFAULT;
  const appIcon = appIconOk(L.appIcon) ? L.appIcon : LOOK_DEFAULT.appIcon;
  const currentPalette = customSelected ? 'personalizada' : PALETTES[theme][0];
  const textPercent = Math.round((L.textScale || 1) * 100);
  const systemReducesMotion =
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  const group = settingsGroup;
  const defaultAppearance =
    theme === 'rose' &&
    L.textScale === LOOK_DEFAULT.textScale &&
    !L.contrast &&
    !L.reduceMotion &&
    appIcon === LOOK_DEFAULT.appIcon;
  return h`<form class="card settings-section-card appearance-settings" data-form="settings-save" aria-labelledby="appearance-settings-title">
    <div class="settings-section-heading has-action appearance-settings-heading"><div><h2
      id="appearance-settings-title">Aparência e leitura</h2><p>Tema, cores, tamanho do texto e acessibilidade. As alterações são salvas automaticamente.</p></div><button
      type="button" class="btn sm"
      data-action="appearance-reset" ${defaultAppearance ? raw('disabled') : ''}>Restaurar padrão visual</button></div>
    ${group(
      'appearance-mode-title',
      'Tema',
      'Claro, escuro ou o mesmo do seu aparelho. O tema é salvo ao tocar.',
      h`<div class="seg appearance-mode-seg" role="group" aria-label="Tema">${[
        ['auto', 'Automático', 'monitor'],
        ['light', 'Claro', 'sun'],
        ['dark', 'Escuro', 'moon'],
      ].map(
        ([value, text, ic]) =>
          h`<button type="button" id="personalization-mode-${value}" aria-pressed="${String(L.mode === value)}"
            data-action="accessibility-mode" data-v="${value}">${icon(ic, 16)}<span>${text}</span></button>`,
      )}</div>`,
    )}
    ${group(
      'appearance-color-title',
      'Cor de destaque',
      `Cor atual: ${currentPalette}. As áreas mantêm sempre a própria cor e o próprio ícone.`,
      h`<div class="swatches appearance-swatches" role="group"
        aria-label="Cor de destaque">${Object.entries(PALETTES).map(
          ([k, [n, , dark]]) => h`<button type="button"
        class="swatch" aria-label="Cor ${n}" aria-pressed="${String(theme === k)}" data-action="set-theme"
        data-v="${k}"><i style="background:${dark}" aria-hidden="true"></i><span>${n}</span></button>`,
        )}<label class="swatch appearance-custom-color${customSelected ? ' is-selected' : ''}"><i
          class="appearance-custom-preview"${customSelected ? raw(` style="background:${customColor}"`) : ''}
          aria-hidden="true"></i><span>Personalizada</span><input class="appearance-custom-input" type="color" data-change="look-custom"
          value="${customColor}" aria-label="Escolher uma cor personalizada"></label></div>
      <p class="small muted appearance-custom-note">Na cor personalizada, o Aurora escurece ou clareia o tom quando
        precisa, para o texto continuar fácil de ler no claro e no escuro.</p>`,
    )}
    ${
      isNativeApp()
        ? ''
        : group(
            'appearance-icon-title',
            'Ícone do app',
            `Ícone atual: ${APP_ICONS.find(([id]) => id === appIcon)[1]}. No iPhone, o ícone só muda quando o aurora é adicionado de novo à tela de início pelo Safari: o iPhone não deixa trocar o ícone de um app já instalado.`,
            h`<div class="app-icon-options" role="radiogroup" aria-label="Cor do ícone do app">${APP_ICONS.map(
              ([
                id,
                name,
              ]) => h`<button type="button" class="app-icon-option" role="radio" aria-checked="${String(appIcon === id)}"
          data-action="set-app-icon" data-v="${id}"><span class="app-icon-preview" aria-hidden="true">${raw(
            brandMarkSvg({ size: 56, shape: 'rounded', colors: BRAND_ICON_COLORS[id] }),
          )}</span><span>${name}</span></button>`,
            )}</div>`,
          )
    }
    ${group(
      'appearance-reading-title',
      'Tamanho do texto',
      'Começa no tamanho de texto do seu celular. O tracinho marca esse tamanho.',
      h`<div class="text-scale-control">
      <div class="text-scale-row"><span class="text-scale-small" aria-hidden="true">A</span><span
        class="text-scale-track" style="--text-scale-device:${((1 - TEXT_SCALE_MIN) / (TEXT_SCALE_MAX - TEXT_SCALE_MIN)) * 100}%"><input
        type="range" id="settings-text-scale" min="${TEXT_SCALE_MIN}" max="${TEXT_SCALE_MAX}" step="0.05"
        value="${L.textScale || 1}" data-change="look-text-scale"
        aria-label="Tamanho do texto" aria-valuetext="${textPercent}% do tamanho do celular"></span><span
        class="text-scale-large" aria-hidden="true">A</span></div>
      <div class="text-scale-preview" aria-hidden="true"><p>Dentista às 14h</p><small>Hoje, Saúde</small></div>
      <button type="button" class="btn sm ghost" data-action="text-scale-device"
        ${L.textScale === 1 ? raw('disabled') : ''}>Voltar ao do celular</button>
    </div>`,
    )}
    ${group(
      'appearance-accessibility-title',
      'Acessibilidade',
      'Contraste e movimento valem para todas as telas.',
      h`<div class="accessibility-options accessibility-settings-options">
      ${accessibilityOption('settings-accessibility-contrast', 'accessibility-contrast', 'Alto contraste', 'Reforça textos, bordas e foco.', L.contrast)}
      ${accessibilityOption(
        'settings-accessibility-motion',
        'accessibility-motion',
        'Reduzir movimento',
        systemReducesMotion
          ? 'Seguindo o celular, que já pede menos movimento. O sol esmaece em vez de deslizar.'
          : 'O sol esmaece em vez de deslizar e o “Dia completo” aparece parado.',
        L.reduceMotion || systemReducesMotion,
      )}
      ${accessibilityOption('settings-accessibility-underline', 'accessibility-underline', 'Sublinhar links', 'Links sempre sublinhados.', L.underlineLinks)}
    </div>`,
    )}
  </form>`;
}

// Ajustes: rotina e preferências (o que não é aparência).
export function rotina(s) {
  s = settingsView();
  const waterHabit = S.habits.find((habit) => (habit.status || 'active') !== 'archived' && isWaterHabit(habit));
  const waterGoalMl = waterHabit ? waterGoalForHabit(waterHabit, s.prefs.waterGoalMl) : s.prefs.waterGoalMl || 2000;
  const waterPresetMatches = WATER_GOAL_PRESETS.some(([value]) => value === waterGoalMl);
  return h`<form class="card settings-section-card appearance-settings" data-form="settings-save" aria-labelledby="routine-settings-title">
    <div class="settings-section-heading"><div><h2
      id="routine-settings-title">Rotina e preferências</h2></div></div>
    ${settingsGroup(
      'routine-calendar-title',
      'Semana, água e telas',
      waterHabit
        ? 'A meta de água daqui é a mesma do seu hábito de água: mudar num lugar muda no outro.'
        : 'A meta de água vale para quando você criar o hábito de água.',
      h`<div class="routine-settings-stack">
      <div class="appearance-settings-controls">
        <div class="appearance-settings-option" id="routine-week-start" tabindex="-1"><span
          class="appearance-settings-label">A semana começa na</span>${settingsSegment(
            s.look,
            'weekStart',
            'Primeiro dia da semana',
            [
              [1, 'Segunda-feira'],
              [0, 'Domingo'],
              [5, 'Sábado'],
            ],
            'preferences-week-start',
          )}</div>
        <div class="appearance-settings-option"><span
          class="appearance-settings-label">Tom das mensagens</span>${settingsSegment(
            s.look,
            'voice',
            'Tom das mensagens',
            [
              ['calmo', 'Calmo'],
              ['animado', 'Animado'],
            ],
            'preferences-voice',
          )}</div>
        <div class="appearance-settings-option" id="routine-water-goal" tabindex="-1"><span
          class="appearance-settings-label">Meta diária de água${waterPresetMatches ? '' : ` · ${waterGoalMl.toLocaleString('pt-BR')} mL`}</span><div
          class="seg" role="group" aria-label="Meta diária de água padrão">${WATER_GOAL_PRESETS.map(
            ([value, label]) =>
              h`<button type="button" data-action="preferences-water-goal" data-v="${value}"
                aria-pressed="${String(waterGoalMl === value)}">${label}</button>`,
          )}</div></div>
      </div>
      <div class="accessibility-options accessibility-settings-options routine-settings-options">
        ${accessibilityOption('settings-accessibility-vibration', 'accessibility-vibration', 'Retorno tátil', 'Vibração sutil ao concluir tarefas, hábitos e registros.', s.prefs.vibrationEnabled !== false)}
        ${accessibilityOption('settings-pref-confirm-delete', 'preferences-confirm-delete', 'Confirmar antes de apagar', 'Pergunta antes de apagar itens, como tarefas e listas.', s.prefs.confirmDelete !== false)}
        ${accessibilityOption('settings-pref-weekly-review', 'preferences-weekly-review', 'Revisão semanal', 'Destaca o lembrete para revisar sua semana aos domingos.', s.prefs.weeklyReviewReminder === true)}
        ${accessibilityOption('settings-pref-finance-hidden', 'preferences-finance-hidden', 'Ocultar valores financeiros', 'Esconde saldos e lançamentos até você tocar para exibir.', s.prefs.financeValuesHidden === true)}
        ${accessibilityOption(
          'settings-pref-cycle-discreet',
          'preferences-cycle-discreet',
          'Modo discreto no Ciclo',
          'Oculta termos detalhados do ciclo na tela inicial e nos resumos.',
          s.prefs.cycleDiscreet === true,
        )}
      </div>
    </div>`,
    )}
  </form>`;
}
