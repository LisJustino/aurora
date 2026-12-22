// Revisão do mês e do ano, e os botões de agenda do formulário da tarefa.
import { downloadFile } from '../utils/download.js';
import { shareCardBlob, shareCardModel } from '../features/planning/share-card.js';
import {
  deviceEnvironment,
  googleCalendarTemplateUrl,
  outsideAppUrl,
  taskIcs,
} from '../features/planning/calendar-link.js';
import { shiftPeriod } from '../features/planning/period-review.js';
import { defaultReviewKey, REVIEW_KINDS } from './review-period.js';
import { render } from './render.js';
import { findTask, toast } from './samples-backup.js';
import { ui } from './state.js';

export const MY_DAY_ACTIONS = {
  // Imagem do resumo do mês/ano: compartilha pelo celular ou baixa o arquivo.
  'review-share': async (el) => {
    let model;
    try {
      model = shareCardModel(JSON.parse(el.dataset.card || '{}'));
    } catch {
      return;
    }
    if (!model.rows.length) return;
    const blob = await shareCardBlob(model);
    if (!blob) return toast('Não deu para gerar a imagem agora.', 'info');
    const file = new File([blob], 'resumo-aurora.png', { type: 'image/png' });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Meu resumo no Aurora' });
        return;
      }
    } catch (error) {
      if (error?.name === 'AbortError') return;
    }
    try {
      if (await downloadFile('resumo-aurora.png', blob, 'image/png')) toast('Imagem salva.');
    } catch (error) {
      console.error('Aurora: não foi possível salvar a imagem.', error);
      toast('Não deu para salvar a imagem agora.', 'error');
    }
  },
  'review-kind': (el) => {
    if (!REVIEW_KINDS.some(([value]) => value === el.dataset.v)) return;
    ui.reviewKind = el.dataset.v;
    ui.reviewKey = el.dataset.v === 'semana' ? '' : defaultReviewKey(el.dataset.v);
    render();
  },
  'review-shift': (el) => {
    const kind = ui.reviewKind;
    if (kind !== 'month' && kind !== 'year') return;
    const next = shiftPeriod(kind, ui.reviewKey || defaultReviewKey(kind), Number(el.dataset.v) < 0 ? -1 : 1);
    if (next > defaultReviewKey(kind)) return;
    ui.reviewKey = next;
    render();
  },
  'task-google-event': () => {
    const d = ui.dlg?.d;
    const task = d?.id ? findTask(d.id) : null;
    if (!task?.dueDate) return;
    const url = googleCalendarTemplateUrl(task, Intl.DateTimeFormat().resolvedOptions().timeZone);
    openOutsideApp(url);
  },
  'task-ics': async () => {
    const d = ui.dlg?.d;
    const task = d?.id ? findTask(d.id) : null;
    if (!task?.dueDate) return;
    const name =
      (task.title || 'tarefa')
        .replace(/[\\/:*?"<>|]+/g, ' ')
        .trim()
        .slice(0, 60) || 'tarefa';
    try {
      if (await downloadFile(`${name}.ics`, taskIcs(task), 'text/calendar;charset=utf-8'))
        toast('Arquivo de agenda baixado. Abra para adicionar ao seu calendário.', 'info');
    } catch (error) {
      console.error('Aurora: não foi possível salvar o arquivo de agenda.', error);
      toast('Não foi possível montar o arquivo. Tente de novo.', 'error');
    }
  },
};

// Abre um link fora do Aurora. No app instalado no iPhone vai para o Safari (ver outsideAppUrl); se o iPhone não
// souber abrir assim (iOS antigo), o Aurora continua na tela e, depois de um instante, abre do jeito de sempre.
function openOutsideApp(url) {
  const target = outsideAppUrl(url, deviceEnvironment());
  if (target === url) {
    window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }
  let left = false;
  const onHide = () => {
    if (document.visibilityState === 'hidden') left = true;
  };
  document.addEventListener('visibilitychange', onHide);
  window.location.href = target;
  setTimeout(() => {
    document.removeEventListener('visibilitychange', onHide);
    if (!left && document.visibilityState === 'visible') window.open(url, '_blank', 'noopener,noreferrer');
  }, 1500);
}
