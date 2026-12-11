// Lembretes de tarefa: a cifra do aviso (RFC 8291) e a assinatura VAPID (RFC 8292) feitas na função
// task-reminders batem com o que o navegador espera, e a função só aceita o que deve.
import assert from "node:assert/strict";
import {
  base64UrlDecode,
  base64UrlEncode,
  encryptPayload,
  generateVapidKeys,
  importVapidKeys,
  vapidAuthorization,
} from "../supabase/functions/task-reminders/web-push.js";
import {
  handleTaskReminders,
  pomodoroMessage,
  readPomodoroAlert,
  readSubscription,
  reminderMessage,
} from "../supabase/functions/task-reminders/logic.js";

const { subtle } = crypto;
const enc = new TextEncoder();
const hkdf = async (salt, ikm, info, length) =>
  new Uint8Array(
    await subtle.deriveBits(
      { name: "HKDF", hash: "SHA-256", salt, info },
      await subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]),
      length * 8,
    ),
  );

// "Navegador": par de chaves do aparelho e segredo de autenticação.
const ua = await subtle.generateKey(
  { name: "ECDH", namedCurve: "P-256" },
  true,
  ["deriveBits"],
);
const uaPublic = new Uint8Array(await subtle.exportKey("raw", ua.publicKey));
const authSecret = crypto.getRandomValues(new Uint8Array(16));
const subscription = {
  p256dh: base64UrlEncode(uaPublic),
  auth: base64UrlEncode(authSecret),
};

const message = JSON.stringify({
  title: "Dentista",
  body: "Às 15:00 · Aurora",
});
const body = await encryptPayload(message, subscription);
// Decifra como o navegador faria.
const salt = body.slice(0, 16);
assert.deepEqual([...body.slice(16, 20)], [0, 0, 16, 0]);
const idLength = body[20];
assert.equal(idLength, 65);
const asPublic = body.slice(21, 21 + idLength);
const cipher = body.slice(21 + idLength);
const asKey = await subtle.importKey(
  "raw",
  asPublic,
  { name: "ECDH", namedCurve: "P-256" },
  false,
  [],
);
const shared = new Uint8Array(
  await subtle.deriveBits({ name: "ECDH", public: asKey }, ua.privateKey, 256),
);
const info = new Uint8Array([
  ...enc.encode("WebPush: info\0"),
  ...uaPublic,
  ...asPublic,
]);
const ikm = await hkdf(authSecret, shared, info, 32);
const cek = await hkdf(
  salt,
  ikm,
  enc.encode("Content-Encoding: aes128gcm\0"),
  16,
);
const nonce = await hkdf(
  salt,
  ikm,
  enc.encode("Content-Encoding: nonce\0"),
  12,
);
const plain = new Uint8Array(
  await subtle.decrypt(
    { name: "AES-GCM", iv: nonce },
    await subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]),
    cipher,
  ),
);
assert.equal(plain.at(-1), 2);
assert.equal(new TextDecoder().decode(plain.slice(0, -1)), message);
await assert.rejects(
  encryptPayload("x", { p256dh: "abc", auth: subscription.auth }),
);

// VAPID: assinatura confere com a chave pública e o público é a origem do serviço de avisos.
const vapid = await subtle.generateKey(
  { name: "ECDSA", namedCurve: "P-256" },
  true,
  ["sign", "verify"],
);
const jwk = await subtle.exportKey("jwk", vapid.privateKey);
const vapidPublic = new Uint8Array(
  await subtle.exportKey("raw", vapid.publicKey),
);
const keys = await importVapidKeys({
  publicKey: base64UrlEncode(vapidPublic),
  privateKey: jwk.d,
});
const header = await vapidAuthorization(
  "https://web.push.apple.com/abc",
  keys,
  {
    subject: "mailto:contato@aurora-rotinas.com.br",
    now: Date.UTC(2026, 11, 11, 20),
  },
);
const [, token, k] = /^vapid t=([^,]+), k=(.+)$/.exec(header);
assert.equal(k, base64UrlEncode(vapidPublic));
const [h64, c64, s64] = token.split(".");
const claims = JSON.parse(new TextDecoder().decode(base64UrlDecode(c64)));
assert.equal(claims.aud, "https://web.push.apple.com");
assert.equal(claims.sub, "mailto:contato@aurora-rotinas.com.br");
assert.ok(
  await subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    vapid.publicKey,
    base64UrlDecode(s64),
    enc.encode(`${h64}.${c64}`),
  ),
);

