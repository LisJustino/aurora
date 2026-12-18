import { $ } from '../utils/dom.js';
import { routeFromLocation, routePathFor } from '../core/router.js';
import {
  normalizeProfileAppearance,
  PROFILE_APPEARANCE_DEFAULT,
  PROFILE_AVATAR_COLORS,
  PROFILE_AVATARS,
  PROFILE_GREETING_STYLES,
} from '../features/profile/model.js';
import { defaultHomeModes, HOME_BLOCK_IDS, HOME_MODES } from '../features/home/personalization.js';
import { APP_ICONS, LOOK_DEFAULT, TEXT_SCALE_MAX, TEXT_SCALE_MIN } from '../features/appearance/palettes.js';
import {
  defaultMenuPreferences,
  isDefaultMenuPreferences,
  MENU_ITEMS,
  moveMenuItem,
} from '../features/navigation/menu.js';
import { isWaterHabit } from '../features/habits/model.js';
import { saveActiveHomeMode } from './core.js';
import { saveSlicesWithRollback, snapshotSlices } from './persistence.js';
import { openProfileSetup, requestActionConfirmation } from './dialogs.js';
import { cycleThemeMode, render, setActiveRouteLocationKey, setThemeMode } from './render.js';
import { toast } from './samples-backup.js';
import { copyText } from '../utils/clipboard.js';
import {
  adjustCurrentProfileAvatar,
  profileDraftFromSettings,
  profileDraftHasChanges,
  ROUTES,
  SETTINGS_SECTIONS,
} from './settings.js';
import { hiddenMenuIds, updateAccessibilityLook, vibrateFeedback } from './shell.js';
import {
  normalizeSettings,
  S,
  sameJsonValue,
  scheduleProfileAutosave,
  settingsView,
  ui,
  updateSettingsDraft,
} from './state.js';

