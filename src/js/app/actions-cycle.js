import { addDays, dayDiff, isDay, longDate, pad, shortDate, today } from '../utils/dates.js';
import { MAX_CYCLE_PERIOD_DAYS } from '../features/cycle/period.js';
import { parseWaterWeightKg } from '../features/habits/water-goal.js';
import { CYCLE_REPORT_PRINT_CSS } from '../features/cycle/report.js';
import {
  CYCLE_DATA_CONSENT_VERSION,
  createCycleDataConsentRevocationMetadata,
  hasCurrentCycleDataConsent,
} from '../services/cycle-consent.js';
import { recordLegalConsentEvents } from '../services/account-consent.js';
import { CYCLE_CONTRACEPTION_METHODS, CYCLE_TEST_RESULTS } from '../features/cycle/log.js';
import {
  applyCycleGoal,
  cycleGoalKind,
  pendingPositiveTest,
  withHotFlash,
  withoutHotFlash,
  withoutQuestion,
} from '../features/cycle/goal.js';
import {
  CYC,
  cycleReportDialogHtml,
  cycleLogDraft,
  cyclePeriodEnd,
  cyclePeriodKey,
  dayLog,
  hasAnyLog,
  syncLatestCycleWeight,
} from './cycle.js';
import { confirmInDialog, createDialog, dlgOpen, requestActionConfirmation, saveCycleLogDay } from './dialogs.js';
import {
  commit,
  createTrashRecord,
  moveRecordsToTrash,
  restoreTrashEntry,
  saveSlices,
  saveSlicesWithRollback,
  snapshotSlices,
} from './persistence.js';
import { nav, render } from './render.js';
import { toast } from './samples-backup.js';
import { fieldError, vibrateFeedback } from './shell.js';
import { accountSession, isValidCycleLog, S, ui } from './state.js';

