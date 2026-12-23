import assert from 'node:assert/strict';
import { sampleAccount } from '../src/js/app/sample-account.js';
import { backupContents, buildBackup, readBackup, restoreBackup } from '../src/js/features/backup/backup-file.js';
import { decryptBackup, encryptBackup } from '../src/js/features/backup/encrypted-backup.js';

const TODAY = '2026-12-23';
const NOW = new Date(`${TODAY}T10:00:00`);
const { account } = sampleAccount(TODAY, { withPast: true });
const areas = ['tasks', 'habits', 'finance', 'cycle', 'diary', 'settings'];
const text = buildBackup(account, NOW);
const { parts } = readBackup(text);

// Trocar tudo pelo próprio backup deixa a conta igual.
const same = structuredClone(account);
restoreBackup(same, parts, { areas, mode: 'replace' });
for (const part of ['tasks', 'habits', 'water', 'finance', 'cycle', 'cycleLog', 'diary'])
  assert.deepEqual(same[part], JSON.parse(JSON.stringify(account[part])), part);
assert.equal(same.settings.prefs.annualPlans['2026'].goals.length, 3);

// Juntar traz de volta só o que falta e não muda o que a pessoa já tem.
const changed = structuredClone(account);
changed.tasks = changed.tasks.filter(({ id }) => id !== 'casa');
changed.tasks.find(({ id }) => id === 'presente').title = 'Comprar flores';
changed.settings.profile.preferredName = 'Mari';
restoreBackup(changed, parts, { areas, mode: 'merge' });
assert.equal(changed.tasks.length, account.tasks.length);
assert.equal(changed.tasks.find(({ id }) => id === 'presente').title, 'Comprar flores');
assert.equal(changed.settings.profile.preferredName, 'Mari');

// A lixeira é da conta: não vai no arquivo nem some ao trocar.
const withTrash = structuredClone(account);
withTrash.settings.prefs.trash = [{ id: 'x', label: 'Tarefa: Antiga', deletedAt: NOW.getTime(), records: [] }];
assert.ok(!buildBackup(withTrash, NOW).includes('Antiga'));
restoreBackup(withTrash, parts, { areas: ['settings'], mode: 'replace' });
assert.equal(withTrash.settings.prefs.trash.length, 1);

// Só entra a parte escolhida.
const onlyDiary = structuredClone({ ...account, diary: [], tasks: [] });
restoreBackup(onlyDiary, parts, { areas: ['diary'], mode: 'merge' });
assert.deepEqual([onlyDiary.diary.length, onlyDiary.tasks.length], [2, 0]);

assert.deepEqual(
  backupContents(parts).find(({ id }) => id === 'diary'),
  { id: 'diary', title: 'Diário e check-ins', count: 2 },
);

for (const wrong of ['', 'oi', '[]', '{"app":"outro"}', JSON.stringify({ app: 'aurora', version: 9, data: {} })])
  assert.ok(readBackup(wrong).problem, wrong);
const broken = JSON.parse(text);
broken.extras.finance.tx[0].cents = 'dez';
assert.match(readBackup(JSON.stringify(broken)).problem, /finanças/);
const orphan = JSON.parse(text);
orphan.extras.finance.accounts = [];
assert.equal(readBackup(JSON.stringify(orphan)).parts.finance.tx.length, 0, 'lançamento sem a conta dele não entra');

const locked = await encryptBackup(text, 'senha boa 1');
assert.ok(!locked.includes('Marina'));
assert.equal(await decryptBackup(locked, 'senha boa 1'), text);
await assert.rejects(decryptBackup(locked, 'outra senha'));
console.log('Backup: ida e volta igual, juntar não muda o que existe e arquivo estranho não entra.');
