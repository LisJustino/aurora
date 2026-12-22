// Exemplos do "+": aparecem no texto de fundo (trocando) e como chips que preenchem o campo.
// Só entram os exemplos das áreas que a pessoa usa.
const TASK_EXAMPLES = Object.freeze(['dentista amanhã 14h', 'ligar para a escola sexta']);
const FINANCE_EXAMPLES = Object.freeze(['café 12,50', 'salário +4.200']);
const WATER_EXAMPLES = Object.freeze(['água 500']);

export function captureExamples({ finances = false, water = false } = {}) {
  return [
    TASK_EXAMPLES[0],
    ...(finances ? [FINANCE_EXAMPLES[0]] : []),
    ...(water ? WATER_EXAMPLES : []),
    TASK_EXAMPLES[1],
    ...(finances ? [FINANCE_EXAMPLES[1]] : []),
  ];
}

// O que cada exemplo vira, para os cartões de exemplo do "+" mostrarem o tipo com ícone, na ordem do tipo.
const EXAMPLE_KINDS = Object.freeze({
  [TASK_EXAMPLES[0]]: { order: 0, label: 'Compromisso', icon: 'calendar' },
  [TASK_EXAMPLES[1]]: { order: 1, label: 'Tarefa', icon: 'check' },
  [FINANCE_EXAMPLES[0]]: { order: 2, label: 'Gasto', icon: 'arrowDown' },
  [FINANCE_EXAMPLES[1]]: { order: 3, label: 'Entrada', icon: 'arrowUp' },
  [WATER_EXAMPLES[0]]: { order: 4, label: 'Água', icon: 'droplet' },
});

const captureExampleKind = (example) => EXAMPLE_KINDS[example] || { order: 9, label: 'Exemplo', icon: 'sparkles' };

export const captureExampleCards = (examples) =>
  [...examples].map((example) => ({ example, ...captureExampleKind(example) })).sort((a, b) => a.order - b.order);

export const capturePlaceholder = (example) => `Tente: ${example}`;

const money = (cents) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100);

const parcels = ({ installments, cents }) =>
  installments > 1 ? ` em ${installments}x de ${money(Math.floor(cents / installments))}` : '';
const listLabels = (labels) =>
  labels.length > 1 ? `${labels.slice(0, -1).join(', ')} e ${labels.at(-1)}` : labels[0] || '';

function itemPhrase(info) {
  if (info.kind === 'water') return `${info.ml.toLocaleString('pt-BR')} mL de água hoje`;
  if (info.kind === 'cycle') return `${listLabels(info.labels)} no Ciclo de ${info.dateLabel}`;
  if (info.kind === 'finance') {
    const what = info.entryKind === 'in' ? 'uma entrada' : 'um gasto';
    return `${what} de ${money(info.cents)}${parcels(info)}${info.category ? ` em ${info.category}` : ''}${
      info.dateLabel ? `, com data de ${info.dateLabel}` : ''
    }`;
  }
  const at = info.time ? ` às ${info.time}` : '';
  if (info.repeat) return `uma tarefa que repete: ↻ ${info.repeat}. A primeira é ${info.dateLabel}${at}`;
  return `uma tarefa para ${info.dateLabel}${at}`;
}

/**
 * Frase da prévia: diz antes o que vai ser criado. Recebe um item de readCapture (app/capture-read.js),
 * { kind: 'many', items } quando a frase tem mais de uma coisa, ou { kind: 'empty' }.
 */
export function capturePreviewSentence(info) {
  if (!info || info.kind === 'empty') return 'Escreva e veja aqui o que vai ser criado.';
  if (info.kind === 'many')
    return `Vão entrar ${info.items.length} coisas: ${info.items
      .map((item, index) => `${index + 1}) ${itemPhrase(item)}`)
      .join('; ')}.`;
  if (info.kind === 'finance' && info.invalid) return 'Parece um gasto, mas falta o valor. Tente: café 12,50.';
  if (info.kind === 'water') return `Vai somar ${itemPhrase(info)}.`;
  if (info.kind === 'cycle')
    return `Vai marcar ${itemPhrase(info)}${info.note ? ', com o que você escreveu na anotação do dia' : ''}.`;
  if (info.kind === 'finance') return `Vai virar ${itemPhrase(info)}.${info.fromLast ? ' Como da última vez.' : ''}`;
  if (info.error) return info.error;
  if (!info.recognized) return 'Vai virar uma tarefa em Algum dia, sem data.';
  return `Vai virar ${itemPhrase(info)}.`;
}
