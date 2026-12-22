import { PALETTES } from '../appearance/palettes.js';

export const HOME_BLOCKS = [
  ['needs', 'Precisa de você hoje', 'Contas, fatura, pílula, consulta e atrasadas, do mais urgente ao menos.'],
  ['notices', 'Avisos', 'Um aviso por vez: orçamento, cópia dos dados e novidades.'],
  ['areas', 'Sóis das áreas', 'Hábitos, água, finanças e ciclo de hoje.'],
  ['timeline', 'Seu dia em horas', 'Compromissos e tarefas com hora e os horários livres.'],
  ['log', 'Registrar com um toque', 'Sintoma, gasto e humor sem abrir cada área.'],
  ['today', 'Hoje', 'Tarefas atrasadas, de hoje e concluídas.'],
  ['habits', 'Hábitos de hoje', 'Marcar os hábitos do dia.'],
  ['summary', 'Resumo do dia', 'Aparece só quando Hoje está escondido.'],
  ['diary', 'Diário de hoje', 'Uma página para escrever sobre o dia.'],
];
// Blocos que chegaram depois: visíveis em arranjos salvos antes deles. O que precisa de você, avisos,
// o dia em horas e o registro rápido entram logo abaixo do sol; o diário entra no fim. Os sóis das
// áreas ficam fixos logo abaixo do próximo passo e não entram na ordem do painel.
const LATER_BLOCKS = ['needs', 'notices', 'areas', 'timeline', 'log'];
const LATER_END_BLOCKS = ['diary'];

const HOME_SHORTCUTS = [
  {
    id: 'task',
    label: 'Nova tarefa',
    icon: 'calendarCheck',
    description: 'Criar uma tarefa para hoje.',
    action: 'quick-action-task',
  },
  {
    id: 'habit',
    label: 'Novo hábito',
    icon: 'check',
    description: 'Adicionar um hábito à rotina.',
    action: 'quick-action-habit',
    area: 'habits',
  },
  {
    id: 'finance',
    label: 'Finanças',
    icon: 'wallet',
    description: 'Criar uma conta ou lançamento.',
    action: 'quick-action-finance',
    area: 'finances',
  },
];

export const HOME_MODES = Object.freeze({
  overview: Object.freeze({
    label: 'Visão geral',
    description: 'Todos os blocos disponíveis.',
    layout: Object.freeze({ order: HOME_BLOCKS.map(([id]) => id), visible: HOME_BLOCKS.map(([id]) => id) }),
    shortcuts: HOME_SHORTCUTS.map(({ id }) => id),
  }),
  focus: Object.freeze({
    label: 'Essencial',
    description: 'Tarefa rápida e plano do dia.',
    layout: Object.freeze({ order: ['today', 'summary', 'habits'], visible: ['today'] }),
    shortcuts: ['task'],
  }),
  routine: Object.freeze({
    label: 'Rotina',
    description: 'Hábitos e plano do dia.',
    layout: Object.freeze({ order: ['habits', 'today', 'summary'], visible: ['habits', 'today', 'summary'] }),
    shortcuts: ['task', 'habit', 'finance'],
  }),
});

export const HOME_AREA_COLORS = Object.freeze([
  Object.freeze({ id: 'planning', label: 'Planejar', css: 'planning' }),
  Object.freeze({ id: 'habits', label: 'Hábitos', css: 'habits' }),
  Object.freeze({ id: 'finances', label: 'Finanças', css: 'finances' }),
  Object.freeze({ id: 'cycle', label: 'Ciclo', css: 'cycle' }),
  Object.freeze({ id: 'water', label: 'Água', css: 'water' }),
]);

export const HOME_MESSAGE_MAX_LENGTH = 120;
export const HOME_BLOCK_IDS = HOME_BLOCKS.map(([id]) => id);
const HOME_SHORTCUT_IDS = HOME_SHORTCUTS.map(({ id }) => id);
const HOME_AREA_COLOR_IDS = HOME_AREA_COLORS.map(({ id }) => id);

export function defaultHomeLayout() {
  return { order: [...HOME_BLOCK_IDS], visible: [...HOME_BLOCK_IDS] };
}

export function normalizeHomeLayout(value) {
  const layout = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const order = Array.isArray(layout.order) ? layout.order.filter((id) => HOME_BLOCK_IDS.includes(id)) : [];
  const known = [...new Set(order)];
  const missing = HOME_BLOCK_IDS.filter((id) => !known.includes(id));
  const arrivedLater = missing.filter((id) => LATER_BLOCKS.includes(id));
  const arrivedAtEnd = missing.filter((id) => LATER_END_BLOCKS.includes(id));
  const visible = Array.isArray(layout.visible)
    ? [
        ...layout.visible.filter((id) => HOME_BLOCK_IDS.includes(id)),
        // Um arranjo salvo antes dos blocos novos não os esconde.
        ...(order.length ? [...arrivedLater, ...arrivedAtEnd] : []),
      ]
    : HOME_BLOCK_IDS;
  return {
    order: [
      ...arrivedLater,
      ...known,
      ...missing.filter((id) => !LATER_BLOCKS.includes(id) && !LATER_END_BLOCKS.includes(id)),
      ...arrivedAtEnd,
    ],
    visible: HOME_BLOCK_IDS.filter((id) => new Set(visible).has(id)),
  };
}

export function defaultHomeShortcuts() {
  return [...HOME_SHORTCUT_IDS];
}

export function normalizeHomeShortcuts(value) {
  if (!Array.isArray(value)) return defaultHomeShortcuts();
  return [...new Set(value.filter((id) => HOME_SHORTCUT_IDS.includes(id)))];
}

export function defaultHomeModes() {
  return Object.fromEntries(
    Object.entries(HOME_MODES).map(([id, mode]) => [
      id,
      {
        layout: normalizeHomeLayout(mode.layout),
        shortcuts: normalizeHomeShortcuts(mode.shortcuts),
      },
    ]),
  );
}

export function normalizeHomeModes(value) {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const defaults = defaultHomeModes();
  return Object.fromEntries(
    Object.entries(HOME_MODES).map(([id]) => {
      const saved = source[id] && typeof source[id] === 'object' && !Array.isArray(source[id]) ? source[id] : {};
      return [
        id,
        {
          layout: normalizeHomeLayout(saved.layout ?? defaults[id].layout),
          shortcuts: normalizeHomeShortcuts(saved.shortcuts ?? defaults[id].shortcuts),
        },
      ];
    }),
  );
}

export function normalizeHomeMode(value) {
  return Object.hasOwn(HOME_MODES, value) ? value : 'overview';
}

export function normalizeHomeMessage(value) {
  return typeof value === 'string' ? value.trim().slice(0, HOME_MESSAGE_MAX_LENGTH) : '';
}

export function normalizeHomeAreaColors(value) {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  return Object.fromEntries(
    Object.entries(source).filter(([id, color]) => HOME_AREA_COLOR_IDS.includes(id) && Object.hasOwn(PALETTES, color)),
  );
}
