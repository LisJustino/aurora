import assert from 'node:assert/strict';
import { decryptBackup, encryptBackup, isEncryptedBackup } from '../src/js/features/backup/encrypted-backup.js';

const json = JSON.stringify({ app: 'aurora', version: 2, data: { tasks: [{ id: 'a', title: 'Dentista' }] } });
const locked = await encryptBackup(json, 'senha boa 123');
assert.equal(isEncryptedBackup(locked), true);
assert.equal(isEncryptedBackup(json), false);
assert.equal(locked.includes('Dentista'), false);
assert.equal(await decryptBackup(locked, 'senha boa 123'), json);
await assert.rejects(decryptBackup(locked, 'senha errada'), /Senha errada/);
await assert.rejects(encryptBackup(json, 'curta'), /8 caracteres/);
console.log('encrypted-backup: ok');
