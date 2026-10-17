const PROFILE_ACCESS_ACTIONS = new Set([
  'toggle-timer', 'finish-timer',
  'discard-timer', 'arch-subject', 'del-subject', 'edit-session', 'del-session',
  'import-apply', 'wipe',
]);

export const PROFILE_ACCESS_FORMS = new Set([
  'subject', 'manual-session', 'dlg-session',
]);

export const PROFILE_ACCESS_CHANGES = new Set(['timer-subject', 'import']);

export function actionNeedsProfileSetup(action) {
  return PROFILE_ACCESS_ACTIONS.has(action);
}
