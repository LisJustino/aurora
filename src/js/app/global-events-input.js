import { $ } from '../utils/dom.js';
import { formatMoneyInput, parseMoney } from '../utils/currency.js';
import { addDays, today, longDate } from '../utils/dates.js';
import { linkedGoalProgressCents } from '../features/finance/calculations.js';
import { filterWeightInput } from '../features/profile/weight.js';
import { HOME_MESSAGE_MAX_LENGTH } from '../features/home/personalization.js';
import { isLikelyQuickFinanceCapture, parseQuickFinanceEntry } from '../features/finance/quick-entry.js';
import { captureKnownWords } from './capture-words.js';
import { renderCreditCardLimitPreview, renderSplitPreview } from '../features/finance/dialogs.js';
import { parseQuickWaterCapture } from '../features/habits/water-goal.js';
import { parseQuickDate } from '../features/planning/quick-date.js';
import { parseQuickRepeat, repeatLabel } from '../features/planning/recurrence.js';
import { LIST_COLORS, OTHER_BANK, findBankByName } from './core.js';
import {
  createDialog,
  dialogTracksDirty,
  setPath,
  updateWaterSuggestionWeight,
  globalSearchResults,
} from './dialogs.js';
import { moneyIn, invoicePlanPreviewText, recentTransactionDefaults } from './finance-dialogs.js';
import { guessCategory, guessCategoryInfo, impRecalc } from './finance-extras.js';
import { refreshSimulationResult } from './finance-tools.js';
import { accById, accountDisplayName, isCredit, txListHtml } from './finance-view.js';
import { SETTINGS_INPUT_CHANGES, CHANGES } from './forms.js';
import { updateHabitIdeaFilters } from './habits.js';
import { listArr } from './onboarding.js';
import { listItemsBodyHtml, taskListHtml, updateAnnualIdeaFilters } from './planning.js';
import { render } from './render.js';
import { firstName, profileDraftFromSettings, profileDraftHasChanges, trashResultsHtml } from './settings.js';
import { areaOn, money, profileGreeting } from './shell.js';
import { capturePreviewSentence } from '../features/capture/examples.js';
import { settingsOptionMatches, settingsSectionMatches } from '../features/settings/view.js';
import { SETTINGS_OPTIONS, SETTINGS_SECTIONS } from './settings.js';
import { ui, S, scheduleProfileAutosave, categoryMatch } from './state.js';

