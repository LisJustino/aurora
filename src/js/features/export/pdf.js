import { FONT_WIDTHS } from './pdf-fonts.js';

// PDF montado aqui no aparelho, sem biblioteca: páginas A4, letras Helvetica (que todo leitor de PDF já tem)
// e texto na codificação WinAnsi, que cobre os acentos do português. Nada sai do aparelho.

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 48;
const FOOTER_SPACE = 36;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

const WIN_ANSI_EXTRA = new Map(
  Object.entries({
    '€': 0x80,
    '‚': 0x82,
    ƒ: 0x83,
    '„': 0x84,
    '…': 0x85,
    '†': 0x86,
    '‡': 0x87,
    ˆ: 0x88,
    '‰': 0x89,
    Š: 0x8a,
    '‹': 0x8b,
    Œ: 0x8c,
    Ž: 0x8e,
    '‘': 0x91,
    '’': 0x92,
    '“': 0x93,
    '”': 0x94,
    '•': 0x95,
    '–': 0x96,
    '—': 0x97,
    '˜': 0x98,
    '™': 0x99,
    š: 0x9a,
    '›': 0x9b,
    œ: 0x9c,
    ž: 0x9e,
    Ÿ: 0x9f,
  }),
);

const COLORS = Object.freeze({
  text: '0.13 0.12 0.14',
  muted: '0.38 0.36 0.40',
  accent: '0.80 0.42 0.30',
  line: '0.84 0.82 0.84',
});

// Converte o texto para os códigos WinAnsi. Quebras de linha viram espaço; o que a fonte não tem
// (emoji, outros alfabetos) vira "?" para o PDF continuar válido.
export function toWinAnsi(text) {
  const codes = [];
  for (const char of String(text ?? '')
    .normalize('NFC')
    .replace(/[\t\r\n]+/g, ' ')) {
    const code = char.codePointAt(0);
    if ((code >= 32 && code <= 126) || (code >= 160 && code <= 255)) codes.push(code);
    else if (WIN_ANSI_EXTRA.has(char)) codes.push(WIN_ANSI_EXTRA.get(char));
    else if (code === 0x200b || code === 0xfe0f) continue;
    else codes.push(63);
  }
  return codes;
}

export function textWidth(text, size, bold = false) {
  const widths = bold ? FONT_WIDTHS.bold : FONT_WIDTHS.regular;
  return toWinAnsi(text).reduce((sum, code) => sum + (widths[code - 32] || 556), 0) * (size / 1000);
}

// Quebra o texto em linhas que cabem na largura; palavras longas demais são cortadas.
export function wrapText(text, size, maxWidth, bold = false) {
  const words = String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
  if (!words.length) return [''];
  const lines = [];
  let line = '';
  const pushLongWord = (word) => {
    let part = '';
    for (const char of word) {
      if (part && textWidth(part + char, size, bold) > maxWidth) {
        lines.push(part);
        part = char;
      } else part += char;
    }
    return part;
  };
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (textWidth(candidate, size, bold) <= maxWidth) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    line = textWidth(word, size, bold) > maxWidth ? pushLongWord(word) : word;
  }
  lines.push(line);
  return lines;
}

const hex = (codes) => codes.map((code) => code.toString(16).padStart(2, '0')).join('');
const num = (value) => Number(value.toFixed(2)).toString();

function utf16Hex(text) {
  let out = 'FEFF';
  for (let index = 0; index < text.length; index += 1) out += text.charCodeAt(index).toString(16).padStart(4, '0');
  return out.toUpperCase();
}

function pdfDate(date) {
  const pad = (value) => String(value).padStart(2, '0');
  return `D:${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}${pad(date.getUTCHours())}${pad(
    date.getUTCMinutes(),
  )}${pad(date.getUTCSeconds())}Z`;
}