export const CYCLE_ACTIONS = {
  'cycle-consent-revoke': async () => {
    if (ui.cycleConsentBusy || !accountSession?.client?.auth?.updateUser) return;
    const confirmed = await confirmInDialog(
      'Retirar o consentimento vai bloquear a área Ciclo, mas não apaga os registros já salvos. Para pedir a exclusão, use o contato da Política de Privacidade ou apague sua conta em Ajustes → Privacidade e dados.',
    );
    if (!confirmed) return;
    ui.cycleConsentBusy = true;
    render();
    try {
      const { data, error } = await accountSession.client.auth.updateUser({
        data: createCycleDataConsentRevocationMetadata(),
      });
      if (error) throw error;
      if (!data?.user || data.user.id !== accountSession.user?.id || hasCurrentCycleDataConsent(data.user)) {
        throw new Error('O provedor não confirmou a revogação do consentimento.');
      }
      accountSession.user = data.user;
      await recordLegalConsentEvents(accountSession.client, [
        { documentType: 'cycle', documentVersion: CYCLE_DATA_CONSENT_VERSION, action: 'revoked' },
      ]);
      toast('Consentimento retirado. Ciclo foi bloqueado; os registros existentes foram mantidos.', 'error');
    } catch (error) {
      console.error('Aurora: não foi possível retirar o consentimento para dados de Ciclo.', error);
      toast('Não foi possível retirar o consentimento. Confira sua conexão e tente novamente.', 'warning');
    } finally {
      ui.cycleConsentBusy = false;
      render();
    }
  },
  'cycle-consent-revoke-delete': async () => {
    if (ui.cycleConsentBusy || !accountSession?.client?.auth?.updateUser) return;
    const confirmed = await confirmInDialog(
      'Esta ação apaga permanentemente todos os períodos, registros diários, o objetivo do Ciclo e os itens de Ciclo na lixeira, além de retirar o consentimento e bloquear a área Ciclo. O peso do Perfil e a meta de água dos Hábitos serão mantidos. Essa exclusão não pode ser desfeita.',
    );
    if (!confirmed) return;
    ui.cycleConsentBusy = true;
    render();
    try {
      let purgedOnServer = false;
      if (typeof accountSession.client.rpc === 'function') {
        const { error: purgeError } = await accountSession.client.rpc('purge_cycle_data');
        if (!purgeError) {
          purgedOnServer = true;
        } else if (purgeError.code !== 'PGRST202' && purgeError.code !== '42883') {
          console.error('Aurora: não foi possível apagar os dados de Ciclo no servidor.', purgeError);
          throw purgeError;
        }
      }
      S.cycle = [];
      S.cycleLog = {};
      if (Array.isArray(S.settings?.prefs?.trash)) {
        S.settings.prefs.trash = S.settings.prefs.trash.filter(
          (entry) =>
            !entry?.records?.every((record) => record?.collection === 'cycle' || record?.collection === 'cycleLog'),
        );
      }
      // O objetivo do Ciclo fica nas preferências da conta, fora das tabelas que o servidor apaga.
      const hadGoal = Boolean(S.settings?.prefs?.cycleGoal);
      if (hadGoal) delete S.settings.prefs.cycleGoal;
      ui.cycDay = '';
      if (!purgedOnServer) {
        saveSlices(['cycle', 'cycleLog', 'settings']);
      } else if (hadGoal) {
        saveSlices(['settings']);
      }
      const { data, error } = await accountSession.client.auth.updateUser({
        data: createCycleDataConsentRevocationMetadata(),
      });
      if (error) throw error;
      if (!data?.user || data.user.id !== accountSession.user?.id || hasCurrentCycleDataConsent(data.user)) {
        throw new Error('O provedor não confirmou a revogação do consentimento.');
      }
      accountSession.user = data.user;
      await recordLegalConsentEvents(accountSession.client, [
        { documentType: 'cycle', documentVersion: CYCLE_DATA_CONSENT_VERSION, action: 'revoked' },
      ]);
      toast(
        'Consentimento retirado e registros de Ciclo apagados permanentemente. O peso do Perfil e a meta de água foram mantidos.',
        'success',
      );
    } catch (error) {
      console.error('Aurora: não foi possível apagar os dados e retirar o consentimento de Ciclo.', error);
      toast(
        'Não foi possível concluir a exclusão dos registros de Ciclo. Confira sua conexão e tente novamente.',
        'warning',
      );
    } finally {
      ui.cycleConsentBusy = false;
      render();
    }
  },
  'cyc-feel': (el) => {
    const key = el.dataset.k;
    if (!['energy', 'mood', 'sleep'].includes(key)) return;
    ui.cycFeel = ui.cycFeel === key ? '' : key;
    render();
  },
  'cycle-discreet-toggle': () => {
    S.settings.prefs.cycleDiscreet = !S.settings.prefs.cycleDiscreet;
    commit('settings');
  },
  'cyc-quick': (el) => {
    const category = el.dataset.c,
      value = el.dataset.v;
    const group = CYC.find(({ id }) => id === category);
    if (
      !group ||
      group.single ||
      !['pain', 'mood', 'digestion', 'skin'].includes(category) ||
      !group.opts.some(([optionValue]) => optionValue === value)
    )
      return;
    const day = ui.cycDay && ui.cycDay <= today() ? ui.cycDay : today();
    const log = structuredClone(dayLog(day));
    const current = Array.isArray(log[category]) ? log[category] : [];
    log[category] = current.includes(value) ? current.filter((item) => item !== value) : [...current, value];
    if (!log[category].length) delete log[category];
    if (saveCycleLogDay(day, log)) vibrateFeedback('light');
  },
  'cyc-flow-quick': (el) => {
    const value = el.dataset.v;
    const flowGroup = CYC.find(({ id }) => id === 'flow');
    if (!flowGroup?.opts.some(([optionValue]) => optionValue === value)) return;
    const day = ui.cycDay && ui.cycDay <= today() ? ui.cycDay : today();
    const log = structuredClone(dayLog(day));
    if (log.flow === value) delete log.flow;
    else log.flow = value;
    if (saveCycleLogDay(day, log)) vibrateFeedback('light');
  },
  'cyc-single-quick': (el) => {
    const category = el.dataset.c,
      value = el.dataset.v;
    const group = CYC.find(({ id }) => id === category);
    if (
      !group ||
      !group.single ||
      !['energy', 'sleep'].includes(category) ||
      !group.opts.some(([optionValue]) => optionValue === value)
    )
      return;
    const day = ui.cycDay && ui.cycDay <= today() ? ui.cycDay : today();
    const log = structuredClone(dayLog(day));
    if (log[category] === value) delete log[category];
    else log[category] = value;
    if (saveCycleLogDay(day, log)) vibrateFeedback('light');
  },
  'cal-jump': (el) => {
    const ym = String(el.dataset.ym || '');
    if (!/^\d{4}-\d{2}$/.test(ym)) return;
    ui.calMonth = ym;
    render();
  },
  'cyc-med-quick': (el) => {
    if (!['yes', 'no'].includes(el.dataset.v)) return;
    const day = today();
    const log = structuredClone(dayLog(day));
    if (typeof log.medicationTaken === 'boolean') return;
    log.medicationTaken = el.dataset.v === 'yes';
    if (saveCycleLogDay(day, log)) {
      vibrateFeedback('light');
      toast('Medicação de hoje registrada.', 'success');
    }
  },
  'cyc-symptom-filter': (el) => {
    const key = String(el.dataset.k || '');
    ui.cycSymptomFilter = ui.cycSymptomFilter === key ? '' : key;
    if (ui.cycSymptomFilter) ui.openDetails['cycle-symptoms'] = true;
    render();
  },
  'cyc-report-open': () => {
    const d = { includeMedication: false, includeNotes: false };
    dlgOpen('cycle-report', { ...d, html: cycleReportDialogHtml(d) });
  },
  'cyc-report-option': (el) => {
    if (ui.dlg?.type !== 'cycle-report') return;
    const key = el.dataset.k;
    if (key !== 'includeMedication' && key !== 'includeNotes') return;
    ui.dlg.d[key] = !ui.dlg.d[key];
    ui.dlg.d.html = cycleReportDialogHtml(ui.dlg.d);
    render();
  },
  'cyc-question-remove': (el) => {
    const id = String(el.dataset.id || '');
    if (!saveCycleGoal(withoutQuestion(cycleGoal(), id), 'Pergunta removida.')) return;
    if (ui.dlg?.type === 'cycle-report') {
      ui.dlg.d.html = cycleReportDialogHtml(ui.dlg.d);
      render();
    }
  },
  'cyc-report-print': () => {
    const html = ui.dlg?.type === 'cycle-report' ? ui.dlg.d.html : '';
    if (!html) return;
    const frame = document.createElement('iframe');
    frame.title = 'Resumo do ciclo para impressão';
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    frame.srcdoc = `<!doctype html><html lang="pt-BR"><head><meta
      charset="utf-8"><title>Resumo do ciclo</title><style>${CYCLE_REPORT_PRINT_CSS}</style></head><body>${html}</body></html>`;
    frame.onload = () => {
      try {
        frame.contentWindow.focus();
        frame.contentWindow.print();
      } catch {
        toast('Não foi possível abrir a impressão neste aparelho.', 'info');
      }
      setTimeout(() => frame.remove(), 60000);
    };
    document.body.appendChild(frame);
  },
  'voce-tab': (el) => {
    const tab = el.dataset.v;
    if (tab === 'habitos') return nav('habitos');
    ui.bemTab = tab === 'ciclo' ? 'ciclo' : 'diario';
    if (ui.route === 'ciclo') render();
    else nav('ciclo');
  },
  'bem-tab': (el) => {
    ui.bemTab = el.dataset.v === 'ciclo' ? 'ciclo' : 'diario';
    render();
  },
  'bem-diario-sub': (el) => {
    ui.bemDiarioSub = el.dataset.v === 'historico' ? 'historico' : 'escrever';
    render();
  },
  'bem-ciclo-sub': (el) => {
    if (!['resumo', 'calendario', 'registros'].includes(el.dataset.v)) return;
    ui.bemCicloSub = el.dataset.v;
    render();
  },
  'bem-record-open': (el) => {
    ui.cycDay = el.dataset.d;
    ui.calMonth = el.dataset.d.slice(0, 7);
    ui.bemTab = 'ciclo';
    ui.bemCicloSub = 'calendario';
    render();
  },
  'cyc-day': (el) => {
    ui.cycDay = el.dataset.d;
    ui.calMonth = el.dataset.d.slice(0, 7);
    render();
  },
  'cyc-open': () => {
    const day = ui.cycDay && ui.cycDay <= today() ? ui.cycDay : today();
    ui.cycleLogSearch = '';
    dlgOpen('cycle-log', { day, log: cycleLogDraft(dayLog(day)) });
  },
  'cyc-flow-open': () => {
    const day = ui.cycDay && ui.cycDay <= today() ? ui.cycDay : today();
    ui.cycleLogSearch = '';
    dlgOpen('cycle-log', { day, log: cycleLogDraft(dayLog(day)), quickFlow: true });
  },
  'cyc-search-clear': () => {
    ui.cycleLogSearch = '';
    render();
    document.getElementById('cycle-log-search')?.focus();
  },
  'cyc-pill-remove': (el) => {
    if (ui.dlg?.type !== 'cycle-log') return;
    const category = el.dataset.c,
      value = el.dataset.v,
      l = ui.dlg.d.log;
    const group = CYC.find((item) => item.id === category);
    if (group) {
      if (group.single) delete l[category];
      else if (Array.isArray(l[category])) {
        l[category] = l[category].filter((item) => item !== value);
        if (!l[category].length) delete l[category];
      }
    } else if (category === 'sexualActivity') {
      delete l.sexualActivity;
      delete l.contraceptionMethods;
    } else if (category === 'orgasmOccurred') {
      delete l.orgasmOccurred;
      delete l.orgasmCount;
    } else if (
      [
        'libido',
        'masturbationActivity',
        'sexToysUsed',
        'weightKg',
        'ovulationTestResult',
        'pregnancyTestResult',
        'medicationTaken',
        'note',
      ].includes(category)
    ) {
      delete l[category];
    } else {
      return;
    }
    ui.dlg.dirty = true;
    render();
  },
  'cyc-period-open': () => {
    const day = ui.cycDay && ui.cycDay <= today() ? ui.cycDay : today();
    dlgOpen('cycle-period', { start: day, end: day });
  },
  'cyc-period-past': () => dlgOpen('cycle-period', { start: '', end: today() }),
  'cyc-start-today': () => {
    const day = today();
    if (S.cycle.some((period) => period.start <= day && cyclePeriodEnd(period) >= day)) {
      ui.cycDay = day;
      render();
      return toast('Hoje já faz parte de um período registrado.', 'info');
    }
    S.cycle.push({ start: day, end: null });
    ui.cycDay = day;
    ui.calMonth = day.slice(0, 7);
    const saved = saveSlices('cycle');
    render();
    if (saved) {
      vibrateFeedback('success');
      toast('Início registrado para hoje. Você pode encerrar quando terminar.', 'success');
    }
  },
  'cyc-start-day': (el) => {
    const day = String(el.dataset.d || '');
    const tdy = today();
    if (!isDay(day) || day > tdy) return;
    if (S.cycle.some((period) => period.start <= day && cyclePeriodEnd(period) >= day)) {
      ui.cycDay = day;
      render();
      return toast('Este dia já faz parte de um período registrado.', 'info');
    }
    if (dayDiff(tdy, day) <= 5) {
      S.cycle.push({ start: day, end: null });
      ui.cycDay = day;
      ui.calMonth = day.slice(0, 7);
      const saved = saveSlices('cycle');
      render();
      if (saved) {
        vibrateFeedback('success');
        toast(`Início registrado em ${shortDate(day)}. Você pode encerrar quando terminar.`, 'success');
      }
      return;
    }
    const suggestedEnd = addDays(day, Math.min(4, dayDiff(tdy, day)));
    dlgOpen('cycle-period', { start: day, end: suggestedEnd });
  },
  'cyc-end-today': (el) => {
    const index = Number(el.dataset.index);
    const period = Number.isInteger(index) ? S.cycle[index] : S.cycle.find((item) => !item.end);
    const resolvedIndex = period ? S.cycle.indexOf(period) : -1;
    if (resolvedIndex < 0 || period.end) return toast('Nenhum período em andamento para encerrar.', 'info');
    const tdy = today();
    const maxEnd = addDays(period.start, MAX_CYCLE_PERIOD_DAYS - 1);
    const endDay = tdy <= maxEnd ? tdy : maxEnd;
    if (endDay < period.start) return toast('Revise as datas deste período.', 'info');
    S.cycle[resolvedIndex] = { ...period, end: endDay };
    ui.cycDay = endDay;
    ui.calMonth = endDay.slice(0, 7);
    const saved = saveSlices('cycle');
    render();
    if (saved) {
      vibrateFeedback('success');
      toast(`Período encerrado em ${shortDate(endDay)}.`, 'success');
    }
  },
  'cyc-end-day': (el) => {
    const index = Number(el.dataset.index);
    const day = String(el.dataset.d || '');
    const period = Number.isInteger(index) ? S.cycle[index] : null;
    if (!period || period.end || !isDay(day) || day < period.start || day > today()) {
      return toast('Não foi possível encerrar o período nesta data.', 'info');
    }
    if (dayDiff(day, period.start) + 1 > MAX_CYCLE_PERIOD_DAYS) {
      return toast(`O período pode ter até ${MAX_CYCLE_PERIOD_DAYS} dias.`, 'error');
    }
    S.cycle[index] = { ...period, end: day };
    ui.cycDay = day;
    ui.calMonth = day.slice(0, 7);
    const saved = saveSlices('cycle');
    render();
    if (saved) {
      vibrateFeedback('success');
      toast(`Período encerrado em ${shortDate(day)}.`, 'success');
    }
  },
  'cyc-dlg-day': (el) => {
    if (ui.dlg?.type !== 'cycle-log') return;
    const step = Number(el.dataset.n);
    if (step !== -1 && step !== 1) return;
    const currentDay = ui.dlg.d.day;
    const nextDay = addDays(currentDay, step);
    const tdy = today();
    if (!isDay(nextDay) || nextDay > tdy) return;
    if (ui.dlg.dirty || ui.dlg.d.dirty) {
      const log = cycleLogDraft(ui.dlg.d.log);
      if (typeof log.weightKg === 'string') {
        const value = log.weightKg.trim();
        if (!value) delete log.weightKg;
        else {
          const weightKg = parseWaterWeightKg(value);
          if (weightKg === null) return fieldError('O peso deve estar entre 20 e 400 kg.', '[data-dlg="log.weightKg"]');
          log.weightKg = weightKg;
        }
      }
      if (!isValidCycleLog(log)) return toast('Revise o registro antes de trocar de dia.', 'info');
      if (typeof log.note === 'string') {
        log.note = log.note.trim().slice(0, 500);
        if (!log.note) delete log.note;
      }
      if (log.sexualActivity !== true) delete log.contraceptionMethods;
      else if (!log.contraceptionMethods?.length) delete log.contraceptionMethods;
      if (!log.masturbationActivity) delete log.masturbationActivity;
      if (!log.sexToysUsed) delete log.sexToysUsed;
      const previousWeight = dayLog(currentDay).weightKg;
      const weightChanged = previousWeight !== log.weightKg;
      const slices = weightChanged ? ['cycleLog', 'settings', 'habits'] : ['cycleLog'];
      const snapshot = snapshotSlices(slices);
      if (hasAnyLog(log)) S.cycleLog[currentDay] = log;
      else delete S.cycleLog[currentDay];
      if (weightChanged && Object.values(S.cycleLog).some((entry) => Number.isFinite(entry?.weightKg))) {
        syncLatestCycleWeight();
      }
      if (!saveSlicesWithRollback(slices, snapshot, false, 'registro do ciclo')) return;
    }
    ui.cycDay = nextDay;
    ui.calMonth = nextDay.slice(0, 7);
    ui.cycleLogSearch = '';
    ui.dlg = createDialog('cycle-log', { day: nextDay, log: cycleLogDraft(dayLog(nextDay)) });
    render();
  },
  'cyc-period-edit': (el) => {
    const index = Number(el.dataset.index);
    const period = Number.isInteger(index) ? S.cycle[index] : null;
    if (!period) return toast('Este período não está mais disponível.', 'info');
    dlgOpen('cycle-period', {
      index,
      originalStart: period.start,
      originalEnd: period.end || '',
      start: period.start,
      end: period.end || today(),
    });
  },
  'cyc-period-delete': (el) => {
    const index = Number(el.dataset.index);
    const period = Number.isInteger(index) ? S.cycle[index] : null;
    if (!period) return toast('Este período não está mais disponível.', 'info');
    const label = `o período de ${shortDate(period.start)}${cyclePeriodEnd(period) === period.start ? '' : ` a ${shortDate(cyclePeriodEnd(period))}`}`;
    if (ui.confirmedAction !== 'cyc-period-delete') {
      return requestActionConfirmation(
        'cyc-period-delete',
        { index },
        'Excluir período?',
        `${label} irá para a lixeira por 30 dias. Os registros diários de sintomas e anotações serão mantidos.`,
        'Excluir período',
      );
    }
    const entry = moveRecordsToTrash(
      `Ciclo: ${label}`,
      [createTrashRecord('cycle', cyclePeriodKey(period), index, period)],
      ['cycle'],
      () => {
        S.cycle.splice(index, 1);
      },
    );
    if (entry) toast('Período movido para a lixeira.', 'action', () => restoreTrashEntry(entry.id));
  },
  'cyc-opt': (el) => {
    if (ui.dlg?.type !== 'cycle-log') return;
    const c = CYC.find((x) => x.id === el.dataset.c),
      v = el.dataset.v,
      l = ui.dlg.d.log;
    if (!c || !c.opts.some(([value]) => value === v)) return;
    if (c.single) l[c.id] = l[c.id] === v ? '' : v;
    else {
      const a = l[c.id] || [];
      l[c.id] = a.includes(v) ? a.filter((x) => x !== v) : [...a, v];
    }
    ui.dlg.dirty = true;
    const keepGroup = el.dataset.keepGroup || (c.id !== 'flow' ? c.id : '');
    if (keepGroup) {
      ui.dlg.d.openGroups = [...new Set([...(ui.dlg.d.openGroups || []), keepGroup])];
      ui.dlg.d.closedGroups = (ui.dlg.d.closedGroups || []).filter((group) => group !== keepGroup);
    }
    render();
  },
  'cyc-method': (el) => {
    if (ui.dlg?.type !== 'cycle-log' || !ui.dlg.d.log.sexualActivity) return;
    const method = el.dataset.v;
    if (!CYCLE_CONTRACEPTION_METHODS.some(({ id }) => id === method)) return;
    const selected = ui.dlg.d.log.contraceptionMethods || [];
    if (method === 'none' || method === 'undisclosed') {
      ui.dlg.d.log.contraceptionMethods = selected.includes(method) ? [] : [method];
    } else {
      const methods = selected.filter((item) => item !== 'none' && item !== 'undisclosed');
      ui.dlg.d.log.contraceptionMethods = methods.includes(method)
        ? methods.filter((item) => item !== method)
        : [...methods, method];
    }
    ui.dlg.dirty = true;
    render();
  },
  'cyc-sex': (el) => {
    const log = ui.dlg?.type === 'cycle-log' ? ui.dlg.d.log : null;
    if (!log || !['yes', 'no'].includes(el.dataset.v)) return;
    const value = el.dataset.v === 'yes';
    if (log.sexualActivity === value) {
      delete log.sexualActivity;
      delete log.contraceptionMethods;
    } else {
      log.sexualActivity = value;
      if (!value) delete log.contraceptionMethods;
    }
    ui.dlg.d.openGroups = [...new Set([...(ui.dlg.d.openGroups || []), 'intimacy'])];
    ui.dlg.d.closedGroups = (ui.dlg.d.closedGroups || []).filter((group) => group !== 'intimacy');
    ui.dlg.d.dirty = true;
    render();
  },
  'cyc-libido': (el) => {
    const log = ui.dlg?.type === 'cycle-log' ? ui.dlg.d.log : null;
    if (!log || !['high', 'low'].includes(el.dataset.v)) return;
    if (log.libido === el.dataset.v) delete log.libido;
    else log.libido = el.dataset.v;
    ui.dlg.d.openGroups = [...new Set([...(ui.dlg.d.openGroups || []), 'intimacy'])];
    ui.dlg.d.closedGroups = (ui.dlg.d.closedGroups || []).filter((group) => group !== 'intimacy');
    ui.dlg.d.dirty = true;
    render();
  },
  'cyc-intimacy-toggle': (el) => {
    const log = ui.dlg?.type === 'cycle-log' ? ui.dlg.d.log : null;
    const key = el.dataset.k;
    if (!log || !['masturbationActivity', 'sexToysUsed'].includes(key)) return;
    if (log[key]) delete log[key];
    else log[key] = true;
    ui.dlg.d.openGroups = [...new Set([...(ui.dlg.d.openGroups || []), 'intimacy'])];
    ui.dlg.d.closedGroups = (ui.dlg.d.closedGroups || []).filter((group) => group !== 'intimacy');
    ui.dlg.d.dirty = true;
    render();
  },
  'cyc-orgasm': (el) => {
    const log = ui.dlg?.type === 'cycle-log' ? ui.dlg.d.log : null;
    if (!log || !['yes', 'no'].includes(el.dataset.v)) return;
    const value = el.dataset.v === 'yes';
    if (log.orgasmOccurred === value) delete log.orgasmOccurred;
    else log.orgasmOccurred = value;
    ui.dlg.d.openGroups = [...new Set([...(ui.dlg.d.openGroups || []), 'intimacy'])];
    ui.dlg.d.closedGroups = (ui.dlg.d.closedGroups || []).filter((group) => group !== 'intimacy');
    ui.dlg.d.dirty = true;
    render();
  },
  'cyc-test-toggle': (el) => {
    const log = ui.dlg?.type === 'cycle-log' ? ui.dlg.d.log : null;
    const key = el.dataset.k;
    if (!log || !['ovulationTestResult', 'pregnancyTestResult'].includes(key)) return;
    if (log[key]) delete log[key];
    else log[key] = 'undisclosed';
    ui.dlg.d.openGroups = [...new Set([...(ui.dlg.d.openGroups || []), 'tests'])];
    ui.dlg.d.closedGroups = (ui.dlg.d.closedGroups || []).filter((group) => group !== 'tests');
    ui.dlg.d.dirty = true;
    render();
  },
  'cyc-test-result': (el) => {
    const log = ui.dlg?.type === 'cycle-log' ? ui.dlg.d.log : null;
    const key = el.dataset.k;
    if (
      !log ||
      !['ovulationTestResult', 'pregnancyTestResult'].includes(key) ||
      !CYCLE_TEST_RESULTS.some(([value]) => value === el.dataset.v)
    )
      return;
    log[key] = el.dataset.v;
    ui.dlg.d.openGroups = [...new Set([...(ui.dlg.d.openGroups || []), 'tests'])];
    ui.dlg.d.closedGroups = (ui.dlg.d.closedGroups || []).filter((group) => group !== 'tests');
    ui.dlg.d.dirty = true;
    render();
  },
  'cyc-medication': (el) => {
    const log = ui.dlg?.type === 'cycle-log' ? ui.dlg.d.log : null;
    if (!log || !['yes', 'no'].includes(el.dataset.v)) return;
    const value = el.dataset.v === 'yes';
    if (log.medicationTaken === value) delete log.medicationTaken;
    else log.medicationTaken = value;
    ui.dlg.d.openGroups = [...new Set([...(ui.dlg.d.openGroups || []), 'medication'])];
    ui.dlg.d.closedGroups = (ui.dlg.d.closedGroups || []).filter((group) => group !== 'medication');
    ui.dlg.d.dirty = true;
    render();
  },
  'cyc-clear': (el) => {
    const k =
      ui.confirmedAction === 'cyc-clear' ? el.dataset.day : ui.cycDay && ui.cycDay <= today() ? ui.cycDay : today();
    if (!isDay(k)) return;
    const previous = S.cycleLog[k];
    if (!previous) return;
    if (ui.confirmedAction !== 'cyc-clear')
      return requestActionConfirmation(
        'cyc-clear',
        { day: k },
        'Remover registro do ciclo?',
        `O registro de ${longDate(k)} irá para a lixeira por 30 dias.`,
        'Remover registro',
      );
    const affectedSlices = Number.isFinite(previous.weightKg) ? ['cycleLog', 'habits'] : ['cycleLog'];
    const entry = moveRecordsToTrash(
      `Ciclo: ${longDate(k)}`,
      [createTrashRecord('cycleLog', k, 0, previous)],
      affectedSlices,
      () => {
        delete S.cycleLog[k];
        if (Number.isFinite(previous.weightKg)) syncLatestCycleWeight();
      },
    );
    if (entry) toast('Registro movido para a lixeira.', 'action', () => restoreTrashEntry(entry.id));
  },
  'cycle-clear-all': () => {
    const records = [
      ...S.cycle.map((period, index) => createTrashRecord('cycle', cyclePeriodKey(period), index, period)),
      ...Object.entries(S.cycleLog).map(([day, log]) => createTrashRecord('cycleLog', day, 0, log)),
    ];
    if (!records.length) return toast('Não há registros do Ciclo para mover.', 'info');
    if (ui.confirmedAction !== 'cycle-clear-all') {
      return requestActionConfirmation(
        'cycle-clear-all',
        {},
        'Mover registros do Ciclo?',
        'Todos os períodos e registros diários irão para a lixeira por 30 dias. O peso do Perfil e a meta de água dos Hábitos serão mantidos.',
        'Mover para a lixeira',
      );
    }
    const entry = moveRecordsToTrash('Registros do Ciclo', records, ['cycle', 'cycleLog'], () => {
      S.cycle = [];
      S.cycleLog = {};
    });
    if (!entry) return;
    ui.cycDay = '';
    ui.calMonth = today().slice(0, 7);
    render();
    toast('Registros do Ciclo movidos para a lixeira.', 'action', () => restoreTrashEntry(entry.id));
  },
};