export function registerInputEvents() {
  document.addEventListener('input', (e) => {
    const el = e.target;
    if (el.matches('[data-change="home-message"]')) {
      const counter = $('#home-message-count');
      if (counter) counter.textContent = `${el.value.length}/${HOME_MESSAGE_MAX_LENGTH}`;
    }
    if (el.matches('#diary-text')) CHANGES['diary-type']?.(el);
    if (el instanceof HTMLInputElement && el.matches('.money-input')) {
      const formattedValue = formatMoneyInput(el.value);
      if (formattedValue !== el.value) {
        el.value = formattedValue;
        el.setSelectionRange(formattedValue.length, formattedValue.length);
      }
    }
    if (el.matches('[data-dlg="waterWeightKg"]')) {
      const value = el.value;
      const cursor = el.selectionStart;
      const filteredValue = filterWeightInput(value);
      if (filteredValue !== value) {
        el.value = filteredValue;
        if (cursor !== null) {
          const filteredCursor = filterWeightInput(value.slice(0, cursor)).length;
          el.setSelectionRange(filteredCursor, filteredCursor);
        }
      }
    }
    if (el.matches('[data-dlg="log.weightKg"], [data-dlg="weightKg"]')) {
      const value = el.value;
      const cursor = el.selectionStart;
      const filteredValue = filterWeightInput(value);
      if (filteredValue !== value) {
        el.value = filteredValue;
        if (cursor !== null) {
          const filteredCursor = filterWeightInput(value.slice(0, cursor)).length;
          el.setSelectionRange(filteredCursor, filteredCursor);
        }
      }
    }
    if (el.matches('[data-dlg="entryOptions"]') && ui.dlg?.d) {
      ui.dlg.d.entryOptions = el.value
        .split('\n')
        .map((option) => option.trim())
        .filter(Boolean);
    }
    if (el instanceof HTMLInputElement && el.hasAttribute('data-cycle-search') && ui.dlg?.type === 'cycle-log') {
      ui.cycleLogSearch = el.value;
      render();
      return;
    }
    const changeKey = el.dataset && el.dataset.change;
    if (SETTINGS_INPUT_CHANGES.has(changeKey) && CHANGES[changeKey]) CHANGES[changeKey](el);
    const isTransactionCategoryField = ui.dlg?.type === 'tx' && ['category', 'subcategory'].includes(el.dataset?.dlg);
    const opensCategoryDialog = isTransactionCategoryField && el.value === '__new';
    if (isTransactionCategoryField && !opensCategoryDialog) ui.dlg.d.categoryTouched = true;
    if (
      dialogTracksDirty(ui.dlg) &&
      !opensCategoryDialog &&
      el instanceof Element &&
      el.closest('#dlg') &&
      !el.hasAttribute('data-no-dirty') &&
      el.matches('input:not([type="file"]),textarea,select')
    )
      ui.dlg.dirty = true;
    if (el.dataset.profileField && ['name', 'preferredName', 'sex', 'age'].includes(el.dataset.profileField)) {
      const preferredInput = $('#ppreferred');
      if (el.dataset.profileField === 'name' && preferredInput && !preferredInput.value.trim()) {
        preferredInput.value = firstName(el.value || '');
      }
      const draft = {
        name: $('#pname')?.value || '',
        preferredName: preferredInput?.value || '',
        sex: $('#psex')?.value || '',
        age: $('#page')?.value ?? (S.settings.profile.age == null ? '' : String(S.settings.profile.age)),
        appearance: ui.profileDraft?.appearance || profileDraftFromSettings(S.settings).appearance,
      };
      ui.profileDraft = profileDraftHasChanges(draft, S.settings.profile, S.settings.prefs.profileAppearance)
        ? draft
        : null;
      scheduleProfileAutosave();
      const previewName = $('#profile-preview-name');
      if (previewName) previewName.textContent = draft.preferredName.trim() || draft.name.trim() || 'seu nome';
      const previewGreeting = $('#profile-preview-greeting');
      if (previewGreeting) previewGreeting.textContent = profileGreeting(draft.appearance.greeting);
    }
    if (el.dataset.dlg && ui.dlg) {
      if (ui.dlg.type === 'tx' && opensCategoryDialog) {
        const kind = ui.dlg.d.kind === 'in' ? 'in' : 'out';
        const selectedParent =
          el.dataset.dlg === 'subcategory' ? categoryMatch(kind, ui.dlg.d.category)?.category : null;
        ui.categoryReturnDialog = ui.dlg;
        ui.dlg = createDialog('category-new', {
          kind,
          ...(selectedParent ? { parent: selectedParent.name } : {}),
          name: '',
          icon: selectedParent?.icon || 'tag',
          color: selectedParent?.color || LIST_COLORS[listArr(kind).length % LIST_COLORS.length],
          fromTransaction: true,
        });
        render();
        return;
      }
      if (ui.dlg.type === 'tx' && el.dataset.dlg === 'subcategory') {
        const kind = ui.dlg.d.kind === 'in' ? 'in' : 'out';
        const parentName = categoryMatch(kind, ui.dlg.d.category)?.category.name || ui.dlg.d.category;
        ui.dlg.d.category = el.value ? `${parentName} > ${el.value}` : parentName;
        ui.dlg.dirty = true;
        render();
        return;
      }
      if (ui.dlg.type === 'habit-edit' && ui.dlg.d.waterSuggestion && el.dataset.dlg === 'waterGoalMl') {
        ui.dlg.d.waterGoalEdited = true;
      }
      if (
        ui.dlg.type === 'goal' &&
        el.dataset.dlg === 'linkedAccountId' &&
        ui.dlg.d.linkedAccountId &&
        ui.dlg.d.linkedAccountId !== el.value
      ) {
        const previousAccount = accById(ui.dlg.d.linkedAccountId);
        if (previousAccount) {
          const previousProgress = linkedGoalProgressCents(
            {
              linkedAccountId: previousAccount.id,
              savedCents: parseMoney(ui.dlg.d.saved) || 0,
            },
            S.finance.accounts,
            S.finance.tx,
          );
          ui.dlg.d.saved = moneyIn(previousProgress);
        }
      }
      if (ui.dlg.type === 'account' && el.dataset.dlg === 'bankOption') {
        const bankInput = $('#dlg [data-dlg="bank"]');
        ui.dlg.d.bank = el.value === OTHER_BANK ? OTHER_BANK : el.value;
        if (bankInput instanceof HTMLInputElement) {
          bankInput.closest('.bank-custom-entry').hidden = el.value !== OTHER_BANK;
          bankInput.required = el.value === OTHER_BANK;
          if (el.value !== OTHER_BANK) bankInput.value = '';
        }
        const bank = findBankByName(el.value);
        const logo = $('#dlg [data-bank-preview-logo]');
        const fallback = $('#dlg [data-bank-preview-fallback]');
        if (logo && fallback) {
          if (bank) logo.querySelector('img').src = bank[1].logo;
          logo.hidden = !bank;
          fallback.hidden = Boolean(bank);
        }
        return;
      }
      setPath(ui.dlg.d, el.dataset.dlg, el.type === 'checkbox' ? el.checked : el.value);
      if (ui.dlg.type === 'account' && el.dataset.dlg === 'bank') {
        const bank = findBankByName(el.value, true);
        const logo = $('#dlg [data-bank-preview-logo]');
        const fallback = $('#dlg [data-bank-preview-fallback]');
        if (logo && fallback) {
          if (bank) logo.querySelector('img').src = bank[1].logo;
          logo.hidden = !bank;
          fallback.hidden = Boolean(bank);
        }
      }
      if (ui.dlg.type === 'finsim') refreshSimulationResult();
      if (ui.dlg.type === 'payinv' && ['amount', 'times', 'interest'].includes(el.dataset.dlg)) {
        const preview = $('#dlg [data-pay-invoice-preview]');
        if (preview) preview.textContent = invoicePlanPreviewText(ui.dlg.d);
      }
      if (
        ui.dlg.type === 'tx' &&
        !ui.dlg.d.id &&
        ['amount', 'times', 'currentInstallment', 'date'].includes(el.dataset.dlg)
      ) {
        const slot = $('#tx-card-limit-slot');
        const card = accById(ui.dlg.d.accountId);
        if (slot && isCredit(card)) {
          slot.innerHTML = renderCreditCardLimitPreview(card, S.finance, ui.dlg.d, {
            todayIso: today(),
            money,
          }).s;
        }
      }
      if (ui.dlg.type === 'tx' && ['amount', 'backPeople'].includes(el.dataset.dlg)) {
        const slot = $('#tx-split-slot');
        if (slot) slot.innerHTML = renderSplitPreview(ui.dlg.d, money).s;
      }
      if (ui.dlg.type === 'habit-edit' && ui.dlg.d.waterSuggestion && el.dataset.dlg === 'waterWeightKg') {
        updateWaterSuggestionWeight(el.value);
      } else if (ui.dlg.type === 'search' && el.dataset.dlg === 'query') {
        const results = $('#global-search-results');
        if (results) results.innerHTML = globalSearchResults(el.value).s;
      } else if (ui.dlg.type === 'cycle-log' && el.dataset.dlg === 'log.sexualActivity') {
        if (!el.checked) ui.dlg.d.log.contraceptionMethods = [];
        render();
      } else if (ui.dlg.type === 'category-new' && el.dataset.dlg === 'parent') {
        render();
      } else if (
        [
          'sex',
          'accountId',
          'linkedAccountId',
          'repeat',
          'installmentAmountMode',
          'mode',
          'type',
          'tag',
          'category',
          'time',
          'invert',
          'paid',
          'backMode',
          'kind',
          'entryType',
          'remind',
          'repeatUnit',
        ].includes(el.dataset.dlg) ||
        el.dataset.dlg.startsWith('rows.')
      ) {
        if (ui.dlg.type === 'impfin' && (el.dataset.dlg === 'accountId' || el.dataset.dlg === 'invert'))
          impRecalc(ui.dlg.d, el.dataset.dlg === 'invert');
        render();
      }
    }
    if (el.matches?.('[data-quick-capture]')) {
      const preview = el.form?.querySelector('[data-quick-preview]');
      // A folha do "+" mostra uma frase inteira; o campo do Início, um selo curto.
      const sentence = preview?.dataset.style === 'sentence';
      const rawValue = el.value.trim();
      // “tarefa:” no começo força uma tarefa: não é gasto nem água.
      const forceTask = /^tarefa:\s*/i.test(rawValue);
      const value = forceTask ? rawValue.replace(/^tarefa:\s*/i, '') : rawValue;
      let info = null;
      const waterMl = value && !forceTask && areaOn('habits') ? parseQuickWaterCapture(value) : null;
      if (waterMl) {
        info = { kind: 'water', ml: waterMl };
      } else if (
        value &&
        !forceTask &&
        areaOn('finances') &&
        S.finance.accounts.length > 0 &&
        isLikelyQuickFinanceCapture(value, { knownWords: captureKnownWords() })
      ) {
        const outDefaults = recentTransactionDefaults('out');
        const inDefaults = recentTransactionDefaults('in');
        const parsed = parseQuickFinanceEntry(value, {
          todayIso: today(),
          accounts: S.finance.accounts,
          accountDisplayName,
          isCredit,
          guessCategory,
          defaultOutAccountId: outDefaults.accountId,
          defaultInAccountId: inDefaults.accountId,
        });
        if (parsed.valid) {
          const guess = guessCategoryInfo(parsed.cleanDesc, parsed.kind);
          info = {
            kind: 'finance',
            entryKind: parsed.kind,
            cents: parsed.cents,
            category: parsed.category,
            fromLast: guess.source === 'last' && guess.category === parsed.category,
          };
        }
      }
      if (!info && !rawValue && sentence) info = { kind: 'empty' };
      if (!info) {
        const repeatInfo = /#compromisso\b/i.test(el.value) ? null : parseQuickRepeat(el.value, today());
        const parsedDate = parseQuickDate(repeatInfo ? repeatInfo.title : el.value, today());
        const date =
          repeatInfo && !parsedDate.recognized && !parsedDate.error
            ? { ...parsedDate, date: repeatInfo.date, time: repeatInfo.time, recognized: true }
            : parsedDate;
        info = {
          kind: 'task',
          error: date.error,
          recognized: date.recognized,
          dateLabel:
            date.date === today() ? 'hoje' : date.date === addDays(today(), 1) ? 'amanhã' : longDate(date.date),
          time: date.time,
          repeat: repeatInfo ? repeatLabel(repeatInfo.repeat, date.date) : '',
        };
      }
      if (preview) {
        if (info.kind === 'water' || info.kind === 'finance') preview.dataset.kind = info.kind;
        else delete preview.dataset.kind;
        if (sentence) preview.textContent = capturePreviewSentence(info);
        else if (info.kind === 'water') preview.textContent = `Hidratação · +${info.ml.toLocaleString('pt-BR')} mL`;
        else if (info.kind === 'finance')
          preview.textContent = `Finanças · ${info.entryKind === 'in' ? '+' : '-'}${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(info.cents / 100)} · ${info.category}`;
        else
          preview.textContent =
            info.error ||
            (!info.recognized
              ? 'Algum dia'
              : `${info.repeat ? `↻ ${info.repeat} · ` : ''}${info.dateLabel.charAt(0).toUpperCase()}${info.dateLabel.slice(1)}${info.time ? ` · ${info.time}` : ''}`);
      }
      const examples = el.form?.querySelector('[data-quick-examples]');
      if (examples) examples.hidden = Boolean(rawValue);
      const submit = el.form?.querySelector('button[type="submit"]');
      if (submit) submit.disabled = !rawValue;
    }
    if (el.id === 'finance-quick-input') {
      const outDefaults = recentTransactionDefaults('out');
      const inDefaults = recentTransactionDefaults('in');
      const parsed = parseQuickFinanceEntry(el.value, {
        todayIso: today(),
        accounts: S.finance.accounts,
        accountDisplayName,
        isCredit,
        guessCategory,
        defaultOutAccountId: outDefaults.accountId,
        defaultInAccountId: inDefaults.accountId,
      });
      const preview = $('#finance-quick-preview');
      const submit = el.form?.querySelector('button[type="submit"]');
      if (submit) submit.disabled = !parsed.valid;
      if (preview) {
        if (parsed.empty) {
          preview.textContent = 'Use + para receita, “ontem” para a data e #etiquetas.';
          preview.dataset.state = 'idle';
        } else if (!parsed.valid) {
          preview.textContent = parsed.error || 'Digite descrição e valor.';
          preview.dataset.state = 'hint';
        } else {
          const moneyStr = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
            parsed.cents / 100,
          );
          const parts = [
            parsed.kind === 'in' ? `Receita ${moneyStr}` : `Despesa ${moneyStr}`,
            parsed.category,
            parsed.accountName,
            parsed.date === today() ? 'Hoje' : longDate(parsed.date),
            ...(parsed.installments > 1 ? [`${parsed.installments}x`] : []),
            ...(!parsed.paid ? ['Pendente'] : []),
            ...parsed.tags.map((tag) => `#${tag}`),
          ];
          preview.textContent = parts.join(' · ');
          preview.dataset.state = 'ready';
        }
      }
    }
    if (el.dataset.input === 'fin-search') {
      ui.finQ = el.value;
      const r = $('#tx-results');
      if (r) r.innerHTML = txListHtml().s;
    }
    if (el.dataset.input === 'budget-cat-search') {
      ui.finBudgetQ = el.value;
      const list = $('#budget-other-list');
      if (list) {
        const needle = el.value
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .trim();
        list.querySelectorAll('li[data-cat-name]').forEach((item) => {
          const text = (item.dataset.catName || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase();
          item.hidden = Boolean(needle && !text.includes(needle));
        });
      }
    }
    if (el.dataset.input === 'search') {
      ui.filters.q = el.value;
      const r = $('#task-results');
      if (r) r.innerHTML = taskListHtml().s;
    }
    if (el.dataset.input === 'list-search') {
      ui.listQuery = el.value;
      const body = $('#list-items-body');
      if (body && ui.taskListName) body.innerHTML = listItemsBodyHtml(ui.taskListName).s;
    }
    if (el.dataset.input === 'habit-ideas-search') {
      ui.habitIdeaQuery = el.value;
      updateHabitIdeaFilters();
    }
    if (el.dataset.input === 'annual-ideas-search') {
      ui.annualIdeaQuery = el.value;
      updateAnnualIdeaFilters();
    }
    if (el.dataset.input === 'settings-search') {
      // Filtra a lista sem redesenhar a tela, para o foco continuar no campo.
      ui.settingsQuery = el.value;
      let shown = 0;
      document.querySelectorAll('.settings-menu .settings-link').forEach((link) => {
        const section = SETTINGS_SECTIONS.find(([id]) => id === link.dataset.settingsTab);
        const match = Boolean(section) && settingsSectionMatches(section, el.value);
        link.hidden = !match;
        if (match) shown += 1;
      });
      let optionsShown = 0;
      document.querySelectorAll('#settings-option-results .settings-option-link').forEach((link) => {
        const option = SETTINGS_OPTIONS.find(
          ([sectionId, label]) => sectionId === link.dataset.settingsTab && label === link.dataset.optionLabel,
        );
        const match = Boolean(option) && settingsOptionMatches(option, el.value);
        link.hidden = !match;
        if (match) optionsShown += 1;
      });
      const optionResults = $('#settings-option-results');
      if (optionResults) optionResults.hidden = optionsShown === 0;
      shown += optionsShown;
      const menu = $('#settings-menu');
      let empty = menu?.querySelector('.settings-search-empty');
      if (menu && !shown && !empty) {
        empty = document.createElement('p');
        empty.className = 'settings-search-empty';
        menu.append(empty);
      }
      if (empty) {
        empty.hidden = shown > 0;
        empty.textContent = `Nada com “${el.value.trim()}”. Tente outra palavra, como tema, lixeira ou agenda.`;
      }
    }
    if (el.dataset.input === 'trash-search') {
      ui.trashQuery = el.value;
      const results = $('#trash-results');
      if (results) results.innerHTML = trashResultsHtml(S.settings.prefs).s;
      const clearBtn = $('#trash-search-clear');
      if (clearBtn) clearBtn.hidden = !el.value.trim();
    }
  });
}
