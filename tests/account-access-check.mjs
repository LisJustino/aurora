// O que falta para entrar na conta, dito em frase curta e apontando o campo.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  checkCode,
  checkEmail,
  checkNewPassword,
  checkPassword,
  passwordHint,
  readCode,
  returnPath,
} from '../src/js/features/account/access.js';

test('e-mail precisa parecer um e-mail', () => {
  for (const email of ['', 'marina', 'marina@', 'marina@exemplo', '@exemplo.com', 'ma rina@exemplo.com', 'a@b@c.com'])
    assert.deepEqual(checkEmail(email), { field: 'email', message: 'Confira o e-mail. Ex.: nome@exemplo.com' }, email);
  assert.equal(checkEmail(' marina+casa@exemplo.com.br '), null);
});

test('entrar com senha pede as duas coisas, uma de cada vez', () => {
  assert.equal(checkPassword({ email: '', password: '' }).field, 'email');
  assert.deepEqual(checkPassword({ email: 'marina@exemplo.com', password: '' }), {
    field: 'password',
    message: 'Falta a senha. Se preferir, entre com código.',
  });
  // Conta antiga pode ter senha curta: quem decide se ela serve é o servidor.
  assert.equal(checkPassword({ email: 'marina@exemplo.com', password: '123456' }), null);
});

test('o código aceita o jeito que ele vem colado do e-mail', () => {
  assert.equal(readCode('123 456'), '123456');
  assert.equal(readCode(' 12-34-56 78'), '123456');
  assert.equal(readCode('abc'), '');
  assert.deepEqual(checkCode('12345'), { field: 'code', message: 'O código tem 6 números.' });
  assert.equal(checkCode('012345'), null);
});

test('senha nova tem de 12 a 72 caracteres', () => {
  assert.equal(checkNewPassword('').message, 'Falta a senha.');
  assert.equal(checkNewPassword('cafe com').message, 'A senha precisa de 12 caracteres. Tem 8.');
  assert.equal(checkNewPassword('cafe com leite'), null);
  assert.equal(checkNewPassword('a'.repeat(72)), null);
  assert.equal(checkNewPassword('a'.repeat(73)).message, 'A senha pode ter até 72 caracteres.');
  // O servidor conta bytes, e letra com acento ocupa dois.
  assert.equal(checkNewPassword('é'.repeat(37)).message, 'A senha pode ter até 72 caracteres.');
});

test('a dica acompanha o que já foi digitado', () => {
  assert.equal(passwordHint(''), 'Use 12 caracteres ou mais. Uma frase curta funciona bem.');
  assert.equal(passwordHint('cafe com'), 'Faltam 4 caracteres.');
  assert.equal(passwordHint('cafe com le'), 'Falta 1 caractere.');
  assert.equal(passwordHint('cafe com lei'), 'Tamanho bom.');
});

test('depois de entrar, volta para a tela pedida, nunca para outro site', () => {
  assert.equal(returnPath('/financas?tela=contas'), '/financas?tela=contas');
  for (const path of [
    undefined,
    '',
    '/',
    '/entrar',
    '/entrar?codigo',
    '/nova-senha',
    '//outro.site',
    'https://outro.site',
    '/\\outro',
  ])
    assert.equal(returnPath(path), '/inicio', String(path));
});
