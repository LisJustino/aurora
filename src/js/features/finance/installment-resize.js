import { addMonths } from '../../utils/dates.js';

const SUFFIX = /\s*\((\d+)\/(\d+)\)\s*$/;

/**
 * Muda o total de parcelas de uma série: acrescenta parcelas no fim ou tira as últimas ainda em aberto.
 * Devolve { tx, error }: a nova lista de lançamentos, ou a mensagem do que impede a mudança.
 */
export function resizeInstallments(tx, groupId, newTotal, { isPaid, isCredit, newId }) {
  if (!Number.isInteger(newTotal) || newTotal < 2 || newTotal > 60) {
    return { tx, error: 'Informe um total entre 2 e 60 parcelas.' };
  }
  const members = tx
    .filter((item) => item.groupId === groupId)
    .map((item) => ({ item, match: SUFFIX.exec(item.desc || '') }));
  if (!members.length || members.some(({ match }) => !match)) {
    return { tx, error: 'Não deu para identificar a numeração das parcelas desta série.' };
  }
  members.forEach((member) => {
    member.number = Number(member.match[1]);
  });
  members.sort((a, b) => a.number - b.number);
  const last = members[members.length - 1];
  const oldTotal = Math.max(last.number, ...members.map(({ match }) => Number(match[2])));
  if (newTotal === oldTotal) return { tx, error: null };
  if (newTotal < members[0].number) {
    return { tx, error: 'O total não pode ser menor que o número das parcelas já lançadas.' };
  }
  const removing = members.filter(({ number }) => number > newTotal);
  if (removing.some(({ item }) => isPaid(item))) {
    return {
      tx,
      error: 'Há parcelas pagas depois do novo total. Marque-as como não pagas ou exclua-as antes de diminuir.',
    };
  }
  const removedIds = new Set(removing.map(({ item }) => item.id));
  const next = tx.filter((item) => !removedIds.has(item.id));
  const keep = members.filter(({ number }) => number <= newTotal);
  for (let number = last.number + 1; number <= newTotal; number++) {
    const copy = {
      ...last.item,
      id: newId(),
      date: addMonths(last.item.date, number - last.number),
      paid: isCredit(last.item),
      createdAt: Date.now() + number,
    };
    delete copy.settledDate;
    delete copy.anticipatedDate;
    delete copy.back;
    if (copy.interestCents !== undefined) copy.interestCents = 0;
    next.push(copy);
    keep.push({ item: copy, number });
  }
  keep.forEach(({ item, number }) => {
    item.desc = `${(item.desc || '').replace(SUFFIX, '')} (${number}/${newTotal})`;
  });
  return { tx: next, error: null };
}

/**
 * Muda o número da parcela atual: renumera a série inteira em volta dela
 * (as outras seguem a ordem por data). Mantém o total.
 */
export function renumberInstallments(tx, groupId, txId, newNumber) {
  const members = tx
    .filter((item) => item.groupId === groupId)
    .map((item) => ({ item, match: SUFFIX.exec(item.desc || '') }));
  if (!members.length || members.some(({ match }) => !match)) {
    return { tx, error: 'Não deu para identificar a numeração das parcelas desta série.' };
  }
  members.sort((a, b) => (a.item.date < b.item.date ? -1 : a.item.date > b.item.date ? 1 : 0));
  const index = members.findIndex(({ item }) => item.id === txId);
  if (index < 0) return { tx, error: null };
  const total = Number(members[index].match[2]);
  const current = Number(members[index].match[1]);
  if (!Number.isInteger(newNumber) || newNumber < 1) return { tx, error: 'Informe o número da parcela atual.' };
  if (newNumber === current) return { tx, error: null };
  const first = newNumber - index;
  const last = first + members.length - 1;
  if (first < 1) {
    return { tx, error: `Com essa numeração, a série começaria na parcela ${first}. Use um número maior.` };
  }
  if (last > total) {
    return {
      tx,
      error: `Com essa numeração, a série iria até a parcela ${last}, mas o total é ${total}. Exclua a última parcela ou aumente o total.`,
    };
  }
  members.forEach(({ item }, i) => {
    item.desc = `${(item.desc || '').replace(SUFFIX, '')} (${first + i}/${total})`;
  });
  return { tx, error: null };
}
