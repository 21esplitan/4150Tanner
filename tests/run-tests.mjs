// Automated checks. Run with:  node tests/run-tests.mjs
// 1) Synthetic next-year workbooks (several seeds and fiscal years) open without errors and every model check passes.
// 2) The parser finds columns by header text (works when columns are moved).
// 3) Hand-checked finance formulas (Hamada, CAPM, EAR, MCW cash conversion cycle).
// 4) Clear error messages for a wrong file.
// The real client workbook is never committed; to compare against it, see scripts/verify-against-workbook.mjs.
import { createRequire } from 'module';
import path from 'path';
import os from 'os';
import fs from 'fs';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const XLSX = createRequire(import.meta.url)(path.join(here, '../vendor/xlsx.full.min.js'));
const { analyze, WorkbookError, MARKET_DEFAULTS, MCW_BENCHMARK } = await import('../js/engine/index.js');
const { computeWorkingCapital } = await import('../js/engine/working-capital.js');

let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log(`  ✓ ${name}`); } catch (e) { fail++; console.log(`  ✗ ${name}\n      ${e.message}`); } };
const eq = (a, b, tol = 1e-6, msg = '') => { if (Math.abs(a - b) > tol) throw new Error(`${msg} expected ${b}, got ${a}`); };
const ok = (c, msg) => { if (!c) throw new Error(msg); };

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cleancar-'));
const make = (seed, fy) => {
  const f = path.join(tmp, `sample-${seed}-${fy}.xlsx`);
  execFileSync('node', [path.join(here, '../scripts/make-test-workbook.mjs'), f, String(seed), String(fy)], { stdio: 'pipe' });
  return XLSX.read(fs.readFileSync(f));
};

console.log('Next-year workbooks (synthetic, same layout)');
for (const [seed, fy] of [[4150, 2027], [7, 2027], [99, 2028], [2024, 2030]]) {
  t(`seed ${seed}, FY${fy}: opens, years detected, all checks pass`, () => {
    const R = analyze(make(seed, fy), XLSX);
    eq(R.A.fyCY, fy, 0, 'latest fiscal year'); eq(R.A.fyPY, fy - 1, 0, 'prior fiscal year');
    ok(!R.checks.some((c) => c.level === 'error'), 'data check reported an error: ' + R.checks.filter((c) => c.level === 'error').map((c) => c.text).join('; '));
    ok(R.F.checks.balance && R.F.checks.cashFlow && R.F.checks.fcf, 'forecast checks failed');
    ok(Object.values(R.W.checks).every(Boolean), 'WACC checks failed');
    ok(Object.values(R.WC.checks).every(Boolean), 'working-capital checks failed');
    eq(R.F.years.length, 3, 0, 'forecast years');
    eq(R.F.years[0].fy, fy + 1, 0, 'first forecast year');
    // EFN identity: the plug closes the balance sheet every year
    for (const y of R.F.years) eq(y.totalAssets, y.totalLE, 0.01, `FY${y.fy} assets = L&E`);
    // Statements tie: buckets add back to GL net income
    const s = R.A.is.cy;
    eq(s.ebitda - s.depreciation - s.interest + s.nonRecurring - s.tax, s.netIncome, 0.01, 'IS buckets');
  });
}

console.log('Layout robustness');
t('Data_PL columns found by header text after reordering', () => {
  const wb = make(4150, 2027);
  const base = analyze(wb, XLSX);
  const ws = wb.Sheets.Data_PL;
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null });
  const order = [0, 1, 2, 7, 4, 3, 6, 5]; // move Treatment and swap PY/CY pairs
  wb.Sheets.Data_PL = XLSX.utils.aoa_to_sheet(rows.map((r) => (r.length >= 8 ? order.map((i) => r[i]) : r)));
  const moved = analyze(wb, XLSX);
  eq(moved.A.is.cy.netIncome, base.A.is.cy.netIncome, 0.001, 'net income after moving columns');
  eq(moved.A.is.py.revenue, base.A.is.py.revenue, 0.001, 'prior revenue after moving columns');
});
t('Sheet name match ignores case and stray spaces', () => {
  const wb = make(4150, 2027);
  const i = wb.SheetNames.indexOf('Data_BS');
  wb.SheetNames[i] = 'data_bs '; wb.Sheets['data_bs '] = wb.Sheets.Data_BS; delete wb.Sheets.Data_BS;
  ok(analyze(wb, XLSX).A.bs.cy.totalAssets > 0, 'balance sheet not read');
});
t('A workbook without Data_PL gives a plain-English error', () => {
  const wb = make(4150, 2027);
  wb.SheetNames = wb.SheetNames.filter((n) => n !== 'Data_PL'); delete wb.Sheets.Data_PL;
  try { analyze(wb, XLSX); throw new Error('no error thrown'); } catch (e) { ok(e instanceof WorkbookError && /Data_PL/.test(e.message), e.message); }
});

console.log('Finance formulas (hand-checked)');
const R = analyze(make(4150, 2027), XLSX);
t('Hamada: MCW βU = 1.29 / (1 + 0.75 × 1750/2340) = 0.82645', () => eq(R.W.comps[0].bu, 1.29 / (1 + 0.75 * 1750 / 2340), 1e-12) || eq(R.W.comps[0].bu, 0.826448, 1e-6));
t('CAPM at defaults: Ke = 5.07% + 1.44452 × 4.62% = 11.744%', () => eq(R.W.ke, 0.0507 + R.W.bl * 0.0462, 1e-12) || eq(R.W.ke, 0.117437, 1e-6));
t('WACC at defaults = 10.467% (0% tax, single-B debt)', () => eq(R.W.wacc, 0.104670, 1e-6));
t('MCW FY2024 CCC = −30.2 days', () => eq(R.WC.cols.mcw2024.ccc, -30.207353, 1e-5));
t('EAR of 2/10 net 30 = 44.585%', () => eq(R.WC.ear, 0.4458529, 1e-6));
t('Changing the tax rate to 25% lowers WACC (interest tax shield)', () => {
  const R2 = analyze(make(4150, 2027), XLSX, { wacc: { tax: 0.25 } });
  ok(R2.W.wacc < R.W.wacc, `${R2.W.wacc} !< ${R.W.wacc}`);
});
t('Higher membership price growth lowers the line of credit needed', () => {
  const R2 = analyze(make(4150, 2027), XLSX, { forecast: { priceGrowth: 0.06 } });
  ok(R2.F.years.at(-1).loc < R.F.years.at(-1).loc, 'LOC did not fall');
});
t('Working-capital levers: cash freed = sum of balance changes', () => {
  const W = computeWorkingCapital(R.A, R.F, R.W, MCW_BENCHMARK, { targetDIO: 10 });
  eq(W.freed, W.levers[0].curBal - W.levers[0].tgtBal + W.levers[1].curBal - W.levers[1].tgtBal + W.levers[2].tgtBal - W.levers[2].curBal, 0.01);
});
t('Market data ships with sources and dates', () => {
  for (const k of ['rf10', 'rf20', 'erpTrailing', 'yieldB', 'yieldBB']) ok(MARKET_DEFAULTS[k].source && MARKET_DEFAULTS[k].asOf, k);
});

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
