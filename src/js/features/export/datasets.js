import { dk, pad } from '../../utils/dates.js';
import { REPEATS, repeatRuleLabel } from '../planning/recurrence.js';
import { ACCOUNT_TYPES, normalizeAccountType } from '../finance/accounts.js';
import { CYCLE_TEST_RESULTS } from '../cycle/log.js';
import { DIARY_MOODS } from '../home/diary.js';
import { decimalCell, moneyCell } from './csv.js';

// Monta as tabelas de cada área a partir dos dados que já estão no aparelho.
// Cada tabela vira uma planilha .csv. Dados de exemplo ficam de fora.

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const PRIORITY = { low: 'Baixa', normal: 'Normal', high: 'Alta' };
const TX_TYPE = { in: 'Receita', out: 'Despesa', tr: 'Transferência' };
const HABIT_STATUS = { active: 'Ativo', paused: 'Pausado', archived: 'Arquivado' };
const ENERGY = { low: 'Baixa', medium: 'Média', high: 'Alta' };
const FREE_TIME = { '30m': 'Uns 30 minutos', '2h': 'Umas 2 horas', day: 'O dia todo', unknown: 'Não sei' };

const real = (list) => (Array.isArray(list) ? list.filter((item) => item && !item.sample) : []);
const yesNo = (value) => (value ? 'Sim' : 'Não');
const join = (values) => (Array.isArray(values) ? values.filter(Boolean).join(', ') : '');
const byDate = (a, b) => String(a[0]).localeCompare(String(b[0]));

