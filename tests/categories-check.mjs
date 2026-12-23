import assert from 'node:assert/strict';
import { sampleAccount } from '../src/js/app/sample-account.js';
import { areasOf, setArea } from '../src/js/features/account/areas.js';
import { readWeight } from '../src/js/features/account/about.js';
import { choiceCount, textSizeOf, toggleChoice } from '../src/js/features/account/look.js';
import { isAreaOn } from '../src/js/features/cycle/access.js';
import { addCategory, removeCategory, renameCategory } from '../src/js/features/finance/categories.js';
import { categoryNames } from '../src/js/features/finance/entry.js';

const { account } = sampleAccount('2026-12-23');
assert.equal(addCategory(account, 'out', '  Pets '), true);
assert.equal(addCategory(account, 'out', 'pets'), false);
assert.equal(categoryNames(account.settings, 'out').at(-1), 'Pets');

// O nome novo vale também no que já foi lançado e no limite.
account.finance.tx.push({ id: 'z', type: 'out', category: 'Alimentação > Feira', cents: 1, date: '2026-12-01' });
assert.equal(renameCategory(account, 'out', 'Alimentação', 'Comida'), true);
assert.equal(account.finance.tx.find(({ id }) => id === 'mercado').category, 'Comida');
assert.equal(account.finance.tx.find(({ id }) => id === 'z').category, 'Comida > Feira');
assert.deepEqual(account.finance.budgets.Comida, { cents: 90000 });
assert.ok(!account.finance.budgets['Alimentação']);
assert.equal(renameCategory(account, 'out', 'Comida', 'Moradia'), false);

removeCategory(account, 'out', 'Comida');
assert.ok(!categoryNames(account.settings, 'out').includes('Comida'));
assert.equal(account.finance.tx.find(({ id }) => id === 'mercado').category, 'Comida');

// O Ciclo some para "Homem" até a própria pessoa ligar.
const { settings } = account;
settings.profile.sex = 'm';
assert.equal(isAreaOn(settings.areas, 'cycle', settings.profile), false);
setArea(account, 'cycle', true);
assert.equal(isAreaOn(settings.areas, 'cycle', settings.profile), true);
assert.equal(areasOf(settings).find(({ id }) => id === 'diary').isOn, true, 'o Diário já aparecia');
setArea(account, 'diary', false);
assert.equal(isAreaOn(settings.areas, 'diary', settings.profile), false);

assert.equal(choiceCount(settings), 0);
toggleChoice(account, 'vibrationEnabled');
toggleChoice(account, 'contrast');
assert.deepEqual([settings.prefs.vibrationEnabled, settings.look.contrast, choiceCount(settings)], [false, true, 2]);
assert.equal(textSizeOf({ textScale: 1.25 }), 1.2);
assert.deepEqual(['62,5 kg', '', '9', 'abc'].map(readWeight), [62.5, null, undefined, undefined]);
console.log('Categorias, áreas e leitura: mudam sem perder o que já existia.');
