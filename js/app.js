// App shell: open a workbook, route between screens, keep the analyst's settings, re-run the models.
// The workbook is read with SheetJS (window.XLSX, bundled in /vendor) and never leaves this tab.
import { parseWorkbook, compute, WorkbookError, MARKET_DEFAULTS, WACC_CHOICES, WC_DEFAULTS } from './engine/index.js';
import * as V from './ui/views.js';
import { esc, tableToCsv } from './ui/format.js';

const $ = (s, el = document) => el.querySelector(s);
const main = $('#main');
const SCREENS = {
  overview: { title: 'Overview' },
  forecast: { title: 'Forecast', lo: 'LO2', controls: V.forecastControls, results: V.forecastResults, key: 'forecast' },
  wacc: { title: 'Cost of capital', lo: 'LO1', controls: V.waccControls, results: V.waccResults, key: 'wacc' },
  wc: { title: 'Working capital', lo: 'LO3', controls: V.wcControls, results: V.wcResults, key: 'wc' },
  notes: { title: 'Data & notes' },
};

const freshSettings = () => ({ forecast: {}, wacc: { ...WACC_CHOICES }, market: structuredClone(MARKET_DEFAULTS), wc: structuredClone(WC_DEFAULTS) });
const state = { parsed: null, fileName: '', settings: freshSettings(), R: null };

// ---------- loading ----------
async function openFile(file) {
  if (!file) return;
  try {
    const buf = await file.arrayBuffer();
    const wb = window.XLSX.read(buf, { type: 'array' });
    state.parsed = parseWorkbook(wb, window.XLSX);
    state.fileName = file.name;
    state.settings = freshSettings();
    recompute();
    document.body.classList.add('loaded');
    if (!location.hash || location.hash === '#load') location.hash = '#overview'; else route();
  } catch (e) {
    console.error(e);
    const msg = e instanceof WorkbookError ? e.message : 'It does not look like a CleanCar site workbook (or it is damaged).';
    main.innerHTML = V.loadView(msg);
    bindLoad();
  }
}

function recompute() {
  state.R = compute(state.parsed, state.settings);
  $('#filename').textContent = state.fileName ? `${state.parsed.site} · ${state.fileName}` : '';
}

function clearAll() {
  state.parsed = null; state.R = null; state.fileName = ''; state.settings = freshSettings();
  document.body.classList.remove('loaded');
  $('#filename').textContent = '';
  location.hash = '#load';
  route();
}

// ---------- routing ----------
function route() {
  const name = location.hash.replace('#', '') || 'load';
  document.querySelectorAll('nav a').forEach((a) => a.setAttribute('aria-current', a.hash === '#' + name ? 'page' : 'false'));
  if (!state.R || name === 'load' || !SCREENS[name]) {
    main.innerHTML = V.loadView();
    bindLoad();
    return;
  }
  const s = SCREENS[name];
  if (name === 'overview') main.innerHTML = V.overviewView(state.R);
  else if (name === 'notes') main.innerHTML = V.notesView(state.R);
  else {
    main.innerHTML = `<section><header class="screen-head"><h2>${esc(s.title)} <span class="lo">${s.lo}</span></h2>
      <p>Change any input; every table updates. <button type="button" class="link" id="reset">Reset this screen to defaults</button></p></header>
      <div class="split"><aside>${s.controls(state.R, state.settings)}</aside><div id="results">${s.results(state.R, state.settings)}</div></div></section>`;
    $('#controls').addEventListener('change', onInput);
    $('#reset').addEventListener('click', () => { resetScreen(s.key); route(); });
  }
  main.focus({ preventScroll: true });
}

function resetScreen(key) {
  const f = freshSettings();
  if (key === 'wacc') { state.settings.wacc = f.wacc; state.settings.market = f.market; } else state.settings[key] = f[key];
  recompute();
}

// ---------- inputs ----------
function setPath(obj, path, value) {
  const parts = path.split('.');
  let o = obj;
  for (let i = 0; i < parts.length - 1; i++) o = o[parts[i]] ??= {};
  o[parts.at(-1)] = value;
}

function onInput(e) {
  const el = e.target;
  if (!el.dataset.path) return;
  const kind = el.dataset.kind;
  let v;
  if (kind === 'bool') v = el.checked;
  else if (kind === 'text') v = el.value;
  else {
    v = parseFloat(el.value);
    if (!Number.isFinite(v)) { el.setAttribute('aria-invalid', 'true'); return; }
    el.removeAttribute('aria-invalid');
    if (kind === 'pct') v /= 100;
  }
  setPath(state.settings, el.dataset.path, v);
  recompute();
  const name = location.hash.replace('#', '');
  $('#results').innerHTML = SCREENS[name].results(state.R, state.settings);
}

function bindLoad() {
  const drop = $('#drop'), file = $('#file');
  if (!drop) return;
  drop.addEventListener('click', () => file.click());
  drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } });
  file.addEventListener('change', () => openFile(file.files[0]));
  ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, () => drop.classList.remove('over')));
  drop.addEventListener('drop', (e) => { e.preventDefault(); openFile(e.dataTransfer.files[0]); });
}

// ---------- export ----------
function exportCsv() {
  const tables = [...main.querySelectorAll('table')];
  if (!tables.length) return;
  const csv = tables.map((t) => (t.caption ? `"${t.caption.textContent}"\n` : '') + tableToCsv(t)).join('\n\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = `cleancar-${location.hash.replace('#', '') || 'export'}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------- start ----------
window.addEventListener('hashchange', route);
$('#btn-print').addEventListener('click', () => window.print());
$('#btn-csv').addEventListener('click', exportCsv);
$('#btn-clear').addEventListener('click', clearAll);
$('#btn-open').addEventListener('click', () => { location.hash = '#load'; });
document.addEventListener('dragover', (e) => e.preventDefault());
document.addEventListener('drop', (e) => { e.preventDefault(); if (e.dataTransfer.files[0]) openFile(e.dataTransfer.files[0]); });

let deferredInstall = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstall = e; $('#btn-install').hidden = false; });
$('#btn-install').addEventListener('click', async () => { if (!deferredInstall) return; deferredInstall.prompt(); await deferredInstall.userChoice; deferredInstall = null; $('#btn-install').hidden = true; });

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('Offline mode unavailable:', e));
}
// Opened from the OS (installed app registered as an .xlsx handler)
if ('launchQueue' in window) window.launchQueue.setConsumer(async (p) => { if (p.files?.length) openFile(await p.files[0].getFile()); });

if (!window.XLSX) main.innerHTML = '<div class="alert error">The spreadsheet reader did not load. Reload the page.</div>';
else route();
