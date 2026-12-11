import assert from "node:assert/strict";
import { RelationalAccountStore } from "../src/js/data/relational-account-store.js";

// Anotação do dia, desafio com fim e dias sem vão para a nuvem e voltam ao recarregar o app.
const userId = "c8f73ed5-b6d6-4f4a-9c4a-93cbcb7477ac";
const writes = [];
const client = {
  async rpc(name, args) {
    writes.push({ name, args });
    return {
      data: args.p_changes.map(({ table, rows }) => ({
        table,
        rows: rows.map((row) => ({
          id:
            table === "profiles" || table === "user_settings"
              ? `stored-${table}`
              : row.id,
          user_id: row.user_id,
          updated_at: "2026-12-11T12:00:00.000Z",
        })),
      })),
      error: null,
    };
  },
};
const habit = {
  id: "habit-read",
  name: "Ler",
  days: [0, 1, 2, 3, 4, 5, 6],
  completions: ["2026-12-10"],
  status: "active",
  notes: [{ day: "2026-12-10", text: "Dez páginas antes de dormir" }],
  challenge: { days: 21, start: "2026-12-01" },
};
const avoid = {
  id: "habit-sugar",
  name: "Sem doce",
  days: [0, 1, 2, 3, 4, 5, 6],
  completions: [],
  status: "active",
  kind: "avoid",
  slips: ["2026-12-05"],
};
const state = {
  settings: {
    profile: { name: "Pessoa" },
    areas: { habits: true },
    lists: [],
    cats: { out: [], in: [] },
    prefs: {},
  },
  tasks: [],
  habits: [habit, avoid],
  finance: { accounts: [], tx: [], budgets: {}, goals: [], recurring: [] },
  cycle: [],
  cycleLog: {},
  weight: [],
};
await new RelationalAccountStore(client, userId).save(state);
const changeByTable = new Map(
  writes[0].args.p_changes.map((change) => [change.table, change.rows]),
);
const extras = changeByTable.get("user_settings")[0].preferences.habitExtras;
assert.deepEqual(extras["habit-read"].notes, habit.notes);
assert.deepEqual(extras["habit-read"].challenge, habit.challenge);
assert.deepEqual(extras["habit-sugar"].slips, avoid.slips);
const loadClient = {
  from(table) {
    return {
      select() {
        return this;
      },
      async range() {
        return { data: changeByTable.get(table) || [], error: null };
      },
    };
  },
};
const loaded = await new RelationalAccountStore(loadClient, userId).load();
const byId = (id) => loaded.habits.find((item) => item.id === id);
assert.deepEqual(byId("habit-read").notes, habit.notes);
assert.deepEqual(byId("habit-read").challenge, habit.challenge);
assert.deepEqual(byId("habit-sugar").slips, avoid.slips);

console.log("habit-extras-cloud-check: all checks passed");
