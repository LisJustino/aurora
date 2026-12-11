// Lembrete no horário da tarefa. Os valores são os que a coluna remind_minutes aceita no banco.
export const REMINDERS = [
  [null, 'Sem lembrete'],
  [0, 'Na hora'],
  [10, '10 minutos antes'],
  [30, '30 minutos antes'],
  [60, '1 hora antes'],
  [1440, '1 dia antes'],
];
const VALID = new Set(REMINDERS.map(([value]) => value).filter((value) => value !== null));

export function normalizeRemind(value) {
  if (value === '' || value === null || value === undefined) return null;
  const minutes = Number(value);
  return VALID.has(minutes) ? minutes : null;
}

export function remindLabel(value) {
  const minutes = normalizeRemind(value);
  return minutes === null ? '' : REMINDERS.find(([option]) => option === minutes)[1];
}

// Hora do aviso no relógio do aparelho, "HH:MM", e o dia ("AAAA-MM-DD"). Só para mostrar na tela;
// quem manda o aviso é o servidor, no fuso da conta.
export function remindAt(dueDate, time, minutes) {
  const remind = normalizeRemind(minutes);
  if (remind === null || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate || '') || !/^\d{2}:\d{2}$/.test(time || '')) return null;
  const [year, month, day] = dueDate.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const at = new Date(year, month - 1, day, hour, minute - remind);
  const pad = (n) => String(n).padStart(2, '0');
  return {
    day: `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`,
    time: `${pad(at.getHours())}:${pad(at.getMinutes())}`,
  };
}

// Em que pé estão os avisos neste aparelho, para o texto do formulário da tarefa.
//   unsupported: o navegador não manda avisos
//   install: iPhone ou iPad com o Aurora aberto no Safari, sem estar na tela de início
//   denied: a pessoa bloqueou os avisos nos ajustes do aparelho
//   off: dá para ligar
//   on: ligado neste aparelho
export function pushSupportState({ hasPush, isIos, standalone, permission, subscribed }) {
  if (isIos && !standalone) return 'install';
  if (!hasPush) return 'unsupported';
  if (permission === 'denied') return 'denied';
  return subscribed && permission === 'granted' ? 'on' : 'off';
}

export const PUSH_STATE_TEXT = {
  install:
    'No iPhone, o aviso só chega com o Aurora instalado na tela de início: no Safari, toque em Compartilhar e depois em Adicionar à Tela de Início.',
  unsupported:
    'Este navegador não mostra avisos. A tarefa fica com o lembrete, e o aviso chega nos aparelhos onde os avisos estão ligados.',
  denied: 'Os avisos do Aurora estão bloqueados neste aparelho. Você pode liberar nos ajustes do aparelho.',
  off: 'Ao salvar, o Aurora pede para mandar avisos neste aparelho.',
  on: 'Os avisos estão ligados neste aparelho.',
};