// Inscrição e texto do aviso
assert.equal(
  readSubscription({ endpoint: "http://x.test/a", keys: subscription }),
  null,
);
assert.equal(
  readSubscription({
    endpoint: "https://x.test/a",
    keys: { p256dh: "curta", auth: "curta" },
  }),
  null,
);
assert.deepEqual(
  readSubscription({ endpoint: "https://x.test/a", keys: subscription }),
  {
    endpoint: "https://x.test/a",
    ...subscription,
  },
);
assert.deepEqual(
  reminderMessage({
    title: "Pagar luz",
    planned_time: "09:30:00",
    remind_minutes: 30,
  }),
  {
    title: "Pagar luz",
    body: "Às 09:30 · Aurora",
  },
);
assert.equal(
  reminderMessage({ title: "A", planned_time: "09:30:00", remind_minutes: 0 })
    .body,
  "Agora · Aurora",
);
assert.equal(
  reminderMessage({
    title: "A",
    planned_time: "09:30:00",
    remind_minutes: 1440,
  }).body,
  "Amanhã às 09:30 · Aurora",
);

// Despacho: só com a senha do banco; manda, marca como enviado e tira a inscrição que acabou.
const calls = [];
const table = (name) => {
  const chain = {
    delete: () => ({ in: (column, ids) => calls.push(["delete", name, ids]) }),
    upsert: (rows) => calls.push(["upsert", name, rows]),
  };
  return chain;
};
let pomodoroRows = [];
const db = {
  rpc: async (name) => name === "due_pomodoro_alerts" ? { data: pomodoroRows, error: null } : ({
    data: [
      {
        task_id: "t1",
        subscription_id: "s1",
        title: "A",
        planned_time: "10:00:00",
        remind_minutes: 10,
        remind_at: "2026-12-11T12:50:00Z",
        endpoint: "https://push.test/1",
        ...subscription,
      },
      {
        task_id: "t1",
        subscription_id: "s2",
        title: "A",
        planned_time: "10:00:00",
        remind_minutes: 10,
        remind_at: "2026-12-11T12:50:00Z",
        endpoint: "https://push.test/2",
        ...subscription,
      },
    ],
    error: null,
  }),
  from: table,
};
const statuses = { "https://push.test/1": 201, "https://push.test/2": 410 };
const fetchImpl = async (url) => ({ status: statuses[url] });
const ctx = {
  db,
  keys,
  publicKey: keys.publicKey,
  subject: "mailto:x@y.z",
  fetchImpl,
  now: Date.UTC(2026, 11, 11, 12, 51),
};
assert.equal(
  (await handleTaskReminders({ action: "dispatch" }, { ...ctx, cron: false }))
    .status,
  401,
);
const result = await handleTaskReminders(
  { action: "dispatch" },
  { ...ctx, cron: true },
);
assert.deepEqual(result.body, { sent: 1, reminders: 1 });
assert.deepEqual(calls, [
  ["delete", "push_subscriptions", ["s2"]],
  [
    "upsert",
    "task_reminder_sends",
    [{ task_id: "t1", remind_at: "2026-12-11T12:50:00Z" }],
  ],
]);

