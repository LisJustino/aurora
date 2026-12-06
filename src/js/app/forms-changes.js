import { $ } from '../utils/dom.js';
import { HOME_BLOCK_IDS, HOME_MESSAGE_MAX_LENGTH } from '../features/home/personalization.js';
import { hexOk } from '../features/appearance/palettes.js';
import { MENU_ITEMS, normalizeVisibleMenuItems } from '../features/navigation/menu.js';
import { ACTIONS } from './actions.js';
import { saveActiveHomeMode } from './core.js';
import { updateHabitIdeaFilters } from './habits.js';
import { render } from './render.js';
import { importFile } from './samples-backup.js';
import { setAreaEnabled } from './shell.js';
import { catNames, settingsView, ui, updateSettingsDraft } from './state.js';

// Formuláriosimport { num } from './forms.js';

export const CHANGES = {
  'plan-view': (el) => ACTIONS['plan-view']({ dataset: { v: el.value } }),
  'finance-rule-kind': (el) => {
    if (ui.dlg?.type !== 'category-manager' || !['in', 'out'].includes(el.value)) return;
    ui.dlg.d.ruleKind = el.value;
    ui.dlg.d.ruleCategory = catNames(el.value)[0] || '';
    render();
  },
  'annual-plan-year': (el) => {
    if (!/^\d{4}$/.test(el.value) || Number(el.value) < 2026) return;
    ui.annualYear = el.value;
    ui.annualEditingGoalId = '';
    ui.annualGoalFormOpen = false;
    ui.annualGoalDraft = null;
    render();
  },
  'habit-idea-category': (el) => {
    ui.habitIdeaCategory = el.value || 'all';
    updateHabitIdeaFilters();
  },
  'habit-idea-context': (el) => {
    ui.habitIdeaTag = el.value || 'all';
    updateHabitIdeaFilters();
  },
  'legacy-import-cleanup-confirm': (el) => {
    ui.legacyImport.cleanupConfirmed = el.checked;
    const button = $('#legacy-import-clear');
    if (button) button.disabled = !el.checked || ui.legacyImport.busy;
  },
  sort: (el) => {
    ui.filters.sort = el.value;
    render();
  },
  area: (el) =>
    updateSettingsDraft((settings) => {
      setAreaEnabled(settings, el.dataset.area, el.checked);
    }),
  'menu-visible': (el) => {
    const id = el.dataset.menuId;
    if (!MENU_ITEMS.some((item) => item.id === id && item.area)) return;
    const visible = new Set(settingsView().prefs.visibleMenuItems);
    if (el.checked) visible.add(id);
    else visible.delete(id);
    updateSettingsDraft((settings) => {
      settings.prefs.visibleMenuItems = normalizeVisibleMenuItems([...visible]);
    });
  },
  'home-block-visible': (el) => {
    const id = el.dataset.homeBlock;
    if (!HOME_BLOCK_IDS.includes(id)) return;
    updateSettingsDraft((settings) => {
      const visible = new Set(settings.prefs.homeLayout.visible);
      if (el.checked) visible.add(id);
      else visible.delete(id);
      settings.prefs.homeLayout.visible = HOME_BLOCK_IDS.filter((blockId) => visible.has(blockId));
      saveActiveHomeMode(settings);
    });
  },
  'home-message': (el) => {
    updateSettingsDraft((settings) => {
      settings.prefs.homeMessage = el.value.slice(0, HOME_MESSAGE_MAX_LENGTH);
    }, false);
  },
  'look-custom': (el) => {
    if (hexOk(el.value))
      updateSettingsDraft((settings) => {
        settings.look.custom = el.value;
        settings.theme = 'custom';
      });
  },
  'look-contrast': (el) =>
    updateSettingsDraft((settings) => {
      settings.look.contrast = el.checked;
    }),
  'look-readable': (el) =>
    updateSettingsDraft((settings) => {
      settings.look.readable = el.checked;
    }),
  'look-highlight-links': (el) =>
    updateSettingsDraft((settings) => {
      settings.look.highlightLinks = el.checked;
    }),
  'look-motion': (el) =>
    updateSettingsDraft((settings) => {
      settings.look.reduceMotion = el.checked;
    }),
  import: (el) => {
    const f = el.files && el.files[0];
    void importFile(f);
    el.value = '';
  },
};
