export const HABIT_PROOF_MAX_BYTES = 240 * 1024;
const HABIT_PROOF_MAX_DATA_URL_LENGTH = Math.ceil(HABIT_PROOF_MAX_BYTES / 3) * 4 + 'data:image/jpeg;base64,'.length;
const HABIT_PROOF_DATA_URL_PREFIX = 'data:image/jpeg;base64,';

export function isHabitProofPhoto(value) {
  if (
    typeof value !== 'string' ||
    value.length > HABIT_PROOF_MAX_DATA_URL_LENGTH ||
    !value.startsWith(HABIT_PROOF_DATA_URL_PREFIX)
  )
    return false;
  const payload = value.slice(HABIT_PROOF_DATA_URL_PREFIX.length);
  if (!payload.startsWith('/9j/') || payload.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(payload)) return false;
  const padding = payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0;
  return (payload.length / 4) * 3 - padding <= HABIT_PROOF_MAX_BYTES;
}
