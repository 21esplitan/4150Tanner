// One call that turns a workbook into every number the app shows.
import { parseWorkbook, WorkbookError } from './parse.js';
import { buildActuals, bucketOf, KNOWN_NON_RECURRING, KNOWN_BS_LINES } from './statements.js';
import { runForecast, defaultAssumptions } from './forecast.js';
import { computeWacc } from './wacc.js';
import { computeWorkingCapital, WC_DEFAULTS } from './working-capital.js';
import { MARKET_DEFAULTS, MCW_BENCHMARK, WACC_CHOICES } from './market-data.js';

export { parseWorkbook, WorkbookError, defaultAssumptions, MARKET_DEFAULTS, MCW_BENCHMARK, WACC_CHOICES, WC_DEFAULTS };

// Data check: what the app found in the file and anything that needs a human look.
export function dataCheck(parsed, actuals) {
  const items = [];
  const add = (level, text) => items.push({ level, text });
  const { pl, bs, cars, alloc } = parsed;

  add('ok', `Site: ${parsed.site}. Fiscal years FY${parsed.fyPY} (prior) and FY${parsed.fyCY} (latest, used as the base year).`);
  add('ok', `Data_PL: ${pl.accounts.length} accounts (${pl.accounts.filter((a) => a.included).length} included, ${pl.accounts.filter((a) => !a.included).length} eliminated).`);
  add('ok', `Data_BS: ${bs.accounts.length} accounts. Balance sheet allocation share ${(alloc.sharePY * 100).toFixed(2)}% (prior) and ${(alloc.shareCY * 100).toFixed(2)}% (latest).`);
  add(cars.monthsPY === 12 && cars.monthsCY === 12 ? 'ok' : 'warn', `Car counts: ${cars.monthsPY} prior-year months and ${cars.monthsCY} latest-year months.`);

  if (!parsed.fyPY || !parsed.fyCY) add('error', 'Could not read the fiscal years from the Data_PL column headers.');
  else if (parsed.fyCY - parsed.fyPY !== 1) add('warn', `Expected consecutive fiscal years but found FY${parsed.fyPY} and FY${parsed.fyCY}.`);

  const newNonRec = pl.accounts.filter((a) => a.included && bucketOf(a.account) === 'nonRecurring' && !KNOWN_NON_RECURRING.has(a.account) && (a.py || a.cy));
  for (const a of newNonRec) add('warn', `New account ${a.account} ${a.name} was treated as non-recurring (left out of the forecast base). Check it.`);
  const unknownLines = [...new Set(bs.accounts.map((a) => a.line).filter((l) => !KNOWN_BS_LINES.has(l)))];
  for (const l of unknownLines) add('warn', `Balance sheet line "${l}" is not one the app knows; its accounts are left out and flow into home office funding.`);

  for (const yr of ['py', 'cy']) {
    const b = actuals.bs[yr];
    const diff = Math.round((b.totalAssets - b.totalLE) * 100) / 100;
    add(diff === 0 ? 'ok' : 'error', `Balance sheet ${yr === 'py' ? 'prior' : 'latest'} year balances (assets − liabilities − equity = ${diff.toFixed(2)}).`);
  }
  // A month copied from the month before is a common data-entry slip.
  const m = cars.months;
  for (let i = 1; i < m.length; i++) {
    if (m[i].passes && m[i].passes === m[i - 1].passes && m[i].companyPasses === m[i - 1].companyPasses) add('warn', `Unlimited passes for ${m[i].month} repeat ${m[i - 1].month} exactly, for the site and the company (${m[i].passes.toLocaleString()} / ${m[i].companyPasses.toLocaleString()}). The month may have been copied forward; check NetSuite.`);
  }
  if (actuals.bs.cy.payables < 0) add('info', 'Accounts payable + credit cards are negative after allocation (company pays the bills centrally). The forecast uses one month of non-labor costs instead, with the offset in home office funding.');
  if (actuals.is.cy.propertyTax < actuals.is.py.propertyTax * 0.25) add('info', 'Latest-year property tax is far below the prior year; the forecast base uses the prior-year level.');
  return items;
}

export function analyze(wb, XLSX, settings = {}) {
  return compute(parseWorkbook(wb, XLSX), settings);
}

// Re-runs every model on an already-parsed workbook (used when the user moves an assumption).
export function compute(parsed, settings = {}) {
  const A = buildActuals(parsed);
  const F = runForecast(A, settings.forecast || {});
  const market = settings.market || MARKET_DEFAULTS;
  const W = computeWacc(A, F, market, { ...WACC_CHOICES, ...(settings.wacc || {}) });
  const WC = computeWorkingCapital(A, F, W, MCW_BENCHMARK, settings.wc || {});
  return { parsed, A, F, W, WC, checks: dataCheck(parsed, A) };
}
