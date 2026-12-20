import history from '../data/release-history.json' with { type: 'json' };

const deepFreeze = (value) => {
  if (value && typeof value === 'object') Object.values(value).forEach(deepFreeze);
  return Object.freeze(value);
};

export const RELEASE_HISTORY = deepFreeze(history);
