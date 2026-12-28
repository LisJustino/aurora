// @ts-check
// Depois de juntar dois aparelhos, nada daqui pode apontar para o que o outro já apagou de vez.
import { returnUsedAccounts } from '../trash/restore.js';
import { withTrash } from '../trash/settle-trash.js';
import { accountIdsOf } from './kept-balance.js';

const USE_ACCOUNTS = ['tx', 'recurring', 'goals'];
const listOf = ({ finance }, name) => finance?.[name] || [];
const trashOf = ({ settings }) => settings?.prefs?.trash || [];
const inTrash = (account, name) =>
  trashOf(account)
    .flatMap(({ records }) => records || [])
    .flatMap(({ collection, value }) => (collection === `finance.${name}` ? [value] : []));
/** Os que valem e os que estão na lixeira: os dois continuam no banco. */
const storedOf = (account, name) => [...listOf(account, name), ...inTrash(account, name)];

const withoutFixed = ({ recId: _gone, ...tx }) => tx;

/** O que usa uma conta. @param {any} account @param {(account: any, name: string) => any[]} recordsOf */
const usersIn = (account, recordsOf) => USE_ACCOUNTS.flatMap((name) => recordsOf(account, name));

/** As contas de alguma versão que não estão mais em lugar nenhum. @returns {Map<string, any>} */
function missingAccounts(account, versions) {
  const known = versions.flatMap((version) => storedOf(version, 'accounts')).map((other) => [other.id, other]);
  const missing = new Map(known);
  for (const { id } of storedOf(account, 'accounts')) missing.delete(id);
  return missing;
}

function withAccountsFromTrash(account) {
  if (!account.finance || !trashOf(account).length) return account;
  const next = structuredClone(account);
  return returnUsedAccounts(next) ? next : account;
}

function withUsedAccounts(account, versions) {
  const used = new Set(usersIn(account, listOf).flatMap(accountIdsOf));
  const returning = [...missingAccounts(account, versions).values()].filter(({ id }) => used.has(id));
  if (!returning.length) return account;
  return { ...account, finance: { ...account.finance, accounts: [...listOf(account, 'accounts'), ...returning] } };
}

function withoutGoneTrash(account, versions) {
  const missing = missingAccounts(account, versions);
  // Enquanto a nuvem tem algo que usa a conta apagada, a linha dela continua lá.
  for (const id of usersIn(versions[0], storedOf).flatMap(accountIdsOf)) missing.delete(id);
  const gone = new Set(
    usersIn(account, inTrash).filter((record) => accountIdsOf(record).some((id) => missing.has(id))),
  );
  return gone.size ? withTrash(account, (record) => !gone.has(record.value) && record) : account;
}

function withoutGoneFixed(account, versions) {
  // Aqui também: a linha da conta fixa apagada continua lá enquanto a nuvem tem um lançamento dela.
  const fixedIds = new Set([
    ...storedOf(account, 'recurring').map(({ id }) => id),
    ...storedOf(versions[0], 'tx').map(({ recId }) => recId),
  ]);
  const loose = new Set(storedOf(account, 'tx').filter(({ recId }) => recId && !fixedIds.has(recId)));
  if (!loose.size) return account;
  const settle = (value) => (loose.has(value) ? withoutFixed(value) : value);
  const settled = { ...account, finance: { ...account.finance, tx: listOf(account, 'tx').map(settle) } };
  return trashOf(account).length
    ? withTrash(settled, (record) => ({ ...record, value: settle(record.value) }))
    : settled;
}

/**
 * A conta que algo ainda usa volta. O que está na lixeira daqui sai, se lá já saiu de vez junto com a conta. O
 * lançamento de uma conta fixa que não existe mais segue sem ela.
 * @param {any} account
 * @param {any[]} versions as que se juntaram, com a da nuvem primeiro
 * @returns {any} a mesma conta, se nada precisou mudar
 */
export const settleFinance = (account, versions) =>
  withoutGoneFixed(withoutGoneTrash(withUsedAccounts(withAccountsFromTrash(account), versions), versions), versions);
