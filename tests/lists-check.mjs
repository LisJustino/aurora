// Regras das listas: nome, itens colados de uma vez, ordem e o que vai para a lixeira.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  duplicateList,
  itemCount,
  sendListItem,
  setItemCount,
  addList,
  addListItems,
  LIST_LIMITS,
  LIST_STARTERS,
  listNameProblem,
  listsOf,
  moveListItem,
  removeList,
  removeListItem,
  renameList,
  renameListItem,
  setListIcon,
  setListItemDate,
  setListItemIcon,
  toggleListItem,
} from '../src/js/features/planning/lists.js';

const now = new Date(2026, 11, 22, 15, 30);
function open(...items) {
  const account = { tasks: [], settings: { lists: [], prefs: { trash: [] } } };
  const { id } = addList(account, 'mercado');
  if (items.length) addListItems(account, id, items.join('\n'), now);
  const titles = () => listsOf(account)[0].items.map((item) => item.title);
  return { account, id, titles, item: (index) => listsOf(account)[0].items[index].id };
}

test('uma linha é um item, sem marcador nem número, com a primeira letra maiúscula', () => {
  const { account, id, titles } = open();
  assert.equal(addListItems(account, id, ' - café\r\n2. frutas\n\n•  pão  de queijo ', now), 3);
  assert.deepEqual(titles(), ['Café', 'Frutas', 'Pão de queijo']);
  assert.equal(addListItems(account, id, '  \n ', now), 0);
  // Número que é do item continua nele.
  addListItems(account, id, '2 litros de leite', now);
  assert.equal(titles().at(-1), '2 litros de leite');
});

test('colar uma lista enorme respeita os limites do banco', () => {
  const { account, id, titles } = open();
  const lines = Array.from({ length: 140 }, (_, index) => `Livro ${index} ${'x'.repeat(200)}`);
  assert.equal(addListItems(account, id, lines.join('\n'), now), 100);
  assert.equal(titles()[0].length, 120);
});

test('o nome cabe no banco e não se repete', () => {
  const { account, id } = open();
  assert.equal(listNameProblem(account, '   '), 'A lista precisa de um nome.');
  assert.equal(listNameProblem(account, 'x'.repeat(31)), 'O nome cabe em 30 letras.');
  assert.equal(listNameProblem(account, 'x'.repeat(30)), '');
  assert.equal(listNameProblem(account, ' MERCADO '), 'Você já tem a lista Mercado.');
  assert.equal(listNameProblem(account, 'mercado', id), '', 'a própria lista pode mudar maiúscula e minúscula');
  renameList(account, id, '  Mercado   do mês ');
  assert.equal(listsOf(account)[0].name, 'Mercado do mês');
  account.settings.lists = Array.from({ length: 60 }, (_, index) => ({ id: `${index}`, name: `L${index}` }));
  assert.equal(listNameProblem(account, 'Mais uma'), 'São até 60 listas.');
  assert.equal(listNameProblem(account, 'Outra', '5'), '', 'renomear não conta como nova');
});

test('marcar, desmarcar e contar', () => {
  const { account, item } = open('Arroz', 'Café');
  toggleListItem(account, item(1), now);
  assert.equal(listsOf(account)[0].done, 1);
  assert.equal(account.tasks[1].doneAt, now.toISOString());
  toggleListItem(account, item(1), now);
  assert.equal(listsOf(account)[0].done, 0);
  assert.equal('doneAt' in account.tasks[1], false);
});

test('mudar a ordem vale para os dois lados, e item novo entra no fim', () => {
  const { account, id, titles, item } = open('Arroz', 'Café', 'Leite');
  moveListItem(account, id, item(2), 0);
  assert.deepEqual(titles(), ['Leite', 'Arroz', 'Café']);
  moveListItem(account, id, item(0), 1);
  assert.deepEqual(titles(), ['Arroz', 'Leite', 'Café']);
  addListItems(account, id, 'Ovos', now);
  assert.deepEqual(titles(), ['Arroz', 'Leite', 'Café', 'Ovos']);
});

