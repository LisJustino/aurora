// Confere o QR code e o código Pix da área "Apoiar o Aurora".
// O QR é lido de volta da matriz, de forma independente do gerador: formato, códigos de correção
// (síndromes de Reed-Solomon) e o texto final.
import assert from "node:assert/strict";
import { encodeQr, qrSvg } from "../src/js/utils/qr.js";
import {
  PIX_KEY,
  pixCrc16,
  pixKey,
  pixPayload,
} from "../src/js/constants/support.js";

// Tabelas da norma para a correção M (versões 1 a 10).
const ECC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
const BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
const ALIGN = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
  7: [6, 22, 38],
  8: [6, 24, 42],
  9: [6, 26, 46],
  10: [6, 28, 50],
};

const EXP = new Array(512);
const LOG = new Array(256);
for (let i = 0, x = 1; i < 255; i += 1) {
  EXP[i] = x;
  LOG[x] = i;
  x <<= 1;
  if (x & 0x100) x ^= 0x11d;
}
for (let i = 255; i < 512; i += 1) EXP[i] = EXP[i - 255];
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

function functionMask(version) {
  const size = version * 4 + 17;
  const f = Array.from({ length: size }, () => new Array(size).fill(false));
  const mark = (x0, y0, w, hgt) => {
    for (let y = Math.max(0, y0); y < Math.min(size, y0 + hgt); y += 1)
      for (let x = Math.max(0, x0); x < Math.min(size, x0 + w); x += 1)
        f[y][x] = true;
  };
  mark(0, 0, 9, 9);
  mark(size - 8, 0, 8, 9);
  mark(0, size - 8, 9, 8);
  mark(6, 0, 1, size);
  mark(0, 6, size, 1);
  const a = ALIGN[version];
  a.forEach((ay, i) =>
    a.forEach((ax, j) => {
      if (
        (i === 0 && j === 0) ||
        (i === 0 && j === a.length - 1) ||
        (i === a.length - 1 && j === 0)
      )
        return;
      mark(ax - 2, ay - 2, 5, 5);
    }),
  );
  if (version >= 7) {
    mark(size - 11, 0, 3, 6);
    mark(0, size - 11, 6, 3);
  }
  return f;
}

