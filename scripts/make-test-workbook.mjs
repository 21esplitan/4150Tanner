// Builds a synthetic "next year" CleanCar workbook: the same raw-tab layout as the real export,
// fiscal years rolled forward one year (FY2026 prior, FY2027 latest), and made-up amounts.
// Nothing here comes from the client's numbers; only the chart-of-accounts structure is reused.
//
//   node scripts/make-test-workbook.mjs [output.xlsx] [seed] [fyLatest]
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const XLSX = createRequire(import.meta.url)(path.join(here, '../vendor/xlsx.full.min.js'));
const coa = JSON.parse(fs.readFileSync(path.join(here, '../tests/fixtures/chart-of-accounts.json'), 'utf8'));

const out = process.argv[2] || path.join(here, '../samples/next-year-sample.xlsx');
let seed = Number(process.argv[3] || 4150);
const FY = Number(process.argv[4] || 2027);
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const between = (a, b) => Math.round((a + rnd() * (b - a)) * 100) / 100;
const yy = (y) => String(y).slice(-2);

// Rough annual size of each kind of P&L account (natural sign applied below).
function plAmount(acct) {
  const a = String(acct);
  if (a === '41012') return between(700000, 950000);
  if (a === '41011') return between(150000, 260000);
  if (/^4[12]/.test(a)) return between(0, 60000);
  if (/^43/.test(a)) return between(2000, 15000);
  if (/^45/.test(a)) return -between(100, 9000);          // refunds are debits on revenue
  if (a === '51101') return between(330000, 420000);
  if (/^51/.test(a)) return between(0, 35000);
  if (/^55|^18/.test(a)) return a === '55101' ? between(40000, 55000) : between(0, 4000);
  if (a === '60501' || a === '60502') return between(15000, 40000);
  if (a === '60601') return between(60000, 80000);
  if (a === '60401') return between(30000, 50000);
  if (/^60/.test(a)) return between(0, 12000);
  if (a === '65201') return between(50000, 70000);
  if (/^65/.test(a)) return between(0, 9000);
  if (a === '80400') return between(380000, 460000);
  if (a === '80300') return between(250000, 330000);
  if (a === '80302') return between(150000, 230000);
  if (/^70/.test(a)) return between(0, 3000);
  return between(0, 5000);
}
const isIncome = (a) => /^4|^70/.test(String(a));

// ---------- Data_PL ----------
const pl = [
  ['P&L source data by GL account - #21 Pleasant Grove (SYNTHETIC TEST DATA)'],
  ['Made-up amounts in the same layout as the NetSuite export, natural sign (debit +, credit -). For testing only.'],
  [],
  ['Key', 'Account', 'Account name', `Site PY Oct${yy(FY - 2)}-Sep${yy(FY - 1)}`, `Site CY Oct${yy(FY - 1)}-Sep${yy(FY)}`, 'Allocated PY', 'Allocated CY', 'Treatment'],
];
const tot = { inc: [0, 0, 0, 0], elim: [0, 0, 0, 0] };
for (const [key, acct, name, treatment] of coa.pl) {
  const included = treatment === 'Included';
  let sitePY = 0, siteCY = 0, alPY = 0, alCY = 0;
  if (included) {
    const sign = isIncome(acct) ? -1 : 1;
    const base = plAmount(acct);
    const corporate = /^65|^803|^80400/.test(acct);      // mostly allocated from overhead
    const growth = 1 + between(-0.08, 0.15);
    if (corporate) { alPY = sign * base * 0.9; alCY = sign * base * 0.9 * growth; sitePY = sign * base * 0.1; siteCY = sign * base * 0.1 * growth; }
    else { sitePY = sign * base; siteCY = sign * base * growth; }
  } else {
    alPY = between(-20000, 60000); alCY = between(-20000, 60000);
  }
  const r = [sitePY, siteCY, alPY, alCY].map((v) => Math.round(v * 100) / 100);
  r.forEach((v, i) => { (included ? tot.inc : tot.elim)[i] += v; });
  pl.push([key, acct, name, ...r, treatment]);
}
pl.push([null, 'Total included (natural sign)', null, ...tot.inc]);
pl.push([null, 'Total eliminated (natural sign)', null, ...tot.elim]);
pl.push([null, 'Total per NetSuite GL', null, ...tot.inc.map((v, i) => v + tot.elim[i])]);

