// Imagem de resumo para compartilhar (mês ou ano). Só conta tarefas, hábitos e conquistas: nunca valores em dinheiro.
const MAX_ROWS = 4;

export function shareCardModel({ title = '', highlights = [] } = {}) {
  const rows = highlights
    .filter((row) => Array.isArray(row) && row[0] && row[1])
    .slice(0, MAX_ROWS)
    .map(([value, text]) => ({ value: String(value), text: String(text) }));
  return { title: String(title), rows };
}

const cssVar = (name, fallback) => {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
};

// Desenha em um canvas 1080x1350 (formato de post) e devolve o canvas.
export function drawShareCard(model) {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  const bg = cssVar('--bg', '#ffffff');
  const ink = cssVar('--ink', '#2b1a13');
  const accent = cssVar('--accent', '#b5472f');
  const font = 'system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = accent;
  ctx.font = `600 44px ${font}`;
  ctx.fillText('aurora', 90, 140);
  ctx.fillStyle = ink;
  ctx.font = `700 76px ${font}`;
  ctx.fillText(model.title, 90, 300);
  const step = (1350 - 460 - 220) / Math.max(1, model.rows.length);
  model.rows.forEach((row, index) => {
    const y = 460 + index * step;
    ctx.fillStyle = accent;
    ctx.font = `800 150px ${font}`;
    ctx.fillText(row.value, 90, y + 130);
    ctx.fillStyle = ink;
    ctx.font = `500 44px ${font}`;
    ctx.fillText(row.text, 90, y + 190);
  });
  ctx.fillStyle = ink;
  ctx.globalAlpha = 0.6;
  ctx.font = `500 36px ${font}`;
  ctx.fillText('aurora-rotinas.com.br', 90, 1270);
  ctx.globalAlpha = 1;
  return canvas;
}

export function shareCardBlob(model) {
  return new Promise((resolve) => drawShareCard(model).toBlob(resolve, 'image/png'));
}
