import assert from 'node:assert/strict';
import test from 'node:test';
import { leaveQuestion, savedMessage, saveNotice } from '../src/js/app/save-status.js';

const calm = { online: true, waiting: 0, saving: false, failure: null };
const textOf = (status) => saveNotice({ ...calm, ...status })?.text;

test('tudo certo não mostra barra, nem enquanto grava normalmente', () => {
  assert.equal(saveNotice(calm), null);
  assert.equal(saveNotice({ ...calm, waiting: 1, saving: true }), null);
});

test('sem internet diz quantas mudanças esperam', () => {
  assert.equal(textOf({ online: false }), 'Sem internet. O que você mudar é salvo quando ela voltar.');
  assert.equal(
    textOf({ online: false, waiting: 1, isKept: true }),
    'Sem internet. 1 mudança por salvar. Fica guardado neste aparelho.',
  );
  assert.equal(textOf({ online: false, waiting: 1 }), 'Sem internet. 1 mudança por salvar. Não feche o aurora.');
  assert.equal(
    textOf({ online: false, waiting: 3, failure: new Error() }),
    'Sem internet. 3 mudanças por salvar. Não feche o aurora.',
  );
});

test('erro ao gravar oferece tentar de novo, e a barra muda enquanto tenta', () => {
  const failed = { ...calm, waiting: 2, failure: new Error() };
  assert.deepEqual(saveNotice(failed), {
    icon: 'exclamation-circle',
    text: '2 mudanças sem salvar. Não feche o aurora.',
    retry: true,
  });
  assert.equal(textOf({ ...failed, saving: true }), 'Salvando…');
  assert.equal(saveNotice({ ...failed, waiting: 0 }), null);
});

test('o aviso de salvo e a pergunta de sair concordam com a quantidade', () => {
  assert.deepEqual([0, 1, 2].map(savedMessage), ['Tudo salvo', '1 mudança salva', '2 mudanças salvas']);
  assert.equal(leaveQuestion(1).title, 'Falta salvar 1 mudança');
  assert.equal(leaveQuestion(2).title, 'Faltam salvar 2 mudanças');
  assert.match(leaveQuestion(1).text, /^Ela está só neste aparelho/);
});