function readQr({ version, size, modules }) {
  // Formato (primeira cópia), sem a máscara 0x5412.
  let fmt = 0;
  const order = [];
  for (let i = 0; i <= 5; i += 1) order.push([8, i]);
  order.push([8, 7], [8, 8], [7, 8]);
  for (let i = 9; i < 15; i += 1) order.push([14 - i, 8]);
  order.forEach(([x, y], i) => {
    if (modules[y][x]) fmt |= 1 << i;
  });
  fmt ^= 0x5412;
  const ecl = fmt >>> 13;
  const mask = (fmt >>> 10) & 7;
  assert.equal(ecl, 0, "correção de erros deve ser M");
  // Segunda cópia do formato igual à primeira.
  let fmt2 = 0;
  for (let i = 0; i < 8; i += 1) if (modules[8][size - 1 - i]) fmt2 |= 1 << i;
  for (let i = 8; i < 15; i += 1) if (modules[size - 15 + i][8]) fmt2 |= 1 << i;
  assert.equal(fmt2 ^ 0x5412, fmt, "as duas cópias do formato batem");
  assert.ok(modules[size - 8][8], "módulo escuro fixo");

  const cond = [
    (x, y) => (x + y) % 2 === 0,
    (x, y) => y % 2 === 0,
    (x) => x % 3 === 0,
    (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
    (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
    (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
    (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
  ][mask];
  const f = functionMask(version);
  const bits = [];
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let v = 0; v < size; v += 1) {
      const y = upward ? size - 1 - v : v;
      for (const x of [right, right - 1]) {
        if (!f[y][x]) bits.push(modules[y][x] !== cond(x, y) ? 1 : 0);
      }
    }
    upward = !upward;
  }
  const total = Math.floor(bits.length / 8);
  const raw = [];
  for (let i = 0; i < total; i += 1)
    raw.push(bits.slice(i * 8, i * 8 + 8).reduce((a, b) => (a << 1) | b, 0));

  // Separa os blocos e confere as síndromes.
  const nb = BLOCKS[version];
  const ecc = ECC[version];
  const shortLen = Math.floor(total / nb);
  const shortBlocks = nb - (total % nb);
  const dataLens = Array.from(
    { length: nb },
    (_, i) => shortLen - ecc + (i < shortBlocks ? 0 : 1),
  );
  const blocks = dataLens.map(() => []);
  let k = 0;
  for (let i = 0; i < Math.max(...dataLens); i += 1)
    for (let j = 0; j < nb; j += 1)
      if (i < dataLens[j]) blocks[j].push(raw[k++]);
  for (let i = 0; i < ecc; i += 1)
    for (let j = 0; j < nb; j += 1) blocks[j].push(raw[k++]);
  const data = [];
  blocks.forEach((block, j) => {
    for (let r = 0; r < ecc; r += 1) {
      let s = 0;
      for (const c of block) s = mul(s, EXP[r]) ^ c;
      assert.equal(s, 0, `síndrome ${r} do bloco ${j} deve ser zero`);
    }
    data.push(...block.slice(0, dataLens[j]));
  });

  const dbits = data.flatMap((byte) =>
    Array.from({ length: 8 }, (_, i) => (byte >>> (7 - i)) & 1),
  );
  const take = (n) => dbits.splice(0, n).reduce((a, b) => (a << 1) | b, 0);
  assert.equal(take(4), 0b0100, "modo byte");
  const len = take(version <= 9 ? 8 : 16);
  const bytes = Array.from({ length: len }, () => take(8));
  return new TextDecoder().decode(new Uint8Array(bytes));
}

// CRC do Pix: valor de referência do CRC-16/CCITT-FALSE.
assert.equal(pixCrc16("123456789"), "29B1");

const payload = pixPayload();
assert.ok(payload.startsWith("000201010211"));
assert.ok(
  payload.includes(
    `0014br.gov.bcb.pix01${String(PIX_KEY.length).padStart(2, "0")}${PIX_KEY}`,
  ),
);
assert.ok(payload.includes("5303986") && payload.includes("5802BR"));
assert.ok(
  !/54\d\d\d/.test(payload.split("5802BR")[0].slice(-12)),
  "sem valor fixo",
);
assert.equal(payload.slice(-8, -4), "6304");
assert.equal(payload.slice(-4), pixCrc16(payload.slice(0, -4)));
assert.equal(pixPayload({ key: "" }), "");
assert.equal(pixKey("  "), "");
assert.equal(pixKey("com espaço"), "");
assert.equal(
  pixPayload({ name: "Áurora & cia", city: "São Paulo" }).includes(
    "5911AURORA  CIA6009SAO PAULO",
  ),
  true,
);

// Capacidades da norma (modo byte, correção M).
const capacity = [0, 14, 26, 42, 62, 84, 106, 122, 152, 180, 213];
for (let v = 1; v <= 10; v += 1) {
  assert.equal(encodeQr("a".repeat(capacity[v])).version, v);
  if (v < 10)
    assert.equal(encodeQr("a".repeat(capacity[v] + 1)).version, v + 1);
}
assert.throws(() => encodeQr("a".repeat(214)));

for (const text of [
  payload,
  "Aurora",
  "https://aurora-rotinas.com.br/",
  "ação ✓ ".repeat(9),
  "x".repeat(213),
]) {
  assert.equal(readQr(encodeQr(text)), text);
}
const qr = encodeQr(payload);
assert.equal(qr.version, 8);
const svg = qrSvg(payload, { label: 'Pix <"Aurora">' });
assert.ok(
  svg.startsWith("<svg") &&
    svg.includes('viewBox="0 0 57 57"') &&
    svg.includes("&lt;&quot;Aurora&quot;&gt;"),
);

console.log("pix-qr-check: ok");
