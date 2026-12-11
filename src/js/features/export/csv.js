// Planilhas .csv no jeito que o Excel e o Numbers em português abrem direto:
// ponto e vírgula entre colunas, vírgula nos centavos e a marca de UTF-8 no começo para os acentos.

const NUMBER_LIKE = /^[-+]?\d[\d.,]*$/;

// Texto que começa com =, +, -, @ ou tab pode ser lido como fórmula pela planilha; um apóstrofo na frente evita isso.
export function csvCell(value) {
  let text = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text) && !NUMBER_LIKE.test(text)) text = `'${text}`;
  return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(head, rows) {
  return `﻿${[head, ...rows].map((row) => row.map(csvCell).join(';')).join('\r\n')}\r\n`;
}

export const moneyCell = (cents) => (Number.isFinite(cents) ? (cents / 100).toFixed(2).replace('.', ',') : '');

export const decimalCell = (value, digits = 1) =>
  Number.isFinite(value) ? value.toFixed(digits).replace('.', ',') : '';
