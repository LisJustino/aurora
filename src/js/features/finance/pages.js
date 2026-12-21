// Páginas de Finanças. Quatro abas numa fileira só; o que é detalhe abre em página própria, com o voltar no alto.
// Todas têm endereço (/financas?tela=extrato), para o Voltar do celular também funcionar.
export const FINANCE_TABS = [
  ['resumo', 'Resumo'],
  ['extrato', 'Extrato'],
  ['orcamento', 'Orçamento'],
  ['contas', 'Contas'],
];

// Página de detalhe: título e a aba de onde ela sai.
const DETAILS = new Map([
  ['gastos', ['Gastos do mês', 'resumo']],
  ['relatorios', ['Relatórios e previsão', 'resumo']],
  ['mei', ['MEI', 'resumo']],
  ['cartoes', ['Cartões', 'contas']],
  ['limites', ['Orçamento e limites', 'orcamento']],
  ['fixos', ['Fixos e parcelas', 'orcamento']],
  ['objetivos', ['Objetivos', 'orcamento']],
]);
export const FINANCE_DETAILS = [...DETAILS.keys()];
const TAB_NAMES = new Map(FINANCE_TABS);
const OLD_NAMES = { lancamentos: 'extrato', planejamento: 'orcamento', metas: 'objetivos', compromissos: 'fixos' };

export function financePage(value) {
  const id = OLD_NAMES[value] || value;
  return TAB_NAMES.has(id) || DETAILS.has(id) ? id : 'resumo';
}

export const financePageTitle = (page) => DETAILS.get(financePage(page))?.[0] || 'Finanças';

// Aba de origem de uma página de detalhe: [id, nome]. Nas abas, null.
export function financeParent(page) {
  const parent = DETAILS.get(financePage(page))?.[1];
  return parent ? [parent, TAB_NAMES.get(parent)] : null;
}

export const financePagePath = (page) => (financePage(page) === 'resumo' ? 'financas' : `financas?tela=${page}`);

// Relatórios que olham um período próprio não usam o mês escolhido no alto.
const MONTH_REPORTS = new Set(['resumo', 'categorias']);
export function financePageUsesMonth(page, report = 'resumo') {
  if (page === 'relatorios') return MONTH_REPORTS.has(report);
  return ['resumo', 'gastos', 'extrato', 'orcamento', 'limites'].includes(page);
}
