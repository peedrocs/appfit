// Gráfico de linha simples em SVG (sem bibliotecas).
import { h, fmtShortDate } from './ui.js';

export function lineChart(points, { yFmt = (v) => String(v), invert = false, height = 190 } = {}) {
  if (!points.length) return h('p', { class: 'muted small' }, 'Sem dados ainda.');
  points = [...points].sort((a, b) => a.x - b.x);
  const W = 340, H = height, pl = 46, pr = 12, pt = 12, pb = 24;
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  let x0 = Math.min(...xs), x1 = Math.max(...xs);
  if (x0 === x1) { x0 -= 86400000; x1 += 86400000; }
  let y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (y0 === y1) { y0 -= Math.abs(y0) * 0.1 || 1; y1 += Math.abs(y1) * 0.1 || 1; }
  const padY = (y1 - y0) * 0.12;
  y0 -= padY; y1 += padY;

  const X = (x) => pl + ((x - x0) / (x1 - x0)) * (W - pl - pr);
  const Y = (y) => {
    const f = (y - y0) / (y1 - y0);
    return invert ? pt + f * (H - pt - pb) : H - pb - f * (H - pt - pb);
  };

  let svg = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">`;
  for (let i = 0; i <= 3; i++) {
    const v = y0 + ((y1 - y0) * i) / 3;
    const y = Y(v).toFixed(1);
    svg += `<line class="grid" x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}"/>`;
    svg += `<text class="axis" x="${pl - 6}" y="${(+y + 3).toFixed(1)}" text-anchor="end">${yFmt(v)}</text>`;
  }
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(' ');
  svg += `<path class="line" d="${d}"/>`;
  for (const p of points) svg += `<circle class="pt" cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="3.5"/>`;
  svg += `<text class="axis" x="${pl}" y="${H - 6}">${fmtShortDate(points[0].x)}</text>`;
  if (points.length > 1) {
    svg += `<text class="axis" x="${W - pr}" y="${H - 6}" text-anchor="end">${fmtShortDate(points[points.length - 1].x)}</text>`;
  }
  svg += '</svg>';
  const box = h('div', { class: 'chart' });
  box.innerHTML = svg;
  return box;
}

// Mini-gráfico sem eixos, para listas.
export function sparkline(values, { w = 80, hgt = 28 } = {}) {
  const box = h('div', { class: 'spark' });
  if (values.length < 2) return box;
  const min = Math.min(...values), max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * (w - 4) + 2).toFixed(1)},${(hgt - 3 - ((v - min) / span) * (hgt - 6)).toFixed(1)}`);
  const up = values[values.length - 1] >= values[0];
  box.innerHTML = `<svg viewBox="0 0 ${w} ${hgt}" width="${w}" height="${hgt}"><polyline points="${pts.join(' ')}" fill="none" stroke="${up ? 'var(--green)' : 'var(--red)'}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
  return box;
}
