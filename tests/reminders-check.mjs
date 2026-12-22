// Lembretes: agenda (o que, quando, texto, limite por dia, silêncio) e envio cifrado.
import assert from "node:assert/strict";
import {
  buildReminderPlan,
  normalizeReminders,
  REMINDER_DEFAULTS,
} from "../src/js/features/reminders/plan.js";
import { handleTaskReminders } from "../supabase/functions/task-reminders/logic.js";
import {
  generateVapidKeys,
  importVapidKeys,
} from "../supabase/functions/task-reminders/web-push.js";

const base64UrlEncode = (bytes) => Buffer.from(bytes).toString("base64url");
const now = new Date("2026-12-21T08:00:00");
const plan = (settings, extra = {}) =>
  buildReminderPlan({
    settings: { ...REMINDER_DEFAULTS, on: true, ...settings },
    now,
    ...extra,
  });
const local = (item) => new Date(item.fire_at).toTimeString().slice(0, 5);
const bill = (date, label = "Luz", cents = 12000) => ({ date, label, cents });
const task = (id, time, dueDate = "2026-12-21", title = "Dentista") => ({
  id,
  title,
  dueDate,
  time,
});

// Desligado por padrão, e dado estranho volta ao padrão.
assert.equal(REMINDER_DEFAULTS.on, false);
assert.deepEqual(plan({ on: false }, { bills: [bill("2026-12-22")] }), []);
assert.deepEqual(
  normalizeReminders({ on: "sim", billsAt: "03:00", tasksBefore: 7 }),
  REMINDER_DEFAULTS,
);
assert.equal(
  normalizeReminders({ on: true, billsAt: "20:00" }).billsAt,
  "20:00",
);

// Contas: um aviso só por dia, na véspera; vencida ou de hoje não avisa.
const bills = [
  bill("2026-12-22"),
  bill("2026-12-22", "Internet"),
  bill("2026-12-21"),
  bill("2026-12-10"),
];
let items = plan({}, { bills });
assert.equal(items.length, 1);
assert.equal(items[0].day, "2026-12-21");
assert.equal(local(items[0]), "09:00");
assert.equal(items[0].title, "2 contas vencem amanhã");

// Esconder detalhes: nem nome nem valor em nenhum texto.
const everything = {
  bills: [bill("2026-12-25", "Fatura Nubank")],
  tasks: [task("a", "14:00")],
  habitsMissing: () => 2,
  nextPeriod: "2026-12-28",
  formatMoney: () => "R$ 120,00",
};
const all = { habits: true, cycle: true };
assert.doesNotMatch(
  JSON.stringify(plan(all, everything)),
  /Nubank|120|Dentista|enstrua/,
);
const open = JSON.stringify(plan({ ...all, hide: false }, everything));
for (const text of [
  "Fatura Nubank vence amanhã",
  "R$ 120,00",
  "Dentista às 14h",
  "Faltam 2",
  "Menstruação prevista",
])
  assert.ok(open.includes(text), text);
// O modo discreto do Ciclo vale mesmo com os detalhes à mostra.
assert.doesNotMatch(
  JSON.stringify(
    plan({ ...all, hide: false }, { ...everything, cycleDiscreet: true }),
  ),
  /enstrua/,
);

// Tarefas: antes da hora; passada, feita ou sem hora não entra; à noite só com o silêncio desligado.
const tasks = [
  task("a", "14:00"),
  task("b", "07:30"),
  task("d", "23:00"),
  { ...task("c", "15:00"), done: true },
  task("e", ""),
];
items = plan({}, { tasks });
assert.deepEqual(items.map(local), ["13:50"]);
assert.deepEqual(plan({ quiet: false }, { tasks }).map(local), [
  "13:50",
  "22:50",
]);

// Hábitos: some o de hoje quando nada falta, e para depois de uma semana sem abrir o app.
items = plan(
  { habits: true },
  { habitsMissing: (day) => (day === "2026-12-21" ? 0 : 1) },
);
assert.equal(items.length, 6);
assert.equal(items[0].day, "2026-12-22");

