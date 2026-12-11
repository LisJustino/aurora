// Restaurar um backup: escolher as áreas e se o backup troca o que existe ou só junta o que falta.
// Juntar nunca apaga nada: entra só o que não existe na conta (mesmo id, ou mesmo dia no Diário e no Ciclo).

export const RESTORE_AREAS = Object.freeze([
  Object.freeze({ id: 'tasks', label: 'Tarefas e listas', slices: Object.freeze(['tasks']) }),
  Object.freeze({ id: 'habits', label: 'Hábitos e água', slices: Object.freeze(['habits', 'water']) }),
  Object.freeze({ id: 'finance', label: 'Finanças', slices: Object.freeze(['finance']) }),
  Object.freeze({ id: 'cycle', label: 'Ciclo', slices: Object.freeze(['cycle', 'cycleLog']) }),
  Object.freeze({ id: 'diary', label: 'Diário e check-ins', slices: Object.freeze(['diary', 'checkins']) }),
  Object.freeze({ id: 'body', label: 'Treinos e peso', slices: Object.freeze(['gym', 'weight']) }),
  Object.freeze({ id: 'settings', label: 'Ajustes e perfil', slices: Object.freeze(['settings']) }),
]);

const isPlainObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
// Mesmo registro: mesmo id; sem id, mesmo dia (Diário, check-ins) ou mesmo nome (listas e categorias).
function recordKey(item) {
  if (!isPlainObject(item)) return JSON.stringify(item);
  if (item.id) return `id:${item.id}`;
  if (item.date) return `day:${item.date}`;
  if (item.name) return `name:${String(item.name).toLocaleLowerCase('pt-BR')}`;
  return JSON.stringify(item);
}

function mergeArray(current, incoming) {
  const seen = new Set(current.map(recordKey));
  return [...current, ...incoming.filter((item) => !seen.has(recordKey(item)))];
}

// Junta sem trocar nada do que existe: listas ganham os itens que faltam, objetos ganham as chaves que faltam.
export function mergeRestoreValue(current, incoming) {
  if (Array.isArray(current) && Array.isArray(incoming)) return mergeArray(current, incoming);
  if (isPlainObject(current) && isPlainObject(incoming)) {
    const result = { ...current };
    for (const [key, value] of Object.entries(incoming)) {
      if (!Object.hasOwn(current, key)) result[key] = value;
      else if (
        (Array.isArray(current[key]) && Array.isArray(value)) ||
        (isPlainObject(current[key]) && isPlainObject(value))
      )
        result[key] = mergeRestoreValue(current[key], value);
    }
    return result;
  }
  return current === undefined ? incoming : current;
}

// Áreas que o backup tem de fato (um backup antigo pode não trazer Diário e check-ins).
export function restoreAreasIn(parsed) {
  return RESTORE_AREAS.filter((area) => area.slices.some((slice) => parsed?.[slice] != null)).map((area) => area.id);
}

/**
 * Monta o estado novo de cada parte escolhida.
 * @returns {Record<string, unknown>} só as partes que mudam
 */
export function planRestore(current, parsed, { areas = restoreAreasIn(parsed), mode = 'merge' } = {}) {
  const next = {};
  for (const area of RESTORE_AREAS) {
    if (!areas.includes(area.id)) continue;
    for (const slice of area.slices) {
      const incoming = parsed?.[slice];
      if (incoming == null) continue;
      if (mode === 'replace') next[slice] = incoming;
      // Ajustes ao juntar: ficam os seus; entram só listas e categorias que faltam.
      else if (slice === 'settings')
        next.settings = {
          ...current.settings,
          lists: mergeArray(current.settings?.lists || [], incoming.lists || []),
          cats: mergeRestoreValue(current.settings?.cats || {}, incoming.cats || {}),
        };
      // Ciclo ao juntar: um dia que já tem registro fica como está.
      else if (slice === 'cycleLog') next.cycleLog = { ...incoming, ...current.cycleLog };
      else next[slice] = mergeRestoreValue(current[slice], incoming);
    }
  }
  return next;
}