test('nome de item em branco volta ao que era; tirar manda para a lixeira', () => {
  const { account, titles, item } = open('Arroz', 'Café');
  renameListItem(account, item(0), '  arroz   integral ');
  renameListItem(account, item(1), ' ');
  assert.deepEqual(titles(), ['arroz integral', 'Café']);
  removeListItem(account, item(0), now);
  assert.deepEqual(titles(), ['Café']);
  assert.equal(account.settings.prefs.trash[0].label, 'Item de lista: arroz integral');
});

test('as sugestões da tela vazia são nomes que valem', () => {
  const account = { tasks: [], settings: { lists: [], prefs: {} } };
  for (const [name, items] of Object.entries(LIST_STARTERS)) {
    assert.equal(listNameProblem(account, name), '');
    addListItems(account, addList(account, name).id, items.join('\n'), now);
  }
  assert.deepEqual(
    listsOf(account).map(({ name, items }) => [name, items.length]),
    [
      ['Mercado', 5],
      ['Viagem', 3],
      ['Livros', 0],
      ['Presentes', 0],
      ['Farmácia', 3],
      ['Casa', 3],
    ],
  );
});

test('o ícone fica com a lista, ignora nome desconhecido e sai quando ela é apagada', () => {
  const { account, id } = open('Arroz');
  const iconOf = () => listsOf(account)[0].icon;
  assert.equal(iconOf(), undefined);
  setListIcon(account, id, 'basket');
  renameList(account, id, 'Feira');
  assert.equal(iconOf(), 'basket');
  setListIcon(account, id, 'foguete');
  assert.equal(iconOf(), undefined);
  setListIcon(account, id, 'gift');
  removeList(account, id, now);
  assert.deepEqual(account.settings.prefs.listIcons, {});
});

test('o item guarda dia e ícone, e dia que não existe não entra', () => {
  const { account, item } = open('Café');
  const first = () => listsOf(account)[0].items[0];
  setListItemDate(account, item(0), '2027-01-05');
  setListItemDate(account, item(0), '2027-02-30');
  setListItemIcon(account, item(0), 'basket');
  assert.deepEqual([first().date, first().icon], ['2027-01-05', 'basket']);
  setListItemDate(account, item(0), '');
  setListItemIcon(account, item(0), '');
  assert.deepEqual(Object.keys(first()), ['id', 'title', 'done']);
});

test('duplicar traz os itens por marcar, com ícone e sem o dia, num nome livre', () => {
  const { account, id, item } = open('Arroz', 'Café');
  setListIcon(account, id, 'basket');
  setListItemIcon(account, item(1), 'cup-hot');
  setListItemDate(account, item(1), '2026-12-24');
  toggleListItem(account, item(0), now);
  const copyId = duplicateList(account, id, now);
  const copy = listsOf(account).find((list) => list.id === copyId);
  assert.deepEqual([copy.name, copy.icon, copy.done], ['Mercado 2', 'basket', 0]);
  assert.deepEqual(
    copy.items.map(({ title, icon, date }) => [title, icon, date]),
    [
      ['Arroz', undefined, undefined],
      ['Café', 'cup-hot', undefined],
    ],
  );
  duplicateList(account, copy.id, now);
  assert.equal(listsOf(account)[2].name, 'Mercado 3');
  assert.equal(listsOf(account)[0].done, 1, 'a de antes não muda');
});

test('levar um item para outra lista põe ele no fim dela', () => {
  const { account, item } = open('Arroz', 'Café');
  const other = addList(account, 'viagem');
  addListItems(account, other.id, 'Mala', now);
  sendListItem(account, item(0), other.id);
  assert.deepEqual(
    listsOf(account).map(({ items }) => items.map(({ title }) => title)),
    [['Café'], ['Mala', 'Arroz']],
  );
});

test('a quantidade fica no nome, troca sem repetir e some no um', () => {
  const { account, titles } = open('Ovos');
  const [{ id }] = listsOf(account)[0].items;
  assert.equal(itemCount('Ovos'), 1);
  setItemCount(account, id, 12);
  assert.deepEqual([titles(), itemCount('Ovos x12')], [['Ovos x12'], 12]);
  setItemCount(account, id, 6);
  assert.deepEqual(titles(), ['Ovos x6']);
  setItemCount(account, id, 1);
  assert.deepEqual(titles(), ['Ovos']);
  renameListItem(account, id, 'a'.repeat(LIST_LIMITS.item));
  setItemCount(account, id, 10);
  assert.equal(titles()[0].length, LIST_LIMITS.item);
});