export function createPdfDocument({ title = 'Aurora', footer = '' } = {}) {
  const pages = [];
  let ops = null;
  let y = 0;

  const newPage = () => {
    ops = [];
    pages.push(ops);
    y = PAGE_HEIGHT - MARGIN;
  };
  const ensureSpace = (height) => {
    if (!ops || y - height < MARGIN + FOOTER_SPACE) newPage();
  };
  const drawText = (text, x, baseline, size, { bold = false, color = COLORS.text } = {}) => {
    ops.push(
      `BT ${color} rg /${bold ? 'F2' : 'F1'} ${num(size)} Tf ${num(x)} ${num(baseline)} Td <${hex(toWinAnsi(text))}> Tj ET`,
    );
  };
  const drawLine = (x1, y1, x2, y2, color = COLORS.line, width = 0.6) => {
    ops.push(`${color} RG ${num(width)} w ${num(x1)} ${num(y1)} m ${num(x2)} ${num(y2)} l S`);
  };

  const doc = {
    title(text, size = 20) {
      ensureSpace(size * 1.6);
      y -= size;
      drawText(text, MARGIN, y, size, { bold: true });
      y -= 8;
      drawLine(MARGIN, y, MARGIN + 56, y, COLORS.accent, 2);
      y -= 14;
      return doc;
    },
    heading(text, size = 13) {
      ensureSpace(size * 1.4 + 30);
      y -= 12 + size;
      drawText(text, MARGIN, y, size, { bold: true });
      y -= 8;
      return doc;
    },
    paragraph(text, { size = 10.5, bold = false, muted = false, gap = 6 } = {}) {
      const lineHeight = size * 1.4;
      wrapText(text, size, CONTENT_WIDTH, bold).forEach((line) => {
        ensureSpace(lineHeight);
        y -= lineHeight;
        drawText(line, MARGIN, y + size * 0.3, size, { bold, color: muted ? COLORS.muted : COLORS.text });
      });
      y -= gap;
      return doc;
    },
    bullets(items, { size = 10.5 } = {}) {
      const lineHeight = size * 1.4;
      items.forEach((item) => {
        const lines = wrapText(item, size, CONTENT_WIDTH - 14);
        lines.forEach((line, index) => {
          ensureSpace(lineHeight);
          y -= lineHeight;
          if (index === 0) drawText('•', MARGIN + 2, y + size * 0.3, size, { color: COLORS.accent });
          drawText(line, MARGIN + 14, y + size * 0.3, size);
        });
      });
      y -= 6;
      return doc;
    },
    // Pares rótulo e valor, um por linha, com um fio embaixo.
    facts(pairs, { size = 10.5 } = {}) {
      const lineHeight = size * 1.4;
      pairs.forEach(([label, value]) => {
        const valueLines = wrapText(value, size, CONTENT_WIDTH * 0.5, true);
        const labelLines = wrapText(label, size, CONTENT_WIDTH * 0.46);
        const rows = Math.max(valueLines.length, labelLines.length);
        ensureSpace(rows * lineHeight + 6);
        const top = y;
        labelLines.forEach((line, index) =>
          drawText(line, MARGIN, top - (index + 1) * lineHeight + size * 0.3, size, { color: COLORS.muted }),
        );
        valueLines.forEach((line, index) =>
          drawText(
            line,
            MARGIN + CONTENT_WIDTH - textWidth(line, size, true),
            top - (index + 1) * lineHeight + size * 0.3,
            size,
            { bold: true },
          ),
        );
        y = top - rows * lineHeight - 4;
        drawLine(MARGIN, y, MARGIN + CONTENT_WIDTH, y);
        y -= 2;
      });
      y -= 6;
      return doc;
    },
    // Tabela simples; as larguras são frações da largura útil e o cabeçalho se repete em cada página.
    table(head, rows, fractions, { size = 10 } = {}) {
      const widths = fractions.map((fraction) => fraction * CONTENT_WIDTH);
      const lineHeight = size * 1.4;
      const drawRow = (cells, bold, color) => {
        const wrapped = cells.map((cell, index) => wrapText(cell, size, widths[index] - 8, bold));
        const rowsCount = Math.max(...wrapped.map((lines) => lines.length));
        const top = y;
        let x = MARGIN;
        wrapped.forEach((lines, index) => {
          lines.forEach((line, lineIndex) =>
            drawText(line, x, top - (lineIndex + 1) * lineHeight + size * 0.3, size, { bold, color }),
          );
          x += widths[index];
        });
        y = top - rowsCount * lineHeight - 4;
        drawLine(MARGIN, y, MARGIN + CONTENT_WIDTH, y);
        y -= 2;
      };
      const headHeight = lineHeight + 8;
      ensureSpace(headHeight * 2);
      drawRow(head, true, COLORS.muted);
      rows.forEach((row) => {
        const height =
          Math.max(...row.map((cell, index) => wrapText(cell, size, widths[index] - 8).length)) * lineHeight + 6;
        if (y - height < MARGIN + FOOTER_SPACE) {
          newPage();
          drawRow(head, true, COLORS.muted);
        }
        drawRow(row, false, COLORS.text);
      });
      y -= 6;
      return doc;
    },
    space(points = 8) {
      y -= points;
      return doc;
    },
    toBytes(createdAt = new Date()) {
      if (!pages.length) newPage();
      const objects = [];
      const add = (body) => {
        objects.push(body);
        return objects.length;
      };
      const catalogId = add('');
      const pagesId = add('');
      const regularId = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
      const boldId = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
      const infoId = add(
        `<< /Title <${utf16Hex(title)}> /Producer <${utf16Hex('Aurora')}> /CreationDate (${pdfDate(createdAt)}) >>`,
      );
      const pageIds = pages.map((pageOps, index) => {
        const footerOps = [];
        const footerText = `${footer ? `${footer} · ` : ''}Página ${index + 1} de ${pages.length}`;
        footerOps.push(
          `BT ${COLORS.muted} rg /F1 8.5 Tf ${num(MARGIN)} ${num(MARGIN - 8)} Td <${hex(toWinAnsi(footerText))}> Tj ET`,
        );
        const stream = [...pageOps, ...footerOps].join('\n');
        const contentId = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
        return add(
          `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${num(PAGE_WIDTH)} ${num(PAGE_HEIGHT)}] /Resources << /Font << /F1 ${regularId} 0 R /F2 ${boldId} 0 R >> >> /Contents ${contentId} 0 R >>`,
        );
      });
      objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R /Lang (pt-BR) >>`;
      objects[pagesId - 1] =
        `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;
      // Tudo é ASCII (o texto vai em hexadecimal), então cada caractere ocupa um byte.
      let out = '%PDF-1.4\n';
      const offsets = objects.map((body, index) => {
        const offset = out.length;
        out += `${index + 1} 0 obj\n${body}\nendobj\n`;
        return offset;
      });
      const xref = out.length;
      out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
      offsets.forEach((offset) => {
        out += `${String(offset).padStart(10, '0')} 00000 n \n`;
      });
      out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R /Info ${infoId} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
      const bytes = new Uint8Array(out.length);
      for (let index = 0; index < out.length; index += 1) bytes[index] = out.charCodeAt(index);
      return bytes;
    },
  };
  return doc;
}
