import { ACCOUNT_SLICES } from '../../../../shared/account-slices.mjs';

export { ACCOUNT_SLICES };

export function createAccountSnapshot(values, timestamps = {}) {
  return Object.fromEntries(ACCOUNT_SLICES.map((slice) => {
    if (!Object.hasOwn(values, slice)) throw new Error(`Fatia local ausente: ${slice}.`);
    return [slice, {
      v: values[slice],
      t: Number.isFinite(timestamps[slice]) ? timestamps[slice] : Date.now(),
    }];
  }));
}

export function readAccountSnapshot(snapshot, defaults) {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
    throw new Error('A conta retornou um estado incompatível.');
  }
  const values = {};
  for (const slice of ACCOUNT_SLICES) {
    const envelope = snapshot[slice];
    if (envelope === undefined) {
      values[slice] = defaults[slice];
      continue;
    }
    if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope)
      || !Object.hasOwn(envelope, 'v') || !Number.isFinite(envelope.t)) {
      throw new Error(`O estado remoto de ${slice} está em formato inválido.`);
    }
    values[slice] = envelope.v;
  }
  return values;
}
