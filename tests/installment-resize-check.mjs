import assert from "node:assert/strict";
import { resizeInstallments } from "../src/js/features/finance/installment-resize.js";

const deps = {
  isPaid: (t) => t.paid === true,
  isCredit: () => false,
  newId: (() => {
    let n = 0;
    return () => `n${++n}`;
  })(),
};
const series = (paidUpTo = 0) =>
  [1, 2, 3].map((n) => ({
    id: `t${n}`,
    groupId: "g",
    accountId: "a",
    cents: 1000,
    date: `2026-0${n}-10`,
    paid: n <= paidUpTo,
    desc: `Sofá (${n}/3)`,
  }));

const grown = resizeInstallments(series(1), "g", 5, deps);
assert.equal(grown.error, null);
assert.equal(grown.tx.length, 5);
assert.deepEqual(
  grown.tx.map((t) => t.desc),
  ["Sofá (1/5)", "Sofá (2/5)", "Sofá (3/5)", "Sofá (4/5)", "Sofá (5/5)"],
);
assert.equal(grown.tx[3].date, "2026-04-10");
assert.equal(grown.tx[4].paid, false);

const shrunk = resizeInstallments(series(1), "g", 2, deps);
assert.equal(shrunk.error, null);
assert.deepEqual(
  shrunk.tx.map((t) => t.desc),
  ["Sofá (1/2)", "Sofá (2/2)"],
);

assert.match(resizeInstallments(series(3), "g", 2, deps).error, /pagas/);
assert.match(resizeInstallments(series(0), "g", 1, deps).error, /entre 2 e 60/);
assert.equal(resizeInstallments(series(0), "g", 3, deps).error, null);
console.log("installment resize: ok");

import { renumberInstallments } from "../src/js/features/finance/installment-resize.js";
{
  const s = [3, 4, 5].map((n, i) => ({ id: `r${n}`, groupId: "h", date: `2026-0${i + 1}-05`, desc: `TV (${n}/8)` }));
  const ok = renumberInstallments(s, "h", "r4", 6);
  assert.equal(ok.error, null);
  assert.deepEqual(s.map((t) => t.desc), ["TV (5/8)", "TV (6/8)", "TV (7/8)"]);
  assert.ok(renumberInstallments(s, "h", "r4", 8).error);
  assert.ok(renumberInstallments(s, "h", "r4", 1).error);
}