// No máximo 3 por dia, e a conta a vencer nunca fica de fora.
items = plan(
  { habits: true },
  {
    bills: [bill("2026-12-22")],
    tasks: ["10:00", "11:00", "12:00", "13:00"].map((time, index) =>
      task(String(index), time),
    ),
    habitsMissing: (day) => (day === "2026-12-21" ? 1 : 0),
  },
);
assert.equal(items.length, 3);
assert.ok(items.some((item) => item.kind === "bills"));
assert.equal(new Set(items.map((item) => item.key)).size, 3);

// Envio: só o banco chama; o navegador consegue decifrar o texto; inscrição que acabou é apagada.
assert.equal(
  (await handleTaskReminders({ action: "dispatch-reminders" }, { cron: false }))
    .status,
  401,
);
const { subtle } = crypto;
const receiver = await subtle.generateKey(
  { name: "ECDH", namedCurve: "P-256" },
  true,
  ["deriveBits"],
);
const receiverPublic = new Uint8Array(
  await subtle.exportKey("raw", receiver.publicKey),
);
const authSecret = crypto.getRandomValues(new Uint8Array(16));
const row = (id) => ({
  subscription_id: id,
  endpoint: `https://fcm.googleapis.com/fcm/send/${id}`,
  p256dh: base64UrlEncode(receiverPublic),
  auth: base64UrlEncode(authSecret),
  user_id: "u",
  key: "bills:2026-12-22",
  title: "Uma conta vence amanhã",
  body: "Toque para ver.",
  url: "/financas",
});
const removed = [];
const db = {
  rpc: async () => ({ data: [row("vivo"), row("morto")], error: null }),
  from: () => ({
    delete: () => ({ in: async (_, ids) => removed.push(...ids) }),
  }),
};
let request;
const result = await handleTaskReminders(
  { action: "dispatch-reminders" },
  {
    db,
    cron: true,
    keys: await importVapidKeys(await generateVapidKeys()),
    subject: "mailto:teste@exemplo.com",
    now: Date.now(),
    fetchImpl: async (url, init) => {
      if (url.endsWith("morto")) return { status: 410 };
      request = init;
      return { status: 201 };
    },
  },
);
assert.deepEqual(result, { status: 200, body: { sent: 1, reminders: 1 } });
assert.deepEqual(removed, ["morto"]);
const bits = async (salt, ikm, info, length) =>
  new Uint8Array(
    await subtle.deriveBits(
      { name: "HKDF", hash: "SHA-256", salt, info },
      await subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]),
      length * 8,
    ),
  );
const text = (value) => new TextEncoder().encode(value);
const sender = request.body.slice(21, 86);
const shared = new Uint8Array(
  await subtle.deriveBits(
    {
      name: "ECDH",
      public: await subtle.importKey(
        "raw",
        sender,
        { name: "ECDH", namedCurve: "P-256" },
        false,
        [],
      ),
    },
    receiver.privateKey,
    256,
  ),
);
const ikm = await bits(
  authSecret,
  shared,
  new Uint8Array([...text("WebPush: info\0"), ...receiverPublic, ...sender]),
  32,
);
const salt = request.body.slice(0, 16);
const key = await subtle.importKey(
  "raw",
  await bits(salt, ikm, text("Content-Encoding: aes128gcm\0"), 16),
  "AES-GCM",
  false,
  ["decrypt"],
);
const plain = new Uint8Array(
  await subtle.decrypt(
    {
      name: "AES-GCM",
      iv: await bits(salt, ikm, text("Content-Encoding: nonce\0"), 12),
    },
    key,
    request.body.slice(86),
  ),
);
assert.equal(
  JSON.parse(new TextDecoder().decode(plain.slice(0, -1))).title,
  "Uma conta vence amanhã",
);
console.log("reminders-check: ok");
