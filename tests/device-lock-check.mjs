import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDeviceLock } from '../src/js/services/device-lock.js';

const memory = () => {
  const items = new Map();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
    removeItem: (key) => items.delete(key),
  };
};

test('a trava guarda a chave do aparelho e pede a mesma para abrir', async () => {
  let asked;
  const credentials = {
    create: async () => ({ rawId: new Uint8Array([1, 2, 3]).buffer }),
    get: async ({ publicKey }) => (asked = publicKey),
  };
  const storage = memory();
  const lock = createDeviceLock('ana', storage, credentials);
  assert.equal(lock.isOn(), false);

  await lock.turnOn('ana@exemplo.com');
  assert.equal(lock.isOn(), true);
  assert.equal(createDeviceLock('bia', storage, credentials).isOn(), false);

  await lock.unlock();
  assert.deepEqual([...asked.allowCredentials[0].id], [1, 2, 3]);
  assert.equal(asked.userVerification, 'required');

  lock.turnOff();
  assert.equal(lock.isOn(), false);
});

test('quando o aparelho não confirma, a trava continua', async () => {
  const credentials = {
    create: async () => ({ rawId: new Uint8Array([1]).buffer }),
    get: async () => null,
  };
  const lock = createDeviceLock('ana', memory(), credentials);
  await lock.turnOn('ana@exemplo.com');
  await assert.rejects(lock.unlock());
  assert.equal(lock.isOn(), true);
});
