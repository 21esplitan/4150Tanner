// Reads a CleanCar site workbook into plain data.
// Works from the raw tabs (Data_PL, Data_BS, Car Counts & Passes, Allocation Support), located by
// header text and labels rather than fixed cell addresses, so next year's file in the same layout also works.
// `XLSX` is the SheetJS library (window.XLSX in the browser, the npm package in Node).

export class WorkbookError extends Error {}

const norm = (v) => String(v ?? '').trim().toLowerCase();
const num = (v) => {
  if (typeof v === 'number') return v;
  if (v === null || v === undefined || v === '') return 0;
  const n = Number(String(v).replace(/[$,\s]/g, ''));
  return Number.isFinite(n) ? n : 0;
};

function sheetRows(wb, XLSX, name) {
  const actual = wb.SheetNames.find((s) => norm(s) === norm(name));
  if (!actual) throw new WorkbookError(`The workbook has no "${name}" tab.`);
  return XLSX.utils.sheet_to_json(wb.Sheets[actual], { header: 1, defval: null, raw: true });
}

function findHeader(rows, firstCell) {
  const i = rows.findIndex((r) => norm(r[0]) === norm(firstCell));
  if (i < 0) throw new WorkbookError(`Could not find the "${firstCell}" header row.`);
  return i;
}

function colIndex(header, test, what) {
  const i = header.findIndex((h) => test(norm(h)));
  if (i < 0) throw new WorkbookError(`Could not find the ${what} column.`);
  return i;
}

// "Site CY Oct25-Sep26" -> 2026 ; "Site 9/30/2026" -> 2026
function yearFrom(label) {
  const s = String(label ?? '');
  let m = s.match(/sep\s*-?\s*(\d{2,4})\b/i);
  if (m) return m[1].length === 2 ? 2000 + Number(m[1]) : Number(m[1]);
  m = s.match(/\d{1,2}\/\d{1,2}\/(\d{4})/);
  if (m) return Number(m[1]);
  return null;
}

function parsePL(wb, XLSX) {
  const rows = sheetRows(wb, XLSX, 'Data_PL');
  const h = findHeader(rows, 'Key');
  const header = rows[h];
  const c = {
    key: 0,
    acct: colIndex(header, (x) => x === 'account', 'Account'),
    name: colIndex(header, (x) => x === 'account name', 'Account name'),
    sitePY: colIndex(header, (x) => x.startsWith('site py'), 'Site PY'),
    siteCY: colIndex(header, (x) => x.startsWith('site cy'), 'Site CY'),
    allocPY: colIndex(header, (x) => x.startsWith('allocated py'), 'Allocated PY'),
    allocCY: colIndex(header, (x) => x.startsWith('allocated cy'), 'Allocated CY'),
    treat: colIndex(header, (x) => x === 'treatment', 'Treatment'),
  };
  const accounts = [];
  for (let i = h + 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r[c.key] || r[c.acct] === null) continue;
    const treatment = String(r[c.treat] ?? '');
    accounts.push({
      key: String(r[c.key]),
      account: String(r[c.acct]).trim(),
      name: String(r[c.name] ?? ''),
      included: norm(treatment) === 'included',
      treatment,
      // natural sign: debit +, credit -. Site + allocated overhead = what the site's P&L carries.
      py: num(r[c.sitePY]) + num(r[c.allocPY]),
      cy: num(r[c.siteCY]) + num(r[c.allocCY]),
    });
  }
  if (!accounts.length) throw new WorkbookError('Data_PL has no account rows.');
  return {
    accounts,
    fyPY: yearFrom(header[c.sitePY]),
    fyCY: yearFrom(header[c.siteCY]),
  };
}

