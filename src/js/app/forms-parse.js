export const num = (v) => Number(String(v).replace(',', '.'));

// Lê a prioridade escrita no lançamento rápido do Início e devolve o título sem a marca.
export function parseQuickPriority(text) {
  const match = String(text).match(/(^|\s)!(alta|baixa|normal)?(?=\s|$)/i);
  if (!match) return { title: String(text).trim(), priority: 'normal' };
  const word = (match[2] || 'alta').toLowerCase();
  const priority = word === 'alta' ? 'high' : word === 'baixa' ? 'low' : 'normal';
  return { title: String(text).replace(match[0], ' ').replace(/\s+/g, ' ').trim(), priority };
}