export const SETTINGS_ACTIONS = {
  'profile-avatar-choose': () => {
    if (!ui.profileImageBusy && !ui.profileSaving) $('#profile-avatar-file')?.click();
  },
  'profile-avatar-adjust': () => {
    if (!ui.profileImageBusy && !ui.profileSaving) void adjustCurrentProfileAvatar();
  },
  'profile-avatar-remove': () => {
    if (ui.profileImageBusy || ui.profileSaving) return;
    const draft = ui.profileDraft || profileDraftFromSettings(S.settings);
    const appearance = { ...draft.appearance };
    delete appearance.avatarImage;
    draft.appearance = normalizeProfileAppearance(appearance);
    ui.profileDraft = profileDraftHasChanges(draft, S.settings.profile, S.settings.prefs.profileAppearance)
      ? draft
      : null;
    render();
    scheduleProfileAutosave();
    toast('Foto removida. A alteração será salva automaticamente.', 'info');
  },
  'accessibility-mode': (el) => {
    setThemeMode(el.dataset.v);
    document.getElementById(el.id)?.focus({ preventScroll: true });
  },
  'accessibility-contrast': (el) => updateAccessibilityLook({ contrast: !settingsView().look.contrast }, el.id),
  'accessibility-underline': (el) =>
    updateAccessibilityLook({ underlineLinks: !settingsView().look.underlineLinks }, el.id),
  'aj-share': async () => {
    const data = {
      title: 'Aurora',
      text: 'Uso o Aurora para organizar tarefas, hábitos, dinheiro e rotina num app só. É grátis e sem anúncios.',
      url: 'https://aurora-rotinas.com.br/',
    };
    try {
      if (navigator.share) {
        await navigator.share(data);
        return;
      }
    } catch (error) {
      if (error?.name === 'AbortError') return;
    }
    toast(
      (await copyText(`${data.text} ${data.url}`)) ? 'Convite copiado. É só colar na conversa.' : `Link: ${data.url}`,
      'info',
    );
  },
  'aj-scroll': (el) => document.getElementById(el.dataset.t)?.scrollIntoView({ block: 'start' }),
  'onboarding-reopen': () => {
    S.settings.onboardingComplete = false;
    openProfileSetup();
  },
  'text-scale-device': () => updateAccessibilityLook({ textScale: 1 }, 'settings-text-scale'),
  'look-text-step': (el) => {
    const current = settingsView().look.textScale || 1;
    const next =
      Math.round(Math.min(TEXT_SCALE_MAX, Math.max(TEXT_SCALE_MIN, current + Number(el.dataset.n) * 0.1)) * 100) / 100;
    if (next !== current) updateAccessibilityLook({ textScale: next });
  },
  'look-menu-close': () => {
    ui.lookMenuOpen = false;
  },
  'accessibility-motion': (el) => updateAccessibilityLook({ reduceMotion: !settingsView().look.reduceMotion }, el.id),
  'preferences-confirm-delete': (el) => {
    const next = settingsView().prefs.confirmDelete === false;
    updateSettingsDraft((settings) => {
      settings.prefs.confirmDelete = next;
    });
    if (el.id) document.getElementById(el.id)?.focus({ preventScroll: true });
  },
  'accessibility-vibration': (el) => {
    const next = settingsView().prefs.vibrationEnabled === false;
    updateSettingsDraft((settings) => {
      settings.prefs.vibrationEnabled = next;
    });
    if (next) vibrateFeedback('light');
    if (el.id) document.getElementById(el.id)?.focus({ preventScroll: true });
  },
  'settings-section': (el, event) => {
    const tab = el.dataset.settingsTab;
    if (!SETTINGS_SECTIONS.some(([id]) => id === tab)) return;
    event.preventDefault();
    ui.settingsTab = tab;
    ui.settingsMenuOpen = false;
    const url = new URL(routePathFor(`config?section=${encodeURIComponent(tab)}`), location.origin);
    new URL(location.href).searchParams.forEach((value, key) => {
      if (key !== 'section' && key !== 'weight' && key !== 'tela') url.searchParams.append(key, value);
    });
    url.hash = '';
    history.pushState(null, '', `${url.pathname}${url.search}`);
    const resolved = routeFromLocation(url, new Set(Object.keys(ROUTES)));
    setActiveRouteLocationKey(`${resolved.route}?${resolved.query}`);
    render();
    if (window.matchMedia('(width < 900px)').matches) {
      // No celular a tela do item substitui a lista: começa do topo, com o foco no "voltar".
      window.scrollTo({ top: 0 });
      $('.settings-back')?.focus({ preventScroll: true });
    } else {
      const selectedTab = $(`.settings-menu [data-settings-tab="${tab}"]`);
      selectedTab?.focus({ preventScroll: true });
    }
  },
  // Volta para a lista dos Ajustes.
  // Busca nos Ajustes: abre a seção da opção e leva o foco até ela, com um destaque rápido.
  'settings-option': (el, event) => {
    event?.preventDefault();
    const tab = el.dataset.settingsTab;
    if (!SETTINGS_SECTIONS.some(([id]) => id === tab)) return;
    ui.settingsQuery = '';
    SETTINGS_ACTIONS['settings-section'](el, event || { preventDefault() {} });
    const target = el.dataset.target ? document.getElementById(el.dataset.target) : null;
    if (!target) return;
    requestAnimationFrame(() => {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      target.focus({ preventScroll: true });
      const box = target.closest('.appearance-settings-option, .accessibility-option, section, label') || target;
      box.classList.add('settings-found');
      setTimeout(() => box.classList.remove('settings-found'), 1600);
    });
  },
  'settings-back': (el, event) => {
    event?.preventDefault();
    const previousTab = ui.settingsTab;
    ui.settingsTab = '';
    const url = new URL(routePathFor('config'), location.origin);
    new URL(location.href).searchParams.forEach((value, key) => {
      if (key !== 'section' && key !== 'weight' && key !== 'tela') url.searchParams.append(key, value);
    });
    history.pushState(null, '', `${url.pathname}${url.search}`);
    setActiveRouteLocationKey(`config?${url.search.slice(1)}`);
    render();
    window.scrollTo({ top: 0 });
    ($(`.settings-menu [data-settings-tab="${previousTab}"]`) || $('#settings-search'))?.focus({ preventScroll: true });
  },
  'menu-move': (el) => {
    const direction = Number(el.dataset.direction);
    const id = el.dataset.menuId;
    if (![-1, 1].includes(direction) || !MENU_ITEMS.some((item) => item.id === id)) return;
    const current = settingsView().prefs.menuOrder;
    const order = moveMenuItem(current, id, direction, hiddenMenuIds());
    if (order.every((item, index) => item === current[index])) return;
    updateSettingsDraft((settings) => {
      settings.prefs.menuOrder = order;
    });
    const focusDirection = direction < 0 ? 'down' : 'up';
    document.getElementById(`menu-move-${focusDirection}-${id}`)?.focus();
  },
  'menu-reset': () => {
    const defaults = defaultMenuPreferences();
    const currentSettings = settingsView();
    const current = {
      menuOrder: [...currentSettings.prefs.menuOrder],
      visibleMenuItems: [...currentSettings.prefs.visibleMenuItems],
    };
    if (isDefaultMenuPreferences(current)) return;
    if (ui.confirmedAction !== 'menu-reset')
      return requestActionConfirmation(
        'menu-reset',
        {},
        'Restaurar menus padrão?',
        'A ordem personalizada será substituída pela ordem inicial e todos os menus opcionais voltarão a ficar visíveis. A ativação das áreas e seus dados não serão alterados.',
        'Restaurar menus',
      );
    updateSettingsDraft((settings) => Object.assign(settings.prefs, defaults));
    document.querySelector('[data-settings-tab="areas-navigation"]')?.focus();
    toast('Padrão dos menus selecionado. Será salvo automaticamente.', 'info');
  },
  'home-reorder': () => {
    ui.homeReorder = !ui.homeReorder;
    render();
  },
  'home-block-move': (el) => {
    const id = el.dataset.homeBlock,
      direction = Number(el.dataset.direction);
    if (!HOME_BLOCK_IDS.includes(id) || ![-1, 1].includes(direction)) return;
    const current = settingsView().prefs.homeLayout.order;
    const index = current.indexOf(id),
      target = index + direction;
    if (index < 1 || target < 1 || target >= current.length) return;
    const order = [...current];
    [order[index], order[target]] = [order[target], order[index]];
    updateSettingsDraft((settings) => {
      settings.prefs.homeLayout.order = order;
      saveActiveHomeMode(settings);
    });
  },
  'home-mode': (el) => {
    const mode = el.dataset.homeMode;
    if (!Object.hasOwn(HOME_MODES, mode) || mode === settingsView().prefs.homeMode) return;
    updateSettingsDraft((settings) => {
      settings.prefs.homeMode = mode;
      const saved = settings.prefs.homeModes[mode];
      settings.prefs.homeLayout = { order: [...saved.layout.order], visible: [...saved.layout.visible] };
    });
  },
  'home-layout-reset': () => {
    const mode = settingsView().prefs.homeMode;
    const defaults = defaultHomeModes()[mode];
    const prefs = settingsView().prefs;
    if (sameJsonValue(prefs.homeLayout, defaults.layout)) return;
    updateSettingsDraft((settings) => {
      settings.prefs.homeLayout = { order: [...defaults.layout.order], visible: [...defaults.layout.visible] };
      saveActiveHomeMode(settings);
    });
    toast('Modo inicial restaurado. Será salvo automaticamente.', 'success');
  },
  'set-app-icon': (el) => {
    if (!APP_ICONS.some(([id]) => id === el.dataset.v)) return;
    updateSettingsDraft((settings) => {
      settings.look.appIcon = el.dataset.v;
      settings.look.appIconChosen = true;
    });
    // O iPhone guarda o ícone na hora em que o app vai para a tela de início e não deixa um site trocá-lo
    // depois. Quem está no app instalado precisa saber disso na hora, senão parece que não funcionou.
    const ios =
      /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
    if (ios)
      toast(
        'Cor salva. No iPhone o ícone só muda ao adicionar de novo: apague o aurora da tela de início, abra o site no Safari já com a conta e toque em Compartilhar › Adicionar à Tela de Início.',
        'info',
      );
  },
  'set-theme': (el) =>
    updateSettingsDraft((settings) => {
      settings.theme = el.dataset.v;
    }),
  'profile-appearance': (el) => {
    if (ui.profileImageBusy || ui.profileSaving) return;
    const key = el.dataset.k,
      value = el.dataset.v;
    const validOptions =
      key === 'avatar'
        ? PROFILE_AVATARS
        : key === 'avatarColor'
          ? PROFILE_AVATAR_COLORS
          : key === 'greeting'
            ? PROFILE_GREETING_STYLES
            : [];
    if (!validOptions.some(([id]) => id === value)) return;
    const draft = ui.profileDraft || profileDraftFromSettings(S.settings);
    draft.appearance = normalizeProfileAppearance({ ...draft.appearance, [key]: value });
    ui.profileDraft = profileDraftHasChanges(draft, S.settings.profile, S.settings.prefs.profileAppearance)
      ? draft
      : null;
    render();
    scheduleProfileAutosave();
  },
  'profile-appearance-reset': () => {
    if (ui.profileImageBusy || ui.profileSaving) return;
    const draft = ui.profileDraft || profileDraftFromSettings(S.settings);
    if (sameJsonValue(draft.appearance, PROFILE_APPEARANCE_DEFAULT)) return;
    draft.appearance = { ...PROFILE_APPEARANCE_DEFAULT };
    ui.profileDraft = profileDraftHasChanges(draft, S.settings.profile, S.settings.prefs.profileAppearance)
      ? draft
      : null;
    render();
    scheduleProfileAutosave();
    toast('Identidade visual padrão selecionada. Será salva automaticamente.', 'info');
  },
  'preferences-week-start': (el) => {
    const weekStart = Number(el.dataset.v);
    if (![0, 1, 5].includes(weekStart)) return;
    updateSettingsDraft((settings) => {
      settings.look.weekStart = weekStart;
    });
  },
  'preferences-voice': (el) => {
    const voice = el.dataset.v;
    if (!['calmo', 'animado'].includes(voice)) return;
    updateSettingsDraft((settings) => {
      settings.look.voice = voice;
    });
  },
  // Uma meta de água só: a dos Ajustes e a do hábito de água mudam juntas.
  'preferences-water-goal': (el) => {
    const goal = Number(el.dataset.v);
    if (!Number.isInteger(goal) || goal < 500 || goal > 10000) return;
    const waterHabit = S.habits.find((habit) => habit.status !== 'archived' && isWaterHabit(habit));
    if (waterHabit && waterHabit.waterGoalMl !== goal) {
      const snapshot = snapshotSlices(['habits']);
      waterHabit.waterGoalMl = goal;
      if (!saveSlicesWithRollback(['habits'], snapshot, false, 'a meta de água')) return;
    }
    updateSettingsDraft((settings) => {
      settings.prefs.waterGoalMl = goal;
    });
    vibrateFeedback('light');
  },
  'preferences-weekly-review': (el) => {
    const next = settingsView().prefs.weeklyReviewReminder !== true;
    updateSettingsDraft((settings) => {
      settings.prefs.weeklyReviewReminder = next;
    });
    if (el.id) document.getElementById(el.id)?.focus({ preventScroll: true });
  },
  'preferences-finance-hidden': (el) => {
    const next = settingsView().prefs.financeValuesHidden !== true;
    ui.financeValuesHidden = next;
    updateSettingsDraft((settings) => {
      settings.prefs.financeValuesHidden = next;
    });
    if (el.id) document.getElementById(el.id)?.focus({ preventScroll: true });
  },
  'preferences-cycle-discreet': (el) => {
    const next = settingsView().prefs.cycleDiscreet !== true;
    updateSettingsDraft((settings) => {
      settings.prefs.cycleDiscreet = next;
    });
    if (el.id) document.getElementById(el.id)?.focus({ preventScroll: true });
  },
  'home-message-preset': (el) => {
    const value = String(el.dataset.v || '').trim();
    const field = document.querySelector('[data-change="home-message"]');
    if (field instanceof HTMLTextAreaElement) field.value = value;
    const counter = $('#home-message-count');
    if (counter) counter.textContent = `${value.length}/${field?.maxLength || 120}`;
    updateSettingsDraft((settings) => {
      settings.prefs.homeMessage = value;
    });
    vibrateFeedback('light');
  },
  'appearance-reset': () => {
    if (ui.confirmedAction !== 'appearance-reset')
      return requestActionConfirmation(
        'appearance-reset',
        {},
        'Restaurar aparência padrão?',
        'A cor de destaque, o ícone do app, o tamanho do texto e as opções de acessibilidade voltarão ao padrão. O tema claro ou escuro será mantido.',
        'Restaurar padrão',
      );
    updateSettingsDraft((settings) => {
      settings.theme = 'rose';
      settings.look = {
        ...settings.look,
        textScale: LOOK_DEFAULT.textScale,
        contrast: LOOK_DEFAULT.contrast,
        reduceMotion: LOOK_DEFAULT.reduceMotion,
        appIcon: LOOK_DEFAULT.appIcon,
        appIconChosen: false,
      };
    });
    toast('Padrão visual selecionado. Será salvo automaticamente.', 'info');
  },
  look: (el) => {
    const k = el.dataset.k,
      v = k === 'weekStart' ? Number(el.dataset.v) : el.dataset.v;
    updateSettingsDraft((settings) => {
      settings.look = normalizeSettings({ look: { ...settings.look, [k]: v } }).look;
    });
  },
  'look-cycle': cycleThemeMode,
  'look-toggle': (el) => setThemeMode(el.dataset.v),
};