function parseBS(wb, XLSX) {
  const rows = sheetRows(wb, XLSX, 'Data_BS');
  const h = findHeader(rows, 'Account');
  const header = rows[h];
  const sites = header.map((x, i) => [norm(x), i]).filter(([x]) => x.startsWith('site '));
  const pools = header.map((x, i) => [norm(x), i]).filter(([x]) => x.startsWith('overhead pool'));
  if (sites.length < 2 || pools.length < 2) throw new WorkbookError('Data_BS needs two Site and two Overhead pool columns.');
  const c = {
    acct: 0,
    name: colIndex(header, (x) => x === 'account name', 'Account name'),
    line: colIndex(header, (x) => x === 'balance sheet line', 'Balance sheet line'),
    sitePY: sites[0][1], siteCY: sites[1][1], poolPY: pools[0][1], poolCY: pools[1][1],
  };
  const accounts = [];
  for (let i = h + 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r[c.line]) continue; // skips the total row
    accounts.push({
      account: String(r[c.acct] ?? '').trim(),
      name: String(r[c.name] ?? ''),
      line: String(r[c.line]).trim(),
      sitePY: num(r[c.sitePY]), siteCY: num(r[c.siteCY]),
      poolPY: num(r[c.poolPY]), poolCY: num(r[c.poolCY]),
    });
  }
  return { accounts, datePY: String(header[c.sitePY]).replace(/^site\s*/i, ''), dateCY: String(header[c.siteCY]).replace(/^site\s*/i, '') };
}

function parseAllocation(wb, XLSX) {
  const rows = sheetRows(wb, XLSX, 'Allocation Support');
  let sitePY = 0, siteCY = 0, totPY = null, totCY = null;
  for (const r of rows) {
    const label = norm(r[0]);
    if (label.startsWith('site fixed assets - ')) { sitePY += num(r[1]); siteCY += num(r[2]); }
    if (label.startsWith('total fixed assets')) { totPY = num(r[1]); totCY = num(r[2]); }
  }
  if (!totPY || !totCY) throw new WorkbookError('Allocation Support is missing the total store fixed assets row.');
  return { sitePY, siteCY, totalPY: totPY, totalCY: totCY, sharePY: sitePY / totPY, shareCY: siteCY / totCY };
}

function parseCarCounts(wb, XLSX) {
  const rows = sheetRows(wb, XLSX, 'Car Counts & Passes');
  const h = findHeader(rows, 'Month');
  const header = rows[h];
  const c = {
    month: 0,
    fy: colIndex(header, (x) => x === 'fiscal year', 'Fiscal year'),
    cars: colIndex(header, (x) => x === 'site car count', 'Site car count'),
    coCars: colIndex(header, (x) => x === 'company car count', 'Company car count'),
    passes: colIndex(header, (x) => x === 'site unlimited passes', 'Site unlimited passes'),
    coPasses: colIndex(header, (x) => x === 'company unlimited passes', 'Company unlimited passes'),
  };
  const months = [];
  for (let i = h + 1; i < rows.length; i++) {
    const r = rows[i];
    const fy = String(r[c.fy] ?? '').trim().toUpperCase();
    if (fy !== 'PY' && fy !== 'CY') continue;
    months.push({ month: String(r[c.month]), fy, cars: num(r[c.cars]), companyCars: num(r[c.coCars]), passes: num(r[c.passes]), companyPasses: num(r[c.coPasses]) });
  }
  const sum = (fy, k) => months.filter((m) => m.fy === fy).reduce((s, m) => s + m[k], 0);
  const avg = (fy, k) => { const m = months.filter((x) => x.fy === fy); return m.length ? sum(fy, k) / m.length : 0; };
  return {
    months,
    carsPY: sum('PY', 'cars'), carsCY: sum('CY', 'cars'),
    passesPY: avg('PY', 'passes'), passesCY: avg('CY', 'passes'),
    monthsPY: months.filter((m) => m.fy === 'PY').length, monthsCY: months.filter((m) => m.fy === 'CY').length,
  };
}

function siteName(wb, XLSX) {
  try {
    const rows = sheetRows(wb, XLSX, 'Data_PL');
    const m = String(rows[0][0] ?? '').split(' - ').slice(1).join(' - ').trim();
    return m || 'CleanCar site';
  } catch { return 'CleanCar site'; }
}

export function parseWorkbook(wb, XLSX) {
  const pl = parsePL(wb, XLSX);
  const bs = parseBS(wb, XLSX);
  const alloc = parseAllocation(wb, XLSX);
  const cars = parseCarCounts(wb, XLSX);
  const fyCY = pl.fyCY ?? yearFrom(bs.dateCY);
  const fyPY = pl.fyPY ?? (fyCY ? fyCY - 1 : null);
  return { site: siteName(wb, XLSX), fyPY, fyCY, pl, bs, alloc, cars };
}
