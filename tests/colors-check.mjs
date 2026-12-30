// Cor das categorias e banco das contas.
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';
import { BANKS, bankOf, cardBankOf, unsaidBank } from '../src/js/features/finance/banks.js';
import { renameCategory } from '../src/js/features/finance/categories.js';
import { CATEGORY_COLORS, categoryColor, setCategoryColor } from '../src/js/features/finance/colors.js';

const open = () => ({ settings: { prefs: {} }, finance: { tx: [], recurring: [], budgets: {} } });

test('sem escolha a categoria pega uma cor da paleta, e a subcategoria a da mãe', () => {
  const account = open();
  const color = categoryColor(account, 'Moradia');
  assert.ok(CATEGORY_COLORS.some(([value]) => value === color));
  assert.equal(categoryColor(account, 'Moradia > Luz'), color);
});

test('a cor escolhida vale, acompanha o nome novo e ignora texto que não é cor', () => {
  const account = open();
  setCategoryColor(account, 'Moradia', '#123456');
  setCategoryColor(account, 'Moradia', 'red;background:url(x)');
  assert.equal(categoryColor(account, 'Moradia'), '#123456');
  renameCategory(account, 'out', 'Moradia', 'Casa');
  assert.equal(categoryColor(account, 'Casa'), '#123456');
});

test('o banco é o escolhido ou o escrito no nome da conta', () => {
  assert.equal(bankOf({ name: 'Nubank PJ' }), 'nubank');
  assert.equal(bankOf({ name: 'Conta Itaú' }), 'itau');
  assert.equal(bankOf({ name: 'Mercado Pago' }), 'mercadopago');
  assert.equal(bankOf({ name: 'Nubank', bank: 'inter' }), 'inter');
  assert.equal(bankOf({ name: 'Carteira' }), '');
});

test('o cartão sem banco segue a conta que paga a fatura', () => {
  const finance = { accounts: [{ id: 'conta', name: 'Nubank PF' }] };
  assert.equal(cardBankOf(finance, { name: 'Roxinho', linkedAccountId: 'conta' }), 'nubank');
  assert.equal(cardBankOf(finance, { name: 'Itaú', linkedAccountId: 'conta' }), 'itau');
  assert.equal(cardBankOf(finance, { name: 'Roxinho' }), '');
});

test('todo banco tem o logo, e o nome só é dito quando falta', async () => {
  for (const bank of Object.keys(BANKS)) {
    const logo = await readFile(new URL(`../src/images/banks/${bank}.svg`, import.meta.url), 'utf8');
    assert.match(logo, /^<svg/, bank);
    assert.doesNotMatch(logo, /<script|<image|href="http/, bank);
  }
  assert.equal(unsaidBank({ name: 'Nubank PJ' }, 'nubank'), '');
  assert.equal(unsaidBank({ name: 'Conta do dia a dia' }, 'inter'), 'Inter');
  assert.equal(unsaidBank({ name: 'Conta do dia a dia' }, ''), '');
});
