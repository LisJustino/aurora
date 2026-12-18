import assert from "node:assert/strict";
import { csvCell, moneyCell, toCsv } from "../src/js/features/export/csv.js";
import { crc32, createZip } from "../src/js/features/export/zip.js";
import {
  createPdfDocument,
  textWidth,
  toWinAnsi,
  wrapText,
} from "../src/js/features/export/pdf.js";
import { cycleReportPdf } from "../src/js/features/export/cycle-pdf.js";
import { buildExportTables } from "../src/js/features/export/datasets.js";
import { buildExportZip } from "../src/js/features/export/bundle.js";

// CSV: ponto e vírgula, aspas quando precisa e nada que a planilha leia como fórmula.
assert.equal(csvCell("Mercado; feira"), '"Mercado; feira"');
assert.equal(csvCell('Disse "oi"'), '"Disse ""oi"""');
assert.equal(csvCell('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"');
assert.equal(csvCell("@soma"), "'@soma");
assert.equal(csvCell("-12,50"), "-12,50");
assert.equal(moneyCell(-1250), "-12,50");
assert.equal(moneyCell(5), "0,05");
const csv = toCsv(["A", "B"], [["1", "ação"]]);
assert.ok(csv.startsWith("﻿A;B\r\n1;ação"));

// ZIP: lê de volta o diretório central e confere nomes, tamanhos e CRC.
assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
const zip = createZip(
  [
    { name: "LEIA-ME.txt", data: "olá" },
    { name: "planilhas/tarefas.csv", data: new Uint8Array([1, 2, 3]) },
  ],
  new Date(2026, 11, 11, 10, 30),
);
const view = new DataView(zip.buffer);
const end = zip.length - 22;
assert.equal(view.getUint32(end, true), 0x06054b50);
assert.equal(view.getUint16(end + 10, true), 2);
let pointer = view.getUint32(end + 16, true);
const names = [];
for (let index = 0; index < 2; index += 1) {
  assert.equal(view.getUint32(pointer, true), 0x02014b50);
  const size = view.getUint32(pointer + 24, true);
  const nameLength = view.getUint16(pointer + 28, true);
  const localOffset = view.getUint32(pointer + 42, true);
  const name = new TextDecoder().decode(
    zip.slice(pointer + 46, pointer + 46 + nameLength),
  );
  names.push(name);
  const dataStart = localOffset + 30 + view.getUint16(localOffset + 26, true);
  assert.equal(
    crc32(zip.slice(dataStart, dataStart + size)),
    view.getUint32(pointer + 16, true),
  );
  pointer += 46 + nameLength;
}
assert.deepEqual(names, ["LEIA-ME.txt", "planilhas/tarefas.csv"]);

// PDF: acentos em WinAnsi, quebra de linha pela largura real e tabela de posições (xref) certa.
assert.deepEqual(toWinAnsi("ção—…"), [0xe7, 0xe3, 0x6f, 0x97, 0x85]);
assert.equal(toWinAnsi("🌅")[0], 63);
assert.ok(Math.abs(textWidth("Aurora", 10) - 30.01) < 0.01);
assert.ok(
  wrapText("palavra ".repeat(40), 10, 200).every(
    (line) => textWidth(line, 10) <= 200,
  ),
);
const doc = createPdfDocument({ title: "Teste" });
doc
  .title("Olá")
  .paragraph("Texto com acentuação.")
  .table(["A", "B"], [["1", "2"]], [0.5, 0.5]);
const pdfText = new TextDecoder("latin1").decode(
  doc.toBytes(new Date(Date.UTC(2026, 11, 11))),
);
assert.ok(pdfText.startsWith("%PDF-1.4"));
assert.ok(pdfText.trimEnd().endsWith("%%EOF"));
const xrefAt = Number(pdfText.match(/startxref\n(\d+)/)[1]);
assert.ok(pdfText.slice(xrefAt).startsWith("xref"));
const offsets = [
  ...pdfText.slice(xrefAt).matchAll(/^(\d{10}) 00000 n $/gm),
].map((match) => Number(match[1]));
offsets.forEach((offset, index) =>
  assert.ok(pdfText.slice(offset).startsWith(`${index + 1} 0 obj`)),
);

// Resumo do ciclo em PDF, com muitos ciclos para passar de uma página.
const report = {
  asOfDate: "2026-12-11",
  lastStart: "2026-12-01",
  avgCycle: 28,
  minCycle: 26,
  maxCycle: 30,
  avgPeriod: 5,
  cycles: Array.from({ length: 6 }, (_, index) => ({
    start: `2026-0${index + 1}-01`,
    length: 28,
    periodLength: 5,
  })),
  symptoms: [{ label: "Cólica", count: 4 }],
  patterns: [],
  loggedDays: 20,
  medication: null,
  notes: Array.from({ length: 30 }, (_, index) => ({
    day: "2026-12-01",
    text: `Anotação ${index} `.repeat(6),
  })),
};
const cyclePdf = new TextDecoder("latin1").decode(
  cycleReportPdf(report, {
    longDate: (day) => day,
    shortDate: (day) => day,
    plural: (n, a, b) => (n === 1 ? a : b),
  }),
);
assert.ok(Number(cyclePdf.match(/\/Count (\d+)/)[1]) >= 2);

// Tabelas: dados de exemplo ficam de fora, valores em reais com vírgula e despesa negativa.
const tables = buildExportTables({
  tasks: [
    {
      id: "t1",
      title: "Pagar luz",
      done: true,
      dueDate: "2026-12-10",
      priority: "high",
      repeat: "month",
    },
    { id: "t2", title: "Exemplo", sample: true },
  ],
  habits: [
    {
      id: "h1",
      name: "Ler",
      days: [1, 3],
      completions: ["2026-12-09"],
      skipped: ["2026-12-10"],
    },
  ],
  finance: {
    accounts: [
      {
        id: "a1",
        name: "Nubank",
        type: "credit",
        initialCents: -5000,
        limitCents: 100000,
      },
    ],
    tx: [
      {
        id: "x1",
        type: "out",
        accountId: "a1",
        cents: 1999,
        date: "2026-12-05",
        category: "Mercado",
      },
    ],
    budgets: { Mercado: { cents: 50000 } },
    goals: [],
    recurring: [],
  },
  cycle: [{ start: "2026-12-01", end: "2026-12-05" }],
  cycleLog: {
    "2026-12-02": {
      flow: "medium",
      pain: ["cramps"],
      ovulationTestResult: "negative",
    },
  },
  water: [
    { id: "w1", ml: 250, at: new Date(2026, 11, 11, 9, 5).toISOString() },
  ],
  weight: [{ id: "p1", kg: 61.5, date: "2026-12-11" }],
  gym: { logs: [] },
  diary: [{ date: "2026-12-11", text: "Dia bom", mood: 5 }],
  checkins: [],
});
const table = (id) => tables.find((item) => item.id === id);
assert.equal(table("tasks").rows.length, 1);
assert.equal(table("tasks").rows[0][4], "Alta");
assert.equal(table("tasks").rows[0][7], "Todo mês");
assert.deepEqual(table("habit-log").rows, [
  ["2026-12-09", "Ler", "Feito"],
  ["2026-12-10", "Ler", "Pulado"],
]);
assert.equal(table("finance-transactions").rows[0][6], "-19,99");
assert.equal(table("finance-accounts").rows[0][1], "Cartão de crédito");
assert.deepEqual(table("finance-budgets").rows, [["Mercado", "500,00"]]);
assert.equal(table("cycle-days").rows[0][2], "");
assert.equal(table("cycle-days").rows[0][3], "");
assert.equal(table("cycle-days").rows[0][12], "Negativo");
assert.deepEqual(table("water").rows, [["2026-12-11", "09:05", "250"]]);
assert.deepEqual(table("weight").rows, [["2026-12-11", "61,5"]]);
assert.equal(table("diary").rows[0][1], "Ótimo");
assert.equal(table("gym").rows.length, 0);

// ZIP completo: planilhas só das áreas com registros, resumo do ciclo e a cópia que o Aurora importa.
const fullZip = buildExportZip(
  {
    tasks: [{ id: "t1", title: "Ler" }],
    habits: [],
    settings: {
      profile: { name: "Elisa" },
      prefs: { releaseNotesSeen: "x" },
      areas: {},
      theme: "rose",
    },
    water: [],
    gym: { logs: [] },
    finance: { accounts: [], tx: [], budgets: {}, goals: [], recurring: [] },
    cycle: [{ start: "2026-11-01", end: "2026-11-05" }],
    cycleLog: {},
    weight: [],
    checkins: [],
    diary: [],
  },
  "2026-12-11",
  '{"app":"aurora"}',
);
const zipText = new TextDecoder("latin1").decode(fullZip);
[
  "LEIA-ME.txt",
  "planilhas/tarefas.csv",
  "planilhas/ciclo-periodos.csv",
  "ciclo/resumo-do-ciclo.pdf",
  "aurora-backup-2026-12-11.json",
].forEach((name) => assert.ok(zipText.includes(name), name));
assert.ok(!zipText.includes("planilhas/financas-lancamentos.csv"));

console.log("data-export-check: ok");
