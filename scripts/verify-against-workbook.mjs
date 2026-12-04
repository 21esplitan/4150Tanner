// Compares the app's engine to the numbers Excel saved in the team workbook (the cached values of its formulas).
// The client workbook is confidential and is NOT in this repository; pass its path on your own machine:
//
//   node scripts/verify-against-workbook.mjs "/path/to/1.1 CleanCar - Pleasant Grove - Site Financials FY2025-FY2026 (WACC).xlsx"
//
// Prints one line per check and only differences, never the client's numbers, unless you add --show.
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const XLSX = createRequire(import.meta.url)(path.join(here, '../vendor/xlsx.full.min.js'));
const { analyze } = await import('../js/engine/index.js');

const file = process.argv[2];
const show = process.argv.includes('--show');
if (!file || !fs.existsSync(file)) { console.error('Usage: node scripts/verify-against-workbook.mjs <workbook.xlsx> [--show]'); process.exit(2); }
const wb = XLSX.read(fs.readFileSync(file));
const R = analyze(wb, XLSX);

const cell = (sheet, addr) => { const ws = wb.Sheets[sheet]; if (!ws) throw new Error(`no ${sheet} tab`); return ws[addr]?.v; };
const years = ['G', 'H', 'I'];
const SF = 'Statement Forcasts', WS = 'Cost of Capital (WACC)', WCS = 'Working Capital (CCC)';
const checks = [
  ['IS total revenue (latest)', cell('Income Statement', 'D43'), R.A.is.cy.revenue],
  ['IS net income (latest)', cell('Income Statement', 'D241'), R.A.is.cy.netIncome],
  ['IS net income (prior)', cell('Income Statement', 'B241'), R.A.is.py.netIncome],
  ['BS total assets (latest)', cell('Balance Sheet', 'C23'), R.A.bs.cy.totalAssets],
  ['BS total liabilities (latest)', cell('Balance Sheet', 'C32'), R.A.bs.cy.totalLiabilities],
  ['BS home office funding (latest)', cell('Balance Sheet', 'C37'), R.A.bs.cy.homeOffice],
  ['BS total assets (prior)', cell('Balance Sheet', 'B23'), R.A.bs.py.totalAssets],
  ['Normalized EBITDA', cell(SF, 'D27'), R.F.base.ebitda],
  ['Normalized payables', cell(SF, 'D55'), R.F.base.payables],
  ...years.flatMap((c, i) => [
    [`Forecast revenue Y${i + 1}`, cell(SF, `${c}16`), R.F.years[i].revenue],
    [`Forecast EBITDA Y${i + 1}`, cell(SF, `${c}27`), R.F.years[i].ebitda],
    [`Forecast net income Y${i + 1}`, cell(SF, `${c}35`), R.F.years[i].netIncome],
    [`Forecast total assets Y${i + 1}`, cell(SF, `${c}53`), R.F.years[i].totalAssets],
    [`Line of credit (EFN plug) Y${i + 1}`, cell(SF, `${c}59`), R.F.years[i].loc],
    [`Cash flow from operations Y${i + 1}`, cell(SF, `${c}98`), R.F.years[i].cf.cfo],
    [`Free cash flow Y${i + 1}`, cell(SF, `${c}125`), R.F.years[i].fcf.fcf],
  ]),
  ['WACC', cell(WS, 'B93'), R.W.wacc],
  ['Cost of equity', cell(WS, 'B72'), R.W.ke],
  ['Relevered beta', cell(WS, 'B65'), R.W.bl],
  ['Unlevered beta', cell(WS, 'B61'), R.W.bu],
  ['Embedded debt rate', cell(WS, 'B78'), R.W.embedded],
  ['CCC selected', cell(WCS, 'E60'), R.WC.cols.cySelected.ccc],
  ['DIO selected', cell(WCS, 'E58'), R.WC.cols.cySelected.dio],
  ['MCW CCC FY2024', cell(WCS, 'F60'), R.WC.cols.mcw2024.ccc],
  ['Cash freed by levers', cell(WCS, 'F76'), R.WC.freed],
  ['Company-wide cash freed', cell(WCS, 'F78'), R.WC.companyWide],
  ['Fleet policy A profit', cell(WCS, 'C99'), R.WC.policies[1].profit],
  ['Fleet policy B break-even', cell(WCS, 'D102'), R.WC.policies[2].breakEven],
];

let bad = 0;
for (const [name, excel, app] of checks) {
  if (typeof excel !== 'number') { console.log(`  ?  ${name}: workbook cell has no cached number (open and save it in Excel first)`); bad++; continue; }
  const diff = Math.abs(excel - app);
  const good = diff <= Math.max(0.01, Math.abs(excel) * 1e-9);
  if (!good) bad++;
  console.log(`  ${good ? '✓' : '✗'}  ${name}${show || !good ? `: Excel ${excel}  app ${app}` : ''}`);
}
console.log(`\n${checks.length - bad} of ${checks.length} match the workbook`);
process.exit(bad ? 1 : 0);
