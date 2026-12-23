// O que as telas de Finanças abrem e fazem. As folhas ficam em `sheets/`.
import { toggleDas, toggleMeiControl } from '../features/finance/mei.js';
import { openAccountSheet } from './sheets/account.js';
import { openEntrySheet } from './sheets/entry.js';
import { openFixedSheet } from './sheets/fixed.js';
import { openMoneyGoalSheet, openSaveSheet } from './sheets/goal-money.js';
import { openPaySheet } from './sheets/pay.js';
import { openSimulationSheet } from './sheets/simulation.js';

/** @param {import('./app.js').App} app */
export const createMoney = (app) => ({
  /** Conta ou entrada que ainda espera abre a folha do dia, que tem o botão de resolver. @param {string} id */
  openEntry(id) {
    const { tx, accounts } = app.account.finance;
    const entry = tx.find((other) => other.id === id);
    if (!entry) return;
    const isCard = accounts.some((account) => account.id === entry.accountId && account.type === 'credit');
    if (entry.paid === false && entry.type !== 'tr' && !isCard)
      app.openItem(`${entry.type === 'in' ? 'income' : 'bill'}:${id}`);
    else openEntrySheet(app, { id });
  },
  launch: (options) => openEntrySheet(app, options),
  account: (options) => openAccountSheet(app, options),
  goal: (id) => openMoneyGoalSheet(app, id),
  /** Objetivo ligado a uma conta cresce com transferência; o outro só anota. @param {string} id */
  save(id) {
    const goal = app.account.finance.goals.find((other) => other.id === id);
    if (goal.linkedAccountId) openEntrySheet(app, { type: 'tr', toAccountId: goal.linkedAccountId });
    else openSaveSheet(app, id);
  },
  fixed: (id) => openFixedSheet(app, id),
  pay: (cardId, cents) => openPaySheet(app, cardId, cents),
  simulate: (id, start) => openSimulationSheet(app, id, start),
  async copyCode(id) {
    const { payCode = '' } = app.account.finance.recurring.find((item) => item.id === id) || {};
    try {
      await navigator.clipboard.writeText(payCode);
      app.say('Código copiado');
    } catch {
      app.say('Não deu para copiar. Segure o código para copiar.');
    }
  },
  das(month) {
    app.change((account) => toggleDas(account, month, app.today));
    app.draw();
  },
  meiControl(key) {
    app.change((account) => toggleMeiControl(account, key));
    app.draw();
  },
});