// ---------- Data_BS ----------
// Sizes per balance-sheet line: [site low, site high, pool low, pool high], natural sign (credit lines negative).
const bsSize = {
  'Cash & deposits in transit': [5000, 40000, 800000, 2500000], 'Accounts receivable': [0, 0, 50000, 200000],
  'Inventory & site supplies': [500, 2500, 20000, 60000], 'Prepaid expenses & deposits': [0, 3000, 50000, 200000],
  'Land': [1100000, 1200000, 0, 0], 'Buildings & improvements': [1000000, 1500000, 0, 1000000],
  'Equipment, signs, vehicles & other': [100000, 200000, 0, 2000000], 'Less: accumulated depreciation': [-1200000, -800000, -4000000, -1000000],
  'Right-of-use lease assets, net': [0, 5000, 0, 100000], 'Deposits & other assets': [0, 500, 0, 30000],
  'Accounts payable': [-50000, -10000, 0, 400000], 'Credit cards payable': [-40000, -5000, 0, 400000],
  'Accrued liabilities & taxes': [-5000, -500, -400000, -100000], 'Deferred revenue (prepaid washes, washbooks, gift cards)': [-40000, -20000, -400000, -100000],
  'Operating lease liabilities': [-5000, 0, -100000, 0], 'Notes payable & long-term debt, net': [0, 0, -12000000, -6000000],
  "Owners' capital, draws & APIC": [0, 0, -300000, 300000], 'Retained earnings': [0, 0, -2000000, 2000000], 'Intercompany - eliminated': [0, 0, -500000, 500000],
};
const bs = [
  ['Balance sheet source data - #21 Pleasant Grove (SYNTHETIC TEST DATA)'],
  ['Made-up balances in the same layout as the NetSuite export, natural sign (debit +, credit -). For testing only.'],
  [],
  ['Account', 'Account name', 'Balance sheet line', `Site 9/30/${FY - 1}`, `Site 9/30/${FY}`, `Overhead pool 9/30/${FY - 1}`, `Overhead pool 9/30/${FY}`],
];
const bsTot = [0, 0, 0, 0];
for (const [acct, name, line] of coa.bs) {
  const [s0, s1, p0, p1] = bsSize[line] || [0, 0, 0, 0];
  const r = [between(s0, s1), between(s0, s1), between(p0, p1), between(p0, p1)];
  r.forEach((v, i) => { bsTot[i] += v; });
  bs.push([acct, name, line, ...r]);
}
bs.push(['Total (natural sign)', null, null, ...bsTot]);

// ---------- Car Counts & Passes ----------
const months = ['Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep'];
const season = [0.9, 0.65, 0.65, 0.7, 0.75, 0.8, 0.85, 1, 1.15, 1.2, 1.1, 1];
const cc = [
  ['Monthly car counts & unlimited passes - #21 Pleasant Grove (SYNTHETIC TEST DATA)'],
  ['Made-up statistics in the same layout as the NetSuite statistical journals. For testing only.'],
  [],
  ['Month', 'Fiscal year', 'Site car count', 'Company car count', 'Site share of cars (overhead allocation %)', 'Site unlimited passes', 'Company unlimited passes', 'Site share of passes', 'Unlimited passes per 100 cars'],
];
let passes = Math.round(between(2100, 2400));
for (const [fy, flag] of [[FY - 1, 'PY'], [FY, 'CY']]) {
  months.forEach((m, i) => {
    const year = i < 3 ? fy - 1 : fy;
    const cars = Math.round(8000 * season[i] * between(0.9, 1.1) * (flag === 'CY' ? 1.05 : 1));
    const co = Math.round(cars * between(30, 40));
    passes = Math.round(passes * between(0.99, 1.025));
    const coP = Math.round(passes * between(36, 40));
    cc.push([`${m} ${year}`, flag, cars, co, cars / co, passes, coP, passes / coP, passes / cars * 100]);
  });
}
cc.push([`PY total Oct${yy(FY - 2)}-Sep${yy(FY - 1)}`]);
cc.push([`CY total Oct${yy(FY - 1)}-Sep${yy(FY)}`]);

// ---------- Allocation Support ----------
const siteA = [between(8e6, 9e6), between(7.5e6, 8.5e6)];
const al = [
  ['Overhead allocation support - #21 Pleasant Grove (SYNTHETIC TEST DATA)'],
  [],
  ['1. Balance sheet allocation basis - share of total store fixed assets'],
  [null, `9/30/${FY - 1}`, `9/30/${FY}`],
  ['Site fixed assets - #1021 Pleasant Grove (CleanCar)', between(10000, 20000), between(10000, 20000)],
  ['Site fixed assets - #2021 Pleasant Grove - Affiliate 1 (Affiliate 1)', ...siteA],
  ['Site fixed assets, total', null, null],
  ['Total fixed assets - all store locations (#10xx + #20xx)', between(1.4e8, 1.6e8), between(1.3e8, 1.5e8)],
  ['Site share of fixed assets (balance sheet allocation %)', null, null],
];

const readme = [
  ['SYNTHETIC TEST WORKBOOK'],
  [`Fiscal years FY${FY - 1} (prior) and FY${FY} (latest). Every amount is random. Generated by scripts/make-test-workbook.mjs (seed ${process.argv[3] || 4150}).`],
  ['Used to prove the app reads a next-year file in the same layout without errors.'],
];

const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(readme), 'Read me');
XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(cc), 'Car Counts & Passes');
XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(al), 'Allocation Support');
XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(pl), 'Data_PL');
XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(bs), 'Data_BS');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
console.log(`Wrote ${out} (FY${FY - 1} / FY${FY}, seed ${process.argv[3] || 4150})`);
