// Lê linhas como os bancos escrevem e confere nome, categoria, banco e fatura.
import assert from 'node:assert/strict';
import {
  cleanStatementName, decodeStatement, isCardPayment, keywordCategory, pickStatementAccount, statementOrigin, statementPlaceKey,
} from '../src/js/features/finance/statement-read.js';
import { markStatementRepeats, parseStatement } from '../src/js/features/finance/statement.js';

for (const [raw, name] of [
  ['Compra no débito - PADARIA PAO QUENTE', 'Padaria Pao Quente'],
  ['Compra no débito via NuPay - iFood', 'iFood'],
  ['Transferência enviada pelo Pix - MARIA DA SILVA - •••.123.456-•• - NU PAGAMENTOS - IP (0260) Agência: 1 Conta: 123-4', 'Pix: Maria da Silva'],
  ['Transferência recebida pelo Pix - JOAO LIMA - •••.123.456-•• - ITAÚ', 'Pix: Joao Lima'],
  ['PIX TRANSF MARIA 05/12', 'Pix: Maria'],
  ['Pix - Enviado 05/12 14:20 Maria Souza', 'Pix: Maria Souza'],
  ['RSHOP-PADARIA X-05/12', 'Padaria X'],
  ['Compra com Cartão - 05/12 14:32 MERCADO BOM', 'Mercado Bom'],
  ['Pix enviado: "Cp :1234-MARIA LUZ"', 'Pix: Maria Luz'],
  ['Compra no debito: "No estabelecimento FARMACIA CENTRAL"', 'Farmacia Central'],
  ['COMPRA CARTAO DEB MC 05/12 POSTO SOL', 'Posto Sol'],
  ['Pagamento de boleto efetuado - ENEL', 'Enel'],
  ['PAG*JoseDaSilva', 'JoseDaSilva'],
  ['Compra no débito - UBER *TRIP', 'Uber Trip'],
  ['Pagamento de fatura', 'Pagamento de fatura'],
  ['Compras da casa', 'Compras da casa'],
  ['Conta de luz', 'Conta de luz'],
  ['Pago Maria', 'Pago Maria'],
  ['Pix', 'Pix'],
]) assert.equal(cleanStatementName(raw), name, raw);

const names = ['Alimentação', 'Alimentação > Mercado', 'Alimentação > Restaurante', 'Alimentação > Delivery', 'Transporte',
  'Transporte > Combustível', 'Moradia', 'Moradia > Contas da casa', 'Saúde > Medicamentos', 'Saúde', 'Assinaturas > Streaming', 'Compras', 'Outros'];
for (const [text, category] of [
  ['Mercado Bom', 'Alimentação > Mercado'], ['Supermercado Dia', 'Alimentação > Mercado'], ['Mercado Livre', 'Compras'],
  ['iFood', 'Alimentação > Delivery'], ['Uber *trip', 'Transporte'], ['Posto Sol', 'Transporte > Combustível'],
  ['Imposto de renda', ''], ['Enel', 'Moradia > Contas da casa'], ['Netflix.com', 'Assinaturas > Streaming'],
  ['Drogasil 1234', 'Saúde > Medicamentos'], ['Barbara Lima', ''], ['Mercado Pago', ''], ['Martim', ''],
]) assert.equal(keywordCategory(text, 'out', names), category, text);
assert.equal(keywordCategory('Uber', 'out', ['Outros']), '', 'sem a categoria criada, não inventa');

for (const text of ['Pagamento de fatura', 'PAGTO FATURA CARTAO', 'Pagamento cartão de crédito']) assert.ok(isCardPayment(text), text);
for (const text of ['Pagamento de boleto - ENEL', 'Compra no cartão', 'Pagamento cartão Padaria']) assert.ok(!isCardPayment(text), text);
assert.equal(statementPlaceKey('Drogasil 1234'), statementPlaceKey('DROGASIL 88'));

const latin = Uint8Array.from(Buffer.from('CARTÃO', 'latin1'));
assert.equal(decodeStatement(latin), 'CARTÃO');
assert.equal(decodeStatement(new TextEncoder().encode('CARTÃO')), 'CARTÃO');

const accounts = [{ id: 'a', bank: 'itau' }, { id: 'n', bank: 'nubank' }, { id: 'c', bank: 'nubank', type: 'credit' }];
const isCredit = (account) => account.type === 'credit';
const pick = (text) => pickStatementAccount(accounts, statementOrigin(text), isCredit).id;
assert.equal(pick('<BANKACCTFROM><BANKID>0260<ACCTID>1'), 'n');
assert.equal(pick('<FID>260\n<CREDITCARDMSGSRSV1>'), 'c');
assert.equal(pick('<BANKID>341</BANKID>'), 'a');
assert.equal(pick('data;valor'), 'a');

const ofx = parseStatement('<STMTTRN><DTPOSTED>20261029<TRNAMT>-1.234,56<MEMO>TOK&amp;STOK</STMTTRN><STMTTRN><DTPOSTED>20261029<TRNAMT>-1234.5<NAME>X</STMTTRN>', 'a.ofx');
assert.deepEqual(ofx.transactions.map((t) => [t.cents, t.desc]), [[-123456, 'TOK&STOK'], [-123450, 'X']]);

// A conta fixa lançada para o dia 5 e paga no dia 7 é a mesma; um gasto comum em outro dia, não.
const row = { accountId: 'a', type: 'out', cents: 90000, date: '2026-12-07', desc: 'Imobiliaria' };
const saved = { accountId: 'a', type: 'out', cents: 90000, date: '2026-12-05', desc: 'Aluguel', paid: true };
assert.deepEqual(markStatementRepeats([row], [{ ...saved, recId: 'r' }]), ['similar']);
assert.deepEqual(markStatementRepeats([row], [saved]), ['']);
console.log('statement-read-check: ok');
