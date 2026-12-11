// Muda o dia de uma tarefa com "Desfazer". Usado pelo menu da tarefa e por arrastar até um dia da semana.
import { saveSlicesWithRollback, snapshotSlices } from './persistence.js';
import { S, showToast as toast } from './state.js';

const findTask = (id) => S.tasks.find((task) => task.id === id);

export function rescheduleTask(id, targetDate, label) {
  const task = findTask(id);
  if (!task || task.done) return false;
  const previousDate = task.dueDate || null;
  if (previousDate === (targetDate || null)) return false;
  const snapshot = snapshotSlices(['tasks']);
  if (targetDate) task.dueDate = targetDate;
  else delete task.dueDate;
  if (!saveSlicesWithRollback(['tasks'], snapshot, true, 'o reagendamento da tarefa')) return false;
  toast(label, 'action', () => {
    const currentTask = findTask(task.id);
    if (!currentTask || (currentTask.dueDate || null) !== (targetDate || null)) {
      toast('A tarefa mudou depois do reagendamento; as alterações atuais foram preservadas.', 'warning');
      return;
    }
    const current = snapshotSlices(['tasks']);
    if (previousDate) currentTask.dueDate = previousDate;
    else delete currentTask.dueDate;
    saveSlicesWithRollback(['tasks'], current, true, 'a restauração da tarefa');
  });
  return true;
}
