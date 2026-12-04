// Small SVG charts drawn in the page (no chart library, no network). One y-axis per chart.
// Series colors come from CSS variables (--series-1, --series-2) so light and dark mode each get their own steps.
import { esc } from './format.js';

const W = 640, H = 260, M = { t: 16, r: 44, b: 34, l: 64 };

function niceScale(min, max, ticks = 5) {
  if (min === max) { max = min + 1; }
  const span = max - min;
  const step0 = span / ticks;
  const mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= ticks) || 10 * mag;
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
  const out = []; for (let v = lo; v <= hi + step / 2; v += step) out.push(v);
  return out;
}

function frame(ticks, y, fmt) {
  return ticks.map((t) => `<g class="tick"><line x1="${M.l}" x2="${W - M.r}" y1="${y(t)}" y2="${y(t)}" class="${t === 0 ? 'zero' : 'grid'}"/>
    <text x="${M.l - 8}" y="${y(t)}" dy="0.32em" text-anchor="end">${esc(fmt(t))}</text></g>`).join('');
}

function legend(series) {
  if (series.length < 2) return '';
  return `<div class="legend">${series.map((s, i) => `<span><i class="sw s${i + 1}"></i>${esc(s.name)}</span>`).join('')}</div>`;
}

// series: [{ name, values }], labels: x labels
export function lineChart({ title, labels, series, fmt, tipFmt = fmt }) {
  const all = series.flatMap((s) => s.values).filter(Number.isFinite);
  const ticks = niceScale(Math.min(0, ...all), Math.max(...all));
  const lo = ticks[0], hi = ticks.at(-1);
  const x = (i) => M.l + (labels.length === 1 ? 0 : i * (W - M.l - M.r) / (labels.length - 1));
  const y = (v) => M.t + (hi - v) / (hi - lo) * (H - M.t - M.b);
  // direct labels at the right end, nudged apart so they never overlap
  const ends = series.map((s, si) => ({ si, y: y(s.values.at(-1)) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 14) ends[i].y = ends[i - 1].y + 14;
  const endY = Object.fromEntries(ends.map((e) => [e.si, e.y]));
  const lines = series.map((s, si) => {
    const pts = s.values.map((v, i) => (Number.isFinite(v) ? `${x(i)},${y(v)}` : null)).filter(Boolean).join(' ');
    const dots = s.values.map((v, i) => (Number.isFinite(v)
      ? `<circle class="dot s${si + 1}" cx="${x(i)}" cy="${y(v)}" r="4"><title>${esc(s.name)}, ${esc(labels[i])}: ${esc(tipFmt(v))}</title></circle>` : '')).join('');
    const lastI = s.values.length - 1;
    const label = series.length <= 4 ? `<text class="direct" x="${x(lastI) + 8}" y="${endY[si]}" dy="0.32em" text-anchor="start">${esc(s.name)}</text>` : '';
    return `<polyline class="line s${si + 1}" points="${pts}"/>${dots}${label}`;
  }).join('');
  const xl = labels.map((l, i) => `<text x="${x(i)}" y="${H - 12}" text-anchor="middle">${esc(l)}</text>`).join('');
  return `<figure class="chart"><figcaption>${esc(title)}</figcaption>${legend(series)}
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">${frame(ticks, y, fmt)}<g class="xaxis">${xl}</g>${lines}</svg></figure>`;
}

export function barChart({ title, labels, series, fmt, tipFmt = fmt }) {
  const all = series.flatMap((s) => s.values).filter(Number.isFinite);
  const ticks = niceScale(Math.min(0, ...all), Math.max(0, ...all));
  const lo = ticks[0], hi = ticks.at(-1);
  const y = (v) => M.t + (hi - v) / (hi - lo) * (H - M.t - M.b);
  const band = (W - M.l - M.r) / labels.length;
  const gap = 2, bw = Math.min(56, (band * 0.6 - gap * (series.length - 1)) / series.length);
  const bars = labels.map((l, i) => series.map((s, si) => {
    const v = s.values[i]; if (!Number.isFinite(v)) return '';
    const x0 = M.l + i * band + (band - (bw * series.length + gap * (series.length - 1))) / 2 + si * (bw + gap);
    const top = Math.min(y(v), y(0)), h = Math.max(1, Math.abs(y(v) - y(0)));
    const r = Math.min(4, h / 2, bw / 2);
    // rounded only at the data end, square on the baseline
    const path = v >= 0
      ? `M${x0},${top + h} V${top + r} Q${x0},${top} ${x0 + r},${top} H${x0 + bw - r} Q${x0 + bw},${top} ${x0 + bw},${top + r} V${top + h} Z`
      : `M${x0},${top} V${top + h - r} Q${x0},${top + h} ${x0 + r},${top + h} H${x0 + bw - r} Q${x0 + bw},${top + h} ${x0 + bw},${top + h - r} V${top} Z`;
    return `<path class="bar s${si + 1}" d="${path}"><title>${esc(s.name)}, ${esc(l)}: ${esc(tipFmt(v))}</title></path>`;
  }).join('')).join('');
  const xl = labels.map((l, i) => `<text x="${M.l + i * band + band / 2}" y="${H - 12}" text-anchor="middle">${esc(l)}</text>`).join('');
  return `<figure class="chart"><figcaption>${esc(title)}</figcaption>${legend(series)}
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">${frame(ticks, y, fmt)}<g class="xaxis">${xl}</g>${bars}</svg></figure>`;
}
