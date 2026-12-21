import { applyCycleGoal } from '../features/cycle/goal.js';
import { saveSlicesWithRollback, snapshotSlices } from './persistence.js';
import { S } from './state.js';

export const cycleGoal = () => S.settings?.prefs?.cycleGoal || { kind: 'track' };

export function persistCycleGoal(next, flashDay = '') {
  const snapshot = snapshotSlices(['settings', 'cycleLog']);
  const slices = applyCycleGoal(S, next, { flashDay });
  return saveSlicesWithRollback(slices, snapshot, false, 'objetivo do Ciclo');
}