// Objetivo do Ciclo (escolha, ondas de calor, cartela, testes). Lógica pura em features/cycle/goal.js.
const cycleGoal = () => S.settings?.prefs?.cycleGoal || { kind: 'track' };
function saveCycleGoal(next, message = '', flashDay = '') {
  const snapshot = snapshotSlices(['settings', 'cycleLog']);
  const slices = applyCycleGoal(S, next, { flashDay });
  if (!saveSlicesWithRollback(slices, snapshot, false, 'objetivo do Ciclo')) return false;
  render();
  if (message) toast(message, 'success');
  return true;
}
const nowTime = () => {
  const now = new Date();
  return `${pad(now.getHours())}:${pad(now.getMinutes())}`;
};

Object.assign(CYCLE_ACTIONS, {
  'cycle-goal-kind': (el) => {
    const kind = String(el.dataset.v || '');
    const current = cycleGoal();
    if (cycleGoalKind({ kind }) !== kind || cycleGoalKind(current) === kind) return;
    if (kind === 'pregnant' && !current.dueDate) ui.openDetails['cycle-goal'] = true;
    const labels = {
      track: 'Objetivo: Meu ciclo.',
      conceive: 'Objetivo: Tentando engravidar.',
      pregnant: 'Objetivo: Gravidez.',
      perimenopause: 'Objetivo: Transição para a menopausa.',
    };
    saveCycleGoal({ ...current, kind }, labels[kind]);
  },
  'cycle-flash-now': () => {
    const day = today(),
      time = nowTime();
    if (saveCycleGoal(withHotFlash(cycleGoal(), day, time), `Onda de calor anotada às ${time}.`, day))
      vibrateFeedback('light');
  },
  'cycle-flash-remove': (el) => {
    const day = String(el.dataset.d || ''),
      time = String(el.dataset.t || '');
    saveCycleGoal(withoutHotFlash(cycleGoal(), day, time), 'Horário removido.');
  },
  'cycle-appointment-remove': (el) => {
    const id = String(el.dataset.id || '');
    const goal = cycleGoal();
    saveCycleGoal(
      { ...goal, appointments: (goal.appointments || []).filter((item) => item.id !== id) },
      'Consulta removida.',
    );
  },
  'cycle-pill-clear': () => {
    const { pill: _pill, ...goal } = cycleGoal();
    saveCycleGoal(goal, 'Cartela removida.');
  },
  'cycle-pill-taken': () => {
    const day = today();
    const log = structuredClone(dayLog(day));
    if (log.medicationTaken === true) delete log.medicationTaken;
    else log.medicationTaken = true;
    if (saveCycleLogDay(day, log)) vibrateFeedback('light');
  },
  'cyc-test-quick': (el) => {
    const category = el.dataset.c,
      value = el.dataset.v;
    if (!['ovulationTestResult', 'pregnancyTestResult'].includes(category)) return;
    if (!['positive', 'negative'].includes(value)) return;
    const day = ui.cycDay && ui.cycDay <= today() ? ui.cycDay : today();
    const log = structuredClone(dayLog(day));
    if (log[category] === value) delete log[category];
    else log[category] = value;
    if (saveCycleLogDay(day, log)) vibrateFeedback('light');
  },
  'cycle-positive-yes': () => {
    const goal = cycleGoal();
    const positive = pendingPositiveTest(goal, S.cycleLog, today());
    ui.openDetails['cycle-goal'] = true;
    saveCycleGoal(
      { ...goal, kind: 'pregnant', ...(positive ? { positiveSeen: positive } : {}) },
      'Objetivo: Gravidez. Informe a data prevista quando souber.',
    );
  },
  'cycle-positive-no': () => {
    const goal = cycleGoal();
    const positive = pendingPositiveTest(goal, S.cycleLog, today());
    if (positive) saveCycleGoal({ ...goal, positiveSeen: positive });
  },
});
