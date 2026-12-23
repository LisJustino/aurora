// @ts-check
// O backup: a conta inteira num arquivo, no mesmo formato do app anterior, e a leitura dele de volta.
import { isPlainObject, validateFinanceReferences } from '../../core/data-integrity.js';
import { PARTS } from './records.js';
import { planRestore, RESTORE_AREAS } from './restore-plan.js';
import { containsRemovedStudyData } from './validation.js';

const LIMIT = 7 * 1024 * 1024;
const VERSION = 2;
const NOT_A_BACKUP = 'Esse arquivo não é um backup do aurora.';
/** O que é deste aparelho ou já foi visto não vai junto. */
const LEFT_OUT = ['releaseNotesSeen', 'releaseNotesSeenAt', 'trash'];
const LABELS = {
  tasks: 'tarefas',
  habits: 'hábitos',
  water: 'água',
  finance: 'finanças',
  cycle: 'períodos do Ciclo',
  cycleLog: 'dias do Ciclo',
  diary: 'Diário',
  checkins: 'check-ins',
  weight: 'peso',
  gym: 'treinos',
};

/** @param {any} account @param {Date} now */
export function buildBackup(account, now) {
  const { settings, tasks, ...parts } = account;
  const { profile, areas, theme, look, lists, cats, weightTracking, onboardingComplete, introSeen } = settings;
  const prefs = Object.fromEntries(Object.entries(settings.prefs).filter(([key]) => !LEFT_OUT.includes(key)));
  const { name, preferredName, ...about } = profile;
  return JSON.stringify(
    {
      app: 'aurora',
      version: VERSION,
      exportedAt: now.toISOString(),
      data: { profile: { name, preferredName }, tasks, areas, theme, weightTracking, onboardingComplete, introSeen },
      extras: { ...parts, themeFull: theme, look, lists, cats, prefs, about },
    },
    null,
    2,
  );
}

const objectOr = (value, fallback) => (isPlainObject(value) ? value : fallback);
const textOr = (value) => (typeof value === 'string' ? value.slice(0, 50) : '');

function readSettings(data, extras) {
  const { sex, weightKg, heightCm } = objectOr(extras.about, {});
  return {
    profile: {
      name: textOr(data.profile?.name),
      preferredName: textOr(data.profile?.preferredName) || textOr(data.profile?.name),
      sex: typeof sex === 'string' ? sex.slice(0, 8) : '',
      age: null,
      weightKg: weightKg >= 20 && weightKg <= 400 ? weightKg : null,
      heightCm: Number.isInteger(heightCm) && heightCm >= 80 && heightCm <= 250 ? heightCm : null,
    },
    areas: Object.fromEntries(Object.entries(objectOr(data.areas, {})).filter(([, isOn]) => typeof isOn === 'boolean')),
    look: objectOr(extras.look, {}),
    lists: (Array.isArray(extras.lists) ? extras.lists : []).filter((list) => typeof list?.name === 'string'),
    cats: objectOr(extras.cats, { out: [], in: [] }),
    prefs: { ...objectOr(extras.prefs, {}), trash: [] },
  };
}

/** Faltar uma parte não é erro: backup antigo não tem o Diário. @returns {{ parts: any } | { problem: string }} */
export function readBackup(text) {
  if (text.length > LIMIT) return { problem: 'O arquivo é grande demais. São até 7 MB.' };
  let file;
  try {
    file = JSON.parse(text);
  } catch {
    return { problem: NOT_A_BACKUP };
  }
  if (
    !isPlainObject(file) ||
    file.app !== 'aurora' ||
    ![1, VERSION].includes(file.version) ||
    !isPlainObject(file.data)
  )
    return { problem: NOT_A_BACKUP };
  const extras = objectOr(file.extras, {});
  if (containsRemovedStudyData(file.data, extras))
    return { problem: 'Esse backup tem dados de uma função que não existe mais.' };
  const source = { ...extras, tasks: file.data.tasks };
  const parts = {};
  for (const [part, isValid] of Object.entries(PARTS)) {
    if (source[part] === undefined || source[part] === null) continue;
    if (!isValid(source[part]))
      return { problem: `Há algo em ${LABELS[part]} que o aurora não reconhece. Nada mudou na sua conta.` };
    parts[part] = source[part];
  }
  // Lançamento de uma conta que não veio no arquivo não teria onde ficar.
  if (parts.finance) parts.finance = validateFinanceReferences(parts.finance).value;
  return { parts: { ...parts, settings: readSettings(file.data, extras) } };
}

const sizeOf = (value) =>
  Array.isArray(value)
    ? value.length
    : isPlainObject(value)
      ? Object.values(value).reduce((sum, inner) => sum + (Array.isArray(inner) ? inner.length : 1), 0)
      : 0;

/** O que o arquivo tem, para a pessoa ver antes de restaurar. */
export const backupContents = (parts) =>
  RESTORE_AREAS.map(({ id, label, slices }) => ({
    id,
    title: label,
    count: id === 'settings' ? 0 : slices.reduce((sum, slice) => sum + sizeOf(parts[slice]), 0),
  })).filter(({ id, count }) => id === 'settings' || count > 0);

/**
 * Junta o que falta ou troca pelo que está no arquivo. Muda a conta recebida.
 * @param {any} account @param {any} parts @param {{ areas: any[], mode: 'merge' | 'replace' }} options
 */
export function restoreBackup(account, parts, options) {
  /** @type {any} */
  const next = planRestore(account, parts, options);
  // O que é da conta e não do arquivo: a lixeira e o primeiro acesso já feito.
  if (next.settings)
    next.settings = {
      ...account.settings,
      ...next.settings,
      prefs: { ...next.settings.prefs, trash: account.settings.prefs.trash || [] },
      onboardingComplete: true,
      introSeen: true,
    };
  Object.assign(account, next);
}
