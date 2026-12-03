import { h, raw } from '../utils/dom.js';
import { icon } from '../utils/icons.js';
import { canAccessCycle } from '../features/cycle/access.js';
import { APPEARANCE_PRESETS, LOOK_DEFAULT, paletteColors, PALETTES } from '../features/appearance/palettes.js';
import { renderSettingsSegment as settingsSegment } from '../features/settings/view.js';
import { accessibilityOption } from './render.js';
import { settingsView, ui } from './state.js';

// Ajustes: aparência
function activeAppearancePreset(settings) {
  return (
    Object.entries(APPEARANCE_PRESETS).find(
      ([, preset]) =>
        settings.theme === preset.theme &&
        settings.look.density === preset.density &&
        settings.look.font === preset.font,
    )?.[0] || ''
  );
}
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
export function aparencia(s) {
  s = settingsView();
  const L = s.look;
  const currentPalette = s.theme === 'custom' ? 'Personalizada' : PALETTES[s.theme]?.[0] || PALETTES.rose[0];
  const canUseCycle = canAccessCycle(s.profile, ui.preview);
  const waterGoalMl = s.prefs.waterGoalMl || 2000;
  const waterPresetMatches = WATER_GOAL_PRESETS.some(([value]) => value === waterGoalMl);
  const group = (id, title, description, content) =>
    h`<section class="appearance-settings-group" aria-labelledby="${id}"><div class="appearance-settings-copy"><h3
      id="${id}">${title}</h3><p>${description}</p></div>${content}</section>`;
  const defaultAppearance =
    s.theme === 'rose' &&
    L.custom === LOOK_DEFAULT.custom &&
    L.density === LOOK_DEFAULT.density &&
    L.font === LOOK_DEFAULT.font &&
    !L.contrast &&
    !L.readable &&
    !L.highlightLinks &&
    !L.reduceMotion;
  return h`<form class="card settings-section-card appearance-settings" data-form="settings-save" aria-labelledby="appearance-settings-title">
    <div class="settings-section-heading has-action appearance-settings-heading"><div><h2
      id="appearance-settings-title">Aparência e leitura</h2><p>Ajuste o tema, as cores, a leitura, a acessibilidade e o comportamento da rotina. As alterações são salvas automaticamente.</p></div><button
      type="button" class="btn sm"
      data-action="appearance-reset" ${defaultAppearance ? raw('disabled') : ''}>Restaurar padrão visual</button></div>
    ${group(
      'appearance-presets-title',
      'Estilos prontos',
      'Escolha uma combinação inicial; você pode ajustar cada opção depois.',
      h`<div
      class="appearance-preset-grid" role="group"
      aria-label="Estilos prontos">${Object.entries(APPEARANCE_PRESETS).map(
        ([id, preset]) => h`<button type="button"
      class="appearance-preset" data-action="appearance-preset" data-v="${id}"
      aria-pressed="${String(activeAppearancePreset(s) === id)}"><span class="appearance-preset-swatch"
      style="--preset-color:${PALETTES[preset.theme][1]}"
      aria-hidden="true">${icon('check', 14)}</span><span><b>${preset.label}</b><small>${preset.description}</small></span></button>`,
      )}</div>`,
    )}
    ${group(
      'appearance-mode-title',
      'Tema',
      'Claro, escuro ou o mesmo do seu aparelho. O tema é salvo ao tocar.',
      h`<div class="seg" role="group" aria-label="Tema">${[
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
      `Paleta atual: ${currentPalette}.`,
      h`<div class="swatches appearance-swatches" role="group"
        aria-label="Paletas de cor">${Object.entries(PALETTES).map(
          ([k, [n, c]]) => h`<button type="button"
        class="swatch" aria-label="Cor ${n}" aria-pressed="${String(s.theme === k)}" data-action="set-theme"
        data-v="${k}"><i style="background:${c}" aria-hidden="true"></i><span>${n}</span></button>`,
        )}
      <label class="swatch appearance-custom-color${s.theme === 'custom' ? ' is-selected' : ''}"
        title="Escolher cor personalizada">
        <i class="appearance-custom-preview"${
          s.theme === 'custom' ? raw(` style="background:${paletteColors('custom', L)[0]}"`) : ''
        } aria-hidden="true"></i>
        <span>Personalizada</span>
        <input class="sr" type="color" data-change="look-custom" value="${L.custom}"
          aria-label="Escolher cor personalizada">
      </label></div>`,
    )}
    ${group(
      'appearance-reading-title',
      'Leitura e espaçamento',
      'Ajuste o tamanho do texto e a distância entre os elementos da tela.',
      h`<div class="appearance-settings-controls">
      <div class="appearance-settings-option"><span
        class="appearance-settings-label">Tamanho do texto</span>${settingsSegment(L, 'font', 'Tamanho do texto', [
          ['s', 'Pequeno', '', 'sample'],
          ['m', 'Médio', '', 'sample'],
          ['l', 'Grande', '', 'sample'],
        ])}</div>
      <div class="appearance-settings-option"><span
        class="appearance-settings-label">Espaçamento</span>${settingsSegment(L, 'density', 'Espaçamento', [
          ['comfy', 'Confortável'],
          ['compact', 'Compacto'],
        ])}</div>
    </div>`,
    )}
    ${group(
      'appearance-accessibility-title',
      'Acessibilidade',
      'Personalize contraste, leitura, links e movimento para todas as telas.',
      h`<div class="accessibility-options accessibility-settings-options">
      ${accessibilityOption('settings-accessibility-contrast', 'accessibility-contrast', 'Alto contraste', 'Reforça textos, bordas e foco.', L.contrast)}
      ${accessibilityOption('settings-accessibility-readable', 'accessibility-readable', 'Legibilidade aprimorada', 'Usa uma fonte simples e aumenta o espaçamento entre linhas.', L.readable)}
      ${accessibilityOption('settings-accessibility-links', 'accessibility-links', 'Destacar links', 'Sublinha os links para identificá-los com mais facilidade.', L.highlightLinks)}
      ${accessibilityOption('settings-accessibility-motion', 'accessibility-motion', 'Reduzir movimento', 'Reduz animações e rolagens suaves.', L.reduceMotion)}
    </div>`,
    )}
    ${group(
      'appearance-routine-title',
      'Rotina e comportamento',
      'Ajuste calendário, meta padrão de água, retorno tátil e privacidade nas telas.',
      h`<div class="routine-settings-stack">
      <div class="appearance-settings-controls">
        <div class="appearance-settings-option"><span
          class="appearance-settings-label">A semana começa na</span>${settingsSegment(
            s.look,
            'weekStart',
            'Primeiro dia da semana',
            [
              [1, 'Segunda'],
              [0, 'Domingo'],
            ],
            'preferences-week-start',
          )}</div>
        <div class="appearance-settings-option"><span
          class="appearance-settings-label">Meta diária de água${waterPresetMatches ? '' : ` · ${waterGoalMl.toLocaleString('pt-BR')} mL`}</span><div
          class="seg" role="group" aria-label="Meta diária de água padrão">${WATER_GOAL_PRESETS.map(
            ([value, label]) =>
              h`<button type="button" data-action="preferences-water-goal" data-v="${value}"
                aria-pressed="${String(waterGoalMl === value)}">${label}</button>`,
          )}</div></div>
      </div>
      <div class="accessibility-options accessibility-settings-options routine-settings-options">
        ${accessibilityOption('settings-accessibility-vibration', 'accessibility-vibration', 'Retorno tátil', 'Vibração sutil ao concluir tarefas, hábitos e registros.', s.prefs.vibrationEnabled !== false)}
        ${accessibilityOption('settings-pref-weekly-review', 'preferences-weekly-review', 'Revisão semanal', 'Destaca o lembrete para revisar sua semana aos domingos.', s.prefs.weeklyReviewReminder === true)}
        ${accessibilityOption('settings-pref-finance-hidden', 'preferences-finance-hidden', 'Ocultar valores financeiros', 'Esconde saldos e lançamentos até você tocar para exibir.', s.prefs.financeValuesHidden === true)}
        ${
          canUseCycle
            ? accessibilityOption(
                'settings-pref-cycle-discreet',
                'preferences-cycle-discreet',
                'Modo discreto no Ciclo',
                'Oculta termos detalhados do ciclo na tela inicial e nos resumos.',
                s.prefs.cycleDiscreet === true,
              )
            : ''
        }
      </div>
    </div>`,
    )}
  </form>`;
}