// Pomodoro: fim da rodada avisa todos os aparelhos da conta e apaga o aviso enviado.
assert.deepEqual(pomodoroMessage("focus"), {
  title: "Foco terminou",
  body: "Hora da pausa · Aurora",
  tag: "aurora-pomodoro",
  url: "/inicio",
});
assert.equal(pomodoroMessage("break").title, "Pausa terminou");
const now = ctx.now;
assert.deepEqual(readPomodoroAlert({ kind: "focus", fireAt: new Date(now + 25 * 60000).toISOString() }, now), {
  kind: "focus",
  fire_at: new Date(now + 25 * 60000).toISOString(),
});
assert.equal(readPomodoroAlert({ kind: "focus", fireAt: new Date(now - 60000).toISOString() }, now), null);
assert.equal(readPomodoroAlert({ kind: "focus", fireAt: new Date(now + 5 * 3600000).toISOString() }, now), null);
assert.equal(readPomodoroAlert({ kind: "nap", fireAt: new Date(now + 60000).toISOString() }, now), null);
calls.length = 0;
pomodoroRows = [
  {
    user_id: "u1",
    kind: "focus",
    fire_at: "2026-12-11T12:50:30Z",
    subscription_id: "s1",
    endpoint: "https://push.test/1",
    ...subscription,
  },
];
const pomodoroDb = {
  ...db,
  rpc: async (name) =>
    name === "due_pomodoro_alerts" ? { data: pomodoroRows, error: null } : { data: [], error: null },
  from: (name) => ({
    ...table(name),
    delete: () => ({
      in: (column, ids) => calls.push(["delete", name, ids]),
      eq: (column, value) => ({ eq: (column2, value2) => calls.push(["delete", name, value, value2]) }),
    }),
  }),
};
assert.equal(
  (await handleTaskReminders({ action: "dispatch-pomodoro" }, { ...ctx, db: pomodoroDb, cron: false })).status,
  401,
);
const pomodoroResult = await handleTaskReminders(
  { action: "dispatch-pomodoro" },
  { ...ctx, db: pomodoroDb, cron: true },
);
assert.deepEqual(pomodoroResult.body, { sent: 1, pomodoro: 1 });
assert.deepEqual(calls, [["delete", "pomodoro_alerts", "u1", "2026-12-11T12:50:30Z"]]);
// Marcar e tirar o aviso só com a pessoa entrada; hora fora da faixa é recusada.
const upserts = [];
const userDb = {
  from: (name) => ({
    upsert: async (row, options) => {
      upserts.push([name, row, options]);
      return { error: null };
    },
    delete: () => ({ eq: async (column, value) => upserts.push(["delete", name, column, value]) }),
  }),
};
const user = { id: "u1" };
assert.equal(
  (await handleTaskReminders({ action: "pomodoro-schedule", kind: "focus", fireAt: "x" }, { ...ctx, db: userDb, user }))
    .status,
  400,
);
assert.equal(
  (
    await handleTaskReminders(
      { action: "pomodoro-schedule", kind: "break", fireAt: new Date(now + 300000).toISOString() },
      { ...ctx, db: userDb, user },
    )
  ).status,
  200,
);
assert.deepEqual(upserts[0], [
  "pomodoro_alerts",
  { kind: "break", fire_at: new Date(now + 300000).toISOString(), user_id: "u1" },
  { onConflict: "user_id" },
]);
await handleTaskReminders({ action: "pomodoro-cancel" }, { ...ctx, db: userDb, user });
assert.deepEqual(upserts[1], ["delete", "pomodoro_alerts", "user_id", "u1"]);
assert.equal(
  (await handleTaskReminders({ action: "pomodoro-cancel" }, { ...ctx, user: null })).status,
  401,
);

assert.equal(
  (await handleTaskReminders({ action: "subscribe" }, { ...ctx, user: null }))
    .status,
  401,
);
assert.equal(
  (await handleTaskReminders({ action: "key" }, ctx)).body.publicKey,
  keys.publicKey,
);

console.log("task-reminders-check: ok");