function localDay(value) {
  if (value == null || value === '') return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : dk(date);
}
function localTime(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function taskTable(state) {
  const rows = real(state.tasks)
    .map((task) => {
      const subtasks = Array.isArray(task.subtasks) ? task.subtasks : [];
      const doneSubtasks = subtasks.filter((item) => item.done).length;
      return [
        task.title || '',
        task.done ? 'Feita' : 'A fazer',
        task.dueDate || '',
        task.time || '',
        PRIORITY[task.priority] || '',
        task.groupTitle || task.list || '',
        join(task.tags?.length ? task.tags : [task.tag]),
        task.repeat && task.repeat !== 'none' ? repeatRuleLabel(task.repeatRule) || REPEATS[task.repeat] || '' : '',
        subtasks.length
          ? `${doneSubtasks} de ${subtasks.length} feitas: ${subtasks.map((item) => item.title).join('; ')}`
          : '',
        task.notes || '',
        localDay(task.doneAt),
        localDay(task.createdAt),
      ];
    })
    .sort((a, b) => String(a[2] || '9999').localeCompare(String(b[2] || '9999')));
  return {
    id: 'tasks',
    label: 'Tarefas',
    file: 'tarefas.csv',
    head: [
      'Tarefa',
      'Situação',
      'Data',
      'Horário',
      'Prioridade',
      'Lista',
      'Etiquetas',
      'Repetição',
      'Subtarefas',
      'Anotações',
      'Concluída em',
      'Criada em',
    ],
    rows,
  };
}

function habitTables(state) {
  const habits = real(state.habits);
  const list = habits.map((habit) => [
    habit.name,
    HABIT_STATUS[habit.status || 'active'] || '',
    [...(habit.days || [])]
      .sort((a, b) => a - b)
      .map((day) => WEEKDAYS[day])
      .join(', '),
    habit.weeklyGoal ? `${habit.weeklyGoal} por semana` : '',
    habit.target ? String(habit.target) : '',
    habit.unit || '',
    (habit.completions || []).length,
  ]);
  const log = [];
  habits.forEach((habit) => {
    const unit = habit.unit ? ` ${habit.unit}` : '';
    const seen = new Set();
    Object.entries(habit.amounts || {}).forEach(([day, amount]) => {
      seen.add(day);
      log.push([day, habit.name, `${amount}${unit}`]);
    });
    (habit.entries || []).forEach((entry) => {
      seen.add(entry.day);
      log.push([entry.day, habit.name, entry.value]);
    });
    (habit.completions || []).forEach((day) => {
      if (!seen.has(day)) log.push([day, habit.name, 'Feito']);
    });
    (habit.skipped || []).forEach((day) => log.push([day, habit.name, 'Pulado']));
  });
  log.sort(byDate);
  return [
    {
      id: 'habits',
      label: 'Hábitos',
      file: 'habitos.csv',
      head: ['Hábito', 'Situação', 'Dias da semana', 'Meta semanal', 'Quantidade por dia', 'Unidade', 'Dias feitos'],
      rows: list,
    },
    {
      id: 'habit-log',
      label: 'Registros dos hábitos',
      file: 'habitos-registros.csv',
      head: ['Data', 'Hábito', 'Registro'],
      rows: log,
    },
  ];
}

function financeTables(state) {
  const finance = state.finance || {};
  const accounts = real(finance.accounts);
  const accountName = (id) => accounts.find((account) => account.id === id)?.name || '';
  const transactions = real(finance.tx)
    .map((tx) => [
      tx.date,
      TX_TYPE[tx.type] || '',
      tx.desc || '',
      tx.category || '',
      accountName(tx.accountId),
      tx.type === 'tr' ? accountName(tx.toAccountId) : '',
      moneyCell(tx.type === 'out' ? -tx.cents : tx.cents),
      tx.interestCents == null ? '' : moneyCell(tx.interestCents),
      tx.paid === false ? 'Pendente' : 'Pago',
      tx.settledDate || '',
      tx.anticipatedDate || '',
    ])
    .sort(byDate);
  const accountRows = accounts.map((account) => {
    const type = normalizeAccountType(account.type);
    return [
      account.name,
      ACCOUNT_TYPES[type] || '',
      account.bank || '',
      moneyCell(account.initialCents),
      account.limitCents == null ? '' : moneyCell(account.limitCents),
      account.closingDay ? String(account.closingDay) : '',
      account.dueDay ? String(account.dueDay) : '',
    ];
  });
  const goals = real(finance.goals).map((goal) => [
    goal.name,
    moneyCell(goal.targetCents),
    moneyCell(goal.savedCents),
    goal.deadline || '',
    goal.linkedAccountId ? accountName(goal.linkedAccountId) : '',
  ]);
  const recurring = real(finance.recurring).map((item) => [
    TX_TYPE[item.type] || '',
    item.desc || '',
    item.category || '',
    accountName(item.accountId),
    moneyCell(item.cents),
    String(item.day),
    item.startYM || '',
    item.lastYM || '',
    yesNo(item.paused),
  ]);
  const budgets = Object.entries(finance.budgets || {})
    .filter(([, budget]) => budget && Number.isFinite(budget.cents))
    .map(([category, budget]) => [category, moneyCell(budget.cents)])
    .sort(byDate);
  return [
    {
      id: 'finance-transactions',
      label: 'Lançamentos',
      file: 'financas-lancamentos.csv',
      head: [
        'Data',
        'Tipo',
        'Descrição',
        'Categoria',
        'Conta',
        'Conta de destino',
        'Valor (R$)',
        'Juros incluídos (R$)',
        'Situação',
        'Pago ou recebido em',
        'Antecipado em',
      ],
      rows: transactions,
    },
    {
      id: 'finance-accounts',
      label: 'Contas e cartões',
      file: 'financas-contas-e-cartoes.csv',
      head: ['Nome', 'Tipo', 'Banco', 'Saldo inicial (R$)', 'Limite (R$)', 'Dia de fechamento', 'Dia de vencimento'],
      rows: accountRows,
    },
    {
      id: 'finance-goals',
      label: 'Objetivos',
      file: 'financas-objetivos.csv',
      head: ['Objetivo', 'Meta (R$)', 'Guardado (R$)', 'Prazo', 'Conta ligada'],
      rows: goals,
    },
    {
      id: 'finance-recurring',
      label: 'Contas fixas',
      file: 'financas-fixas.csv',
      head: ['Tipo', 'Descrição', 'Categoria', 'Conta', 'Valor (R$)', 'Dia', 'Desde', 'Até', 'Pausada'],
      rows: recurring,
    },
    {
      id: 'finance-budgets',
      label: 'Orçamentos',
      file: 'financas-orcamentos.csv',
      head: ['Categoria', 'Limite por mês (R$)'],
      rows: budgets,
    },
  ];
}

function cycleTables(state, getLabel) {
  const testLabel = (value) => CYCLE_TEST_RESULTS.find(([id]) => id === value)?.[1] || '';
  const labels = (category, values) =>
    Array.isArray(values) ? values.map((value) => getLabel(category, value)).join(', ') : '';
  const one = (category, value) => (value ? getLabel(category, value) : '');
  const periods = real(state.cycle)
    .map((period) => [period.start, period.end || ''])
    .sort(byDate);
  const days = Object.entries(state.cycleLog || {})
    .filter(([, log]) => log && typeof log === 'object' && !log.sample)
    .map(([day, log]) => [
      day,
      one('flow', log.flow),
      one('color', log.color),
      one('clots', log.clots),
      one('energy', log.energy),
      one('sleep', log.sleep),
      labels('pain', log.pain),
      labels('mood', log.mood),
      labels('digestion', log.digestion),
      labels('skin', log.skin),
      one('discharge', log.discharge),
      labels('social', log.social),
      testLabel(log.ovulationTestResult),
      testLabel(log.pregnancyTestResult),
      typeof log.medicationTaken === 'boolean' ? (log.medicationTaken ? 'Tomou' : 'Não tomou') : '',
      log.weightKg != null ? decimalCell(Number(log.weightKg)) : '',
      log.note || '',
    ])
    .sort(byDate);
  return [
    {
      id: 'cycle-periods',
      label: 'Períodos do ciclo',
      file: 'ciclo-periodos.csv',
      head: ['Início', 'Fim'],
      rows: periods,
    },
    {
      id: 'cycle-days',
      label: 'Registros do ciclo',
      file: 'ciclo-registros.csv',
      head: [
        'Data',
        'Fluxo',
        'Cor do sangramento',
        'Coágulos',
        'Energia',
        'Sono',
        'Dor e corpo',
        'Mente e sentimentos',
        'Digestão',
        'Pele e cabelo',
        'Corrimento',
        'Vida social',
        'Teste de ovulação',
        'Teste de gravidez',
        'Medicação',
        'Peso (kg)',
        'Anotação',
      ],
      rows: days,
    },
  ];
}

function bodyTables(state) {
  const water = real(state.water)
    .map((entry) => [localDay(entry.at), localTime(entry.at), String(entry.ml)])
    .sort((a, b) => `${a[0]} ${a[1]}`.localeCompare(`${b[0]} ${b[1]}`));
  const weight = real(state.weight)
    .map((entry) => [entry.date, decimalCell(Number(entry.kg))])
    .sort(byDate);
  const gym = real(state.gym?.logs)
    .map((log) => [log.date, log.name || '', log.minutes == null ? '' : String(log.minutes), log.notes || ''])
    .sort(byDate);
  return [
    { id: 'water', label: 'Água', file: 'agua.csv', head: ['Data', 'Hora', 'Quantidade (ml)'], rows: water },
    { id: 'weight', label: 'Peso', file: 'peso.csv', head: ['Data', 'Peso (kg)'], rows: weight },
    {
      id: 'gym',
      label: 'Treinos',
      file: 'treinos.csv',
      head: ['Data', 'Treino', 'Minutos', 'Anotações'],
      rows: gym,
    },
  ];
}

function dayTables(state) {
  const diary = real(state.diary)
    .map((entry) => [
      entry.date,
      entry.mood ? DIARY_MOODS.find(([value]) => value === entry.mood)?.[2] || '' : '',
      entry.text || '',
      yesNo(Boolean(entry.photo)),
    ])
    .sort(byDate);
  const checkins = real(state.checkins)
    .filter((entry) => !entry.dismissed && (entry.energy || entry.time))
    .map((entry) => [entry.date, ENERGY[entry.energy] || '', FREE_TIME[entry.time] || ''])
    .sort(byDate);
  return [
    { id: 'diary', label: 'Diário', file: 'diario.csv', head: ['Data', 'Humor', 'Texto', 'Tem foto'], rows: diary },
    {
      id: 'checkins',
      label: 'Check-ins da manhã',
      file: 'check-ins.csv',
      head: ['Data', 'Energia', 'Tempo livre'],
      rows: checkins,
    },
  ];
}

// getLabel(categoria, valor) devolve o nome que aparece no app para os sinais do Ciclo.
export function buildExportTables(state, { getLabel = (_category, value) => value } = {}) {
  return [
    taskTable(state),
    ...habitTables(state),
    ...financeTables(state),
    ...cycleTables(state, getLabel),
    ...bodyTables(state),
    ...dayTables(state),
  ];
}
