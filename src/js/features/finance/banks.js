// @ts-check
// Os bancos que dá para escolher numa conta ou num cartão, cada um com a cor dele e a letra que se lê sobre ela.
export const BANKS = Object.freeze({
  nubank: { name: 'Nubank', color: '#820ad1', ink: '#fff' },
  itau: { name: 'Itaú', color: '#c85a00', ink: '#fff' },
  bradesco: { name: 'Bradesco', color: '#cc092f', ink: '#fff' },
  santander: { name: 'Santander', color: '#c40000', ink: '#fff' },
  bb: { name: 'Banco do Brasil', color: '#f9dd16', ink: '#14205c' },
  caixa: { name: 'Caixa', color: '#005ca9', ink: '#fff' },
  inter: { name: 'Inter', color: '#c75a00', ink: '#fff' },
  mercadopago: { name: 'Mercado Pago', color: '#00a6e0', ink: '#06283d' },
  picpay: { name: 'PicPay', color: '#11813f', ink: '#fff' },
  c6: { name: 'C6 Bank', color: '#242424', ink: '#fff' },
});

const plain = (text) =>
  String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f\s]/g, '')
    .toLowerCase();

/** O banco escolhido ou, sem escolha, o que o nome da conta diz. */
export function bankOf({ bank, name }) {
  if (BANKS[bank]) return bank;
  const written = plain(name);
  return Object.keys(BANKS).find((key) => key !== 'bb' && written.includes(plain(BANKS[key].name))) || '';
}

/** O nome do banco, quando o nome da conta não diz qual é. */
export function unsaidBank({ name }, bank) {
  return BANKS[bank] && bankOf({ bank: '', name }) !== bank ? BANKS[bank].name : '';
}

/** O cartão sem banco fica com o da conta que paga a fatura. */
export function cardBankOf({ accounts }, card) {
  const payer = accounts.find(({ id }) => id === card.linkedAccountId);
  return bankOf(card) || (payer ? bankOf(payer) : '');
}
