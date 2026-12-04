// Number formatting and small HTML helpers. Everything from the workbook is escaped before it reaches the page.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const fmt0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const fmt2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const neg = (v, s) => (v < -0.0049 ? `(${s})` : s);
export const money = (v) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : Math.abs(v) < 0.5 ? '–' : neg(v, '$' + fmt0.format(Math.abs(v))));
export const money2 = (v) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : neg(v, '$' + fmt2.format(Math.abs(v))));
export const num = (v, d = 0) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }).format(v));
export const pct = (v, d = 2) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : `${(v * 100).toFixed(d)}%`);
export const days = (v) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toFixed(1));
export const mult = (v, d = 1) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : `${v.toFixed(d)}x`);
export const short = (v) => {
  if (!Number.isFinite(v)) return '—';
  const a = Math.abs(v), s = v < 0 ? '−' : '';
  if (a >= 1e6) return `${s}$${(a / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `${s}$${(a / 1e3).toFixed(0)}K`;
  return `${s}$${a.toFixed(0)}`;
};

export const check = (ok, label) => `<span class="check ${ok ? 'ok' : 'bad'}" role="status">${ok ? '✓' : '✗'} ${esc(label)}</span>`;

// rows: [{ label, values, fmt, cls, note }] ; header: array of column labels
export function table(header, rows, { caption = '', firstCol = '' } = {}) {
  const head = `<tr><th scope="col">${esc(firstCol)}</th>${header.map((h) => `<th scope="col">${h}</th>`).join('')}</tr>`;
  const body = rows.map((r) => {
    if (r.section) return `<tr class="section"><th scope="row" colspan="${header.length + 1}">${esc(r.section)}</th></tr>`;
    const f = (i) => (Array.isArray(r.fmt) ? r.fmt[i] : r.fmt) || money;
    const cells = r.values.map((v, i) => `<td>${typeof v === 'string' ? esc(v) : f(i)(v)}</td>`).join('');
    return `<tr class="${r.cls || ''}"><th scope="row">${esc(r.label)}${r.note ? `<span class="rownote">${esc(r.note)}</span>` : ''}</th>${cells}</tr>`;
  }).join('');
  return `<div class="table-wrap"><table>${caption ? `<caption>${esc(caption)}</caption>` : ''}<thead>${head}</thead><tbody>${body}</tbody></table></div>`;
}

// Rows of a table as CSV text (for the export button).
export function tableToCsv(tableEl) {
  return [...tableEl.querySelectorAll('tr')].map((tr) => [...tr.children].map((c) => {
    const t = c.textContent.replace(/\s+/g, ' ').trim();
    return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  }).join(',')).join('\n');
}
