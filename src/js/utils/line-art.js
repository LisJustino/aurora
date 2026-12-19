// Traço desenhado da marca: linhas finas e raminhos de folhas, usados na landing e nas telas de conta.

export const stroke = (d, delay = 0, className = 'landing-draw') =>
  `<path class="${className}" pathLength="1"${delay ? ` style="--draw-delay:${delay}ms"` : ''} d="${d}"/>`;

const round1 = (value) => Math.round(value * 10) / 10;

function bezierPoint(t, a, b, c, d) {
  const u = 1 - t;
  const point = (i) => u ** 3 * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t ** 3 * d[i];
  const slope = (i) => 3 * u * u * (b[i] - a[i]) + 6 * u * t * (c[i] - b[i]) + 3 * t * t * (d[i] - c[i]);
  return { x: round1(point(0)), y: round1(point(1)), angle: (Math.atan2(slope(1), slope(0)) * 180) / Math.PI };
}

const leaf = (x, y, angle, scale, delay, className) =>
  `<g transform="translate(${x} ${y}) rotate(${round1(angle)}) scale(${scale})">${stroke(
    'M0 0C7-9 21-9 28 0C21 9 7 9 0 0Z',
    delay,
    className,
  )}${stroke('M3 0H22', delay + 120, className)}</g>`;

// Raminho de folhas em traço, como nas referências da marca.
export function branch(length, leaves, bend, delay, className = 'landing-draw') {
  const a = [0, 0];
  const b = [length * 0.22 * bend, -length * 0.32];
  const c = [-length * 0.16 * bend, -length * 0.7];
  const d = [length * 0.12 * bend, -length];
  let out = stroke(`M${a}C${b} ${c} ${d}`, delay, className);
  for (let i = 0; i < leaves; i += 1) {
    const t = 0.2 + (i / (leaves - 1)) * 0.74;
    const point = bezierPoint(t, a, b, c, d);
    const side = i % 2 ? 1 : -1;
    out += leaf(point.x, point.y, point.angle + side * 52, round1(1.2 - t * 0.5), delay + 250 + i * 110, className);
  }
  const tip = bezierPoint(1, a, b, c, d);
  return out + leaf(tip.x, tip.y, tip.angle, 0.6, delay + 250 + leaves * 110, className);
}
