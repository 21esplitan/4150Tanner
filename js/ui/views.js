// Screen renderers. Each screen has controls (rendered once per load) and results (re-rendered when an input changes).
import { esc, money, money2, num, pct, days, mult, short, check, table } from './format.js';
import { lineChart, barChart } from './chart.js';

const FY = (y) => `FY${String(y).slice(-2)}`;

// ---------- inputs ----------
// kind: pct (shown x100), money, num, days, select, bool
export function input(path, value, kind = 'pct', o = {}) {
  const id = 'in-' + path.replace(/[^a-z0-9]/gi, '-');
  const label = `<label for="${id}">${esc(o.label || path)}${o.hint ? `<span class="hint">${esc(o.hint)}</span>` : ''}</label>`;
  if (kind === 'select') {
    return `<div class="field">${label}<select id="${id}" data-path="${path}" data-kind="text">${o.options.map((x) => `<option${x === value ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></div>`;
  }
  if (kind === 'bool') {
    return `<div class="field field-bool"><input type="checkbox" id="${id}" data-path="${path}" data-kind="bool"${value ? ' checked' : ''}>${label}</div>`;
  }
  const shown = kind === 'pct' ? +(value * 100).toFixed(4) : +(+value).toFixed(kind === 'money' ? 0 : 4);
  const unit = { pct: '%', money: '$', days: 'days', num: o.unit || '' }[kind];
  const step = o.step ?? (kind === 'pct' ? 0.1 : kind === 'money' ? 1000 : kind === 'days' ? 1 : 0.01);
  return `<div class="field">${label}<div class="inwrap${kind === 'money' ? ' pre' : ''}">${kind === 'money' ? '<span class="unit">$</span>' : ''}
    <input type="number" inputmode="decimal" id="${id}" data-path="${path}" data-kind="${kind}" value="${shown}" step="${step}">
    ${kind !== 'money' && unit ? `<span class="unit">${esc(unit)}</span>` : ''}</div></div>`;
}

const kpi = (label, value, sub = '', tone = '') => `<div class="kpi ${tone}"><div class="kpi-label">${esc(label)}</div><div class="kpi-value">${value}</div>${sub ? `<div class="kpi-sub">${sub}</div>` : ''}</div>`;

// ---------- load screen ----------
export function loadView(error = '') {
  return `<section class="load">
    <div class="drop" id="drop" tabindex="0" role="button" aria-describedby="drop-help">
      <svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true"><path d="M24 6v24m0-24-8 8m8-8 8 8M8 30v8a4 4 0 0 0 4 4h24a4 4 0 0 0 4-4v-8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>
      <h2>Open a CleanCar site workbook</h2>
      <p id="drop-help">Drop the .xlsx here or <span class="linkish">choose a file</span>. It needs the Data_PL, Data_BS, Car Counts &amp; Passes and Allocation Support tabs.</p>
      <input type="file" id="file" accept=".xlsx,.xlsm,.xls" hidden>
    </div>
    ${error ? `<div class="alert error" role="alert"><strong>That file could not be read.</strong> ${esc(error)}</div>` : ''}
    <div class="privacy">
      <h3>Your file never leaves this device</h3>
      <p>The workbook is opened and analyzed by code running in this browser tab. The app has no server, no account, no analytics and no AI service, and its security policy blocks every network request from the page. Close the tab or press <em>Clear</em> and the data is gone.</p>
      <p>No workbook handy? <a href="samples/next-year-sample.xlsx" download>Download a sample file</a> with made-up numbers in the same layout, then open it here.</p>
    </div>
  </section>`;
}

// ---------- overview ----------
export function overviewView(R) {
  const { A, F, W, WC } = R;
  const last = F.years.at(-1), first = F.years[0];
  const m = A.cars.months;
  const monthLabels = m.filter((x) => x.fy === 'CY').map((x) => x.month.split(' ')[0]);
  const cars = (fy) => m.filter((x) => x.fy === fy).map((x) => x.cars);
  const passes = (fy) => m.filter((x) => x.fy === fy).map((x) => x.passes);
  const warn = R.checks.filter((c) => c.level !== 'ok').length;

  const says = [
    `Revenue grew ${pct(A.is.cy.revenue / A.is.py.revenue - 1, 1)} to ${money(A.is.cy.revenue)} in ${FY(A.fyCY)}, led by monthly unlimited memberships (${money(A.is.cy.unlimited)}, ${pct(A.is.cy.unlimited / A.is.cy.revenue, 0)} of revenue).`,
    `The site earns ${money(F.base.ebitda)} of normalized EBITDA but carries ${money(A.bs.cy.debt)} of allocated debt costing ${money(A.is.cy.interest)} a year, so it loses money after interest and depreciation.`,
    `On the team's assumptions EBITDA grows to ${money(last.ebitda)} by ${FY(last.fy)}, but interest still exceeds it${last.ratios.interestCover < 1 ? '' : ' no longer'} (coverage ${mult(last.ratios.interestCover, 2)}). The line of credit needed to fund the gap reaches ${money(last.loc)}.`,
    `The cost of capital for a car wash with this risk is about ${pct(W.wacc, 1)} (cost of equity ${pct(W.ke, 1)}, debt ${pct(W.kd, 1)}). Projects at this site should clear that rate.`,
    `Cash conversion cycle is ${days(WC.cols.cySelected.ccc)} days vs. ${days(WC.cols.mcw2024.ccc)} at Mister Car Wash. Reaching the targets would free ${money(WC.freed)} at this site (${money(WC.companyWide)} company-wide).`,
  ];

  return `<section>
    <header class="screen-head"><h2>${esc(A.site)} — overview</h2><p>${FY(A.fyCY)} actuals (fiscal year ending September) and a three-year forecast. ${warn ? `<a href="#notes" class="pill warn">${warn} data note${warn > 1 ? 's' : ''} to review</a>` : '<span class="pill ok">Data check passed</span>'}</p></header>
    <div class="kpis">
      ${kpi(`Revenue ${FY(A.fyCY)}`, money(A.is.cy.revenue), `${pct(A.is.cy.revenue / A.is.py.revenue - 1, 1)} vs. ${FY(A.fyPY)}`)}
      ${kpi('EBITDA, normalized', money(F.base.ebitda), `${pct(F.base.ebitda / F.base.revenue, 1)} margin`)}
      ${kpi(`Net income ${FY(A.fyCY)}`, money(A.is.cy.netIncome), 'after allocated interest', A.is.cy.netIncome < 0 ? 'neg' : '')}
      ${kpi('WACC', pct(W.wacc, 2), `Ke ${pct(W.ke, 1)} · Kd ${pct(W.kd, 1)}`)}
      ${kpi('Cash conversion cycle', `${days(WC.cols.cySelected.ccc)} days`, `MCW ${days(WC.cols.mcw2024.ccc)} days`)}
      ${kpi(`Line of credit by ${FY(last.fy)}`, money(last.loc), `${money(first.loc)} in ${FY(first.fy)}`, last.loc > 0 ? 'neg' : '')}
    </div>
    <div class="card"><h3>What the numbers say</h3><ul class="says">${says.map((s) => `<li>${esc(s)}</li>`).join('')}</ul></div>
    <div class="grid2">
      ${lineChart({ title: 'Cars washed per month', labels: monthLabels, series: [{ name: FY(A.fyPY), values: cars('PY') }, { name: FY(A.fyCY), values: cars('CY') }], fmt: (v) => num(v), tipFmt: (v) => num(v) + ' cars' })}
      ${lineChart({ title: 'Unlimited members per month', labels: monthLabels, series: [{ name: FY(A.fyPY), values: passes('PY') }, { name: FY(A.fyCY), values: passes('CY') }], fmt: (v) => num(v), tipFmt: (v) => num(v) + ' passes' })}
    </div>
    <div class="grid2">
      ${barChart({ title: 'EBITDA vs. total interest', labels: [`${FY(A.fyCY)} norm.`, ...F.years.map((y) => FY(y.fy))], series: [{ name: 'EBITDA', values: [F.base.ebitda, ...F.years.map((y) => y.ebitda)] }, { name: 'Interest', values: [F.base.interest, ...F.years.map((y) => y.interest + y.locInterest)] }], fmt: short, tipFmt: money })}
      ${barChart({ title: 'Line of credit balance (EFN plug)', labels: F.years.map((y) => FY(y.fy)), series: [{ name: 'Line of credit', values: F.years.map((y) => y.loc) }], fmt: short, tipFmt: money })}
    </div>
  </section>`;
}

// ---------- forecast (LO2) ----------
export function forecastControls(R) {
  const a = R.F.assumptions, A = R.A;
  const actualPassGrowth = A.cars.passesPY ? A.cars.passesCY / A.cars.passesPY - 1 : 0;
  const g = (title, items) => `<fieldset><legend>${esc(title)}</legend>${items.join('')}</fieldset>`;
  return `<form class="controls" id="controls" onsubmit="return false">
    ${g('Revenue', [
      input('forecast.carGrowth', a.carGrowth, 'pct', { label: 'Car count growth / yr' }),
      input('forecast.passGrowth', a.passGrowth, 'pct', { label: 'Unlimited member growth / yr', hint: `Team workbook default (cars + members combined). Members alone grew ${pct(actualPassGrowth, 1)} last year.` }),
      input('forecast.priceGrowth', a.priceGrowth, 'pct', { label: 'Price per member growth / yr' }),
      input('forecast.singleGrowth', a.singleGrowth, 'pct', { label: 'Single-wash revenue growth / yr' }),
      input('forecast.otherRevenueAdd', a.otherRevenueAdd, 'money', { label: 'Other revenue added each year', step: 5000 }),
    ])}
    ${g('Costs', [
      input('forecast.laborPerCarGrowth', a.laborPerCarGrowth, 'pct', { label: 'Labor cost per car growth / yr' }),
      input('forecast.chemPerCarGrowth', a.chemPerCarGrowth, 'pct', { label: 'Chemicals per car growth / yr' }),
      input('forecast.cardFeePct', a.cardFeePct, 'pct', { label: 'Card + POS fees, % of revenue', step: 0.01 }),
      input('forecast.fixedOpexGrowth', a.fixedOpexGrowth, 'pct', { label: 'Fixed 4-wall opex growth / yr', step: 0.01 }),
      input('forecast.normalizePropertyTax', a.normalizePropertyTax, 'bool', { label: 'Use prior-year property tax in the base' }),
      input('forecast.gaGrowth', a.gaGrowth, 'pct', { label: 'Allocated G&A growth / yr' }),
    ])}
    ${g('Financing', [
      input('forecast.depRate', a.depRate, 'pct', { label: 'Depreciation, % of gross assets', step: 0.01 }),
      input('forecast.capexToDep', a.capexToDep, 'num', { label: 'Capex as a multiple of depreciation', unit: 'x', step: 0.1 }),
      input('forecast.debtRate', a.debtRate, 'pct', { label: 'Interest rate on long-term debt', step: 0.01 }),
      input('forecast.debtRepayment', a.debtRepayment, 'money', { label: 'Debt repaid each year', step: 10000 }),
      input('forecast.locRate', a.locRate, 'pct', { label: 'Line of credit rate' }),
      input('forecast.taxRate', a.taxRate, 'pct', { label: 'Income tax rate', hint: 'LLC: owners pay the tax, so 0%.' }),
      input('forecast.distributions', a.distributions, 'money', { label: 'Distributions to owners / yr', step: 10000 }),
      input('forecast.newOwnerCapital', a.newOwnerCapital, 'money', { label: 'New owner capital / yr', step: 10000 }),
    ])}
    ${g('Working capital', [
      input('forecast.cashPct', a.cashPct, 'pct', { label: 'Operating cash, % of revenue', step: 0.1 }),
      input('forecast.dso', a.dso, 'days', { label: 'Receivable days (DSO)', step: 0.5 }),
      input('forecast.dio', a.dio, 'days', { label: 'Inventory days (DIO)', step: 1 }),
      input('forecast.prepaidPct', a.prepaidPct, 'pct', { label: 'Prepaids, % of revenue', step: 0.1 }),
      input('forecast.payableMonths', a.payableMonths, 'num', { label: 'Payables, months of non-labor cost', unit: 'mo', step: 0.25 }),
      input('forecast.accruedPct', a.accruedPct, 'pct', { label: 'Accrued liabilities, % of revenue', step: 0.1 }),
      input('forecast.deferredPct', a.deferredPct, 'pct', { label: 'Deferred revenue, % of revenue', step: 0.1 }),
    ])}
  </form>`;
}

export function forecastResults(R) {
  const { F, A } = R;
  const cols = [F.py, F.cy, F.base, ...F.years];
  const head = [`${FY(A.fyPY)}<br><small>Actual</small>`, `${FY(A.fyCY)}<br><small>Actual</small>`, `${FY(A.fyCY)}<br><small>Normalized</small>`, ...F.years.map((y) => `${FY(y.fy)}<br><small>Forecast</small>`)];
  const row = (label, k, o = {}) => ({ label, values: cols.map((c) => (typeof k === 'function' ? k(c) : c[k])), ...o });
  const yrs = F.years.map((y) => FY(y.fy));
  const yrow = (label, k, o = {}) => ({ label, values: F.years.map((y) => k(y)), ...o });

  const is = table(head, [
    { section: 'Drivers' },
    row('Unlimited members (12-month average)', 'passes', { fmt: (v) => num(v, 0) }),
    row('Revenue per member per month', 'price', { fmt: money2 }),
    row('Cars washed', 'cars', { fmt: (v) => num(v, 0) }),
    { section: 'Income statement' },
    row('Monthly unlimited revenue', 'unlimited'),
    row('Single-wash revenue', 'single'),
    row('Other revenue, net', 'otherRevenue', { note: 'interior, prepaid, fleet, less refunds' }),
    row('Total revenue', 'revenue', { cls: 'total' }),
    row('Labor', 'labor'),
    row('Chemicals and site supplies', 'chemicals'),
    row('Gross profit', 'grossProfit', { cls: 'sub' }),
    row('Card and POS fees', 'cardFees'),
    row('Fixed 4-wall opex', 'fixedOpex'),
    row('4-wall operating income', 'fourWall', { cls: 'sub' }),
    row('Allocated G&A', 'ga'),
    row('Other recurring income', 'otherIncome'),
    row('EBITDA', 'ebitda', { cls: 'total' }),
    row('Depreciation', 'depreciation'),
    row('EBIT', 'ebit', { cls: 'sub' }),
    row('Interest on long-term debt', 'interest'),
    row('Interest on line of credit', 'locInterest'),
    row('Non-recurring items', 'nonRecurring'),
    row('Income tax', 'tax'),
    row('Net income', 'netIncome', { cls: 'total' }),
  ], { caption: 'Pro forma income statement' });

  const bs = table(head, [
    { section: 'Assets' },
    row('Cash (operating)', 'cash'),
    row('Excess cash', 'excessCash'),
    row('Accounts receivable', 'ar'),
    row('Inventory and site supplies', 'inventory'),
    row('Prepaid expenses', 'prepaid'),
    row('Total current assets', 'currentAssets', { cls: 'sub' }),
    row('Land', 'land'),
    row('Buildings and equipment (gross)', 'grossPPE'),
    row('Less: accumulated depreciation', 'accumDep'),
    row('Net property and equipment', 'netPPE', { cls: 'sub' }),
    row('Lease assets, deposits, other', 'otherAssets'),
    row('Total assets', 'totalAssets', { cls: 'total' }),
    { section: 'Liabilities and equity' },
    row('Accounts payable and credit cards', 'payables', { note: 'actuals as allocated; forecast = months of non-labor cost' }),
    row('Accrued liabilities and taxes', 'accrued'),
    row('Deferred revenue (prepaid washes)', 'deferred'),
    row('Operating lease liabilities', 'lease'),
    row('Line of credit (plug)', 'loc', { cls: 'plug' }),
    row('Notes payable and long-term debt', 'debt'),
    row('Total liabilities', 'totalLiabilities', { cls: 'sub' }),
    row("Owners' capital, draws and APIC", 'capital'),
    row('Retained earnings', 'retained'),
    row('Home office / intercompany funding', 'homeOffice'),
    row('Total equity', 'totalEquity', { cls: 'sub' }),
    row('Total liabilities and equity', 'totalLE', { cls: 'total' }),
    row('Balance check (must be 0)', 'check', { fmt: money2, cls: 'checkrow' }),
  ], { caption: 'Pro forma balance sheet' });

  const efn = table(yrs, [
    yrow('Trial assets (all assets except excess cash)', (y) => y.trialAssets),
    yrow('Trial liabilities and equity (all except the line of credit)', (y) => y.trialLE),
    yrow('EFN (positive = draw on the line of credit)', (y) => y.efn, { cls: 'total' }),
    yrow('New outside funding needed this year', (y) => y.newFunding),
  ], { caption: 'External financing needed (EFN)' });

  const cfs = table(yrs, [
    { section: 'Operating activities' },
    yrow('Net income', (y) => y.cf.netIncome),
    yrow('+ Depreciation', (y) => y.cf.depreciation),
    yrow('− Increase in receivables', (y) => y.cf.dAR),
    yrow('− Increase in inventory', (y) => y.cf.dInventory),
    yrow('− Increase in prepaids', (y) => y.cf.dPrepaid),
    yrow('− Increase in other assets', (y) => y.cf.dOtherAssets),
    yrow('+ Increase in payables', (y) => y.cf.dPayables),
    yrow('+ Increase in accrued liabilities', (y) => y.cf.dAccrued),
    yrow('+ Increase in deferred revenue', (y) => y.cf.dDeferred),
    yrow('+ Increase in lease liabilities', (y) => y.cf.dLease),
    yrow('Cash flow from operations', (y) => y.cf.cfo, { cls: 'sub' }),
    { section: 'Investing activities' },
    yrow('− Capital expenditures', (y) => y.cf.capex),
    yrow('− Increase in excess cash', (y) => y.cf.dExcessCash),
    yrow('Cash flow from investing', (y) => y.cf.cfi, { cls: 'sub' }),
    { section: 'Financing activities' },
    yrow('+ Increase in line of credit', (y) => y.cf.dLoc),
    yrow('+ Increase in long-term debt', (y) => y.cf.dDebt),
    yrow("+ Increase in owners' capital", (y) => y.cf.dCapital),
    yrow('+ Increase in home office funding', (y) => y.cf.dHomeOffice),
    yrow('− Distributions to owners', (y) => y.cf.distributions),
    yrow('Cash flow from financing', (y) => y.cf.cff, { cls: 'sub' }),
    yrow('Net change in cash', (y) => y.cf.netChange, { cls: 'total' }),
    yrow('Ending cash − beginning cash', (y) => y.cf.endCash - y.cf.beginCash),
    yrow('Difference (must be 0)', (y) => y.cf.check, { fmt: money2, cls: 'checkrow' }),
  ], { caption: 'Statement of cash flows (indirect method)' });

  const fcf = table(yrs, [
    yrow('EBIT', (y) => y.fcf.ebit),
    yrow('− Taxes on EBIT', (y) => y.fcf.taxOnEbit),
    yrow('NOPAT = EBIT × (1 − T)', (y) => y.fcf.nopat, { cls: 'sub' }),
    yrow('+ Depreciation', (y) => y.fcf.depreciation),
    yrow('− Capital expenditures', (y) => y.fcf.capex),
    yrow('− Increase in operating net working capital', (y) => y.fcf.dNWC),
    yrow('Free cash flow to the firm', (y) => y.fcf.fcf, { cls: 'total' }),
    yrow('Cross-check: CFO + after-tax interest + capex − Δcash', (y) => y.fcf.crossCheck),
    yrow('Difference (must be 0)', (y) => y.fcf.check, { fmt: money2, cls: 'checkrow' }),
  ], { caption: 'Free cash flow' });

  const ratios = table(yrs, [
    yrow('EBITDA / total interest', (y) => y.ratios.interestCover, { fmt: (v) => mult(v, 2) }),
    yrow('Total debt / EBITDA', (y) => y.ratios.debtToEbitda, { fmt: (v) => mult(v, 1) }),
    yrow('Current ratio', (y) => y.ratios.currentRatio, { fmt: (v) => mult(v, 2) }),
    yrow('EBITDA margin', (y) => y.ratios.ebitdaMargin, { fmt: (v) => pct(v, 1) }),
  ], { caption: 'Credit tests (lender view)' });

  return `<div class="checks">${check(F.checks.balance, 'Balance sheet balances')}${check(F.checks.cashFlow, 'Cash flow ties to cash')}${check(F.checks.fcf, 'FCF cross-check ties')}</div>
    ${is}${bs}${efn}${ratios}${cfs}${fcf}`;
}

// ---------- WACC (LO1) ----------
export function waccControls(R, settings) {
  const c = settings.wacc, m = settings.market;
  const mi = (key, label) => input(`market.${key}.value`, m[key].value, key === 'evEbitda' ? 'num' : 'pct', { label, hint: `${m[key].source}, ${m[key].asOf}`, unit: 'x', step: key === 'evEbitda' ? 0.5 : 0.01 });
  return `<form class="controls" id="controls" onsubmit="return false">
    <fieldset><legend>Analyst choices</legend>
      ${input('wacc.rf', c.rf, 'select', { label: 'Risk-free rate', options: ['10-year', '20-year'] })}
      ${input('wacc.erp', c.erp, 'select', { label: 'Market risk premium', options: ['Trailing', 'Cash yield', '10-yr CF'] })}
      ${input('wacc.betaSource', c.betaSource, 'select', { label: 'Pure-play beta from', options: ['MCW', 'Average'] })}
      ${input('wacc.weights', c.weights, 'select', { label: 'Target capital structure from', options: ['MCW', 'Average'] })}
      ${input('wacc.kd', c.kd, 'select', { label: 'Pre-tax cost of debt', options: ['Single-B', 'BB', 'Embedded'] })}
      ${input('wacc.compsTax', c.compsTax, 'pct', { label: "Comparables' tax rate (unlevering)" })}
      ${input('wacc.tax', c.tax, 'pct', { label: 'CleanCar tax rate', hint: 'LLC pass-through: 0%' })}
      ${input('wacc.premium', c.premium, 'pct', { label: 'Size / private-company premium' })}
    </fieldset>
    <fieldset><legend>Market data (public, refresh before use)</legend>
      ${mi('rf10', '10-year Treasury')}${mi('rf20', '20-year Treasury')}
      ${mi('erpTrailing', 'ERP: trailing 12-month')}${mi('erpCash', 'ERP: cash yield')}${mi('erp10yr', 'ERP: 10-year CF average')}
      ${mi('yieldBB', 'BB high-yield effective yield')}${mi('yieldB', 'Single-B high-yield effective yield')}${mi('evEbitda', 'Car wash EV / EBITDA')}
    </fieldset>
    <fieldset><legend>Comparable companies (beta, $mm)</legend>
      ${m.comps.map((x, i) => `<div class="comp"><strong>${esc(x.ticker)}</strong><span class="hint">${esc(x.name)}, ${esc(x.asOf)}</span>
        ${input(`market.comps.${i}.beta`, x.beta, 'num', { label: 'Beta', step: 0.01 })}
        ${input(`market.comps.${i}.equity`, x.equity, 'num', { label: 'Market cap', step: 10 })}
        ${input(`market.comps.${i}.debt`, x.debt, 'num', { label: 'Total debt', step: 10 })}</div>`).join('')}
    </fieldset>
  </form>`;
}

export function waccResults(R) {
  const W = R.W, A = R.A;
  const hf = [(v) => num(v, 2), (v) => num(v, 0), (v) => num(v, 0), (v) => num(v, 3), (v) => num(v, 4)];
  const hamada = table(['Levered β', 'Market cap ($mm)', 'Debt ($mm)', 'D / E', 'Unlevered β'], [
    ...W.comps.map((x) => ({ label: `${x.name} (${x.ticker})`, values: [x.beta, x.equity, x.debt, x.de, x.bu], fmt: hf })),
    { label: 'Average of the four', values: [W.comps.reduce((s, x) => s + x.beta, 0) / W.comps.length, W.comps.reduce((s, x) => s + x.equity, 0) / W.comps.length, W.comps.reduce((s, x) => s + x.debt, 0) / W.comps.length, null, W.avgBu], fmt: hf, cls: 'sub' },
  ], { caption: 'Pure-play beta: Hamada unlevering βU = βL / (1 + (1 − T) D/E)' });

  const build = table(['Value'], [
    { label: 'Unlevered beta (selected)', values: [W.bu], fmt: (v) => num(v, 4) },
    { label: 'Target D / V', values: [W.wd], fmt: (v) => pct(v, 2) },
    { label: 'Target D / E', values: [W.de], fmt: (v) => num(v, 4) },
    { label: 'Relevered beta = βU (1 + (1 − T) D/E)', values: [W.bl], fmt: (v) => num(v, 4), cls: 'sub' },
    { label: 'Risk-free rate', values: [W.rf], fmt: pct },
    { label: 'Market risk premium', values: [W.erp], fmt: pct },
    { label: 'Cost of equity = rf + β × MRP + premium', values: [W.ke], fmt: pct, cls: 'sub' },
    { label: 'Pre-tax cost of debt (market yield)', values: [W.kd], fmt: pct },
    { label: 'After-tax cost of debt', values: [W.kdAT], fmt: pct },
    { label: 'Memo: embedded rate on the site loans', values: [W.embedded], fmt: pct, note: 'rejected: old rates, not today\'s cost' },
    { label: 'WACC = wD × Kd (1 − T) + wE × Ke', values: [W.wacc], fmt: pct, cls: 'total' },
  ], { caption: 'CAPM, cost of debt and WACC' });

  const weights = table(['Debt', 'Equity or value', 'D / V'], W.weightBases.map((b, i) => ({ label: b.basis + (i === 1 ? ' ($mm)' : ''), values: [b.debt, b.value, b.dv], fmt: [i === 1 ? (v) => num(v, 0) : money, i === 1 ? (v) => num(v, 0) : money, (v) => pct(v, 1)] })), { caption: 'Capital structure weights: why market (target) weights' });

  const comps = table(['β', 'Ke', 'After-tax Kd', 'D / V', 'WACC'], W.compWacc.map((x) => ({ label: `${x.name}`, values: [x.beta, x.ke, x.kdAT, x.dv, x.wacc], fmt: (v) => (v > 0.9 ? num(v, 2) : pct(v, 2)) })), { caption: "Each public comparable's own WACC (BB debt, 25% tax)" });

  const s = W.sens;
  const s1 = table(s.betaByErp.cols.map(([n, v]) => `${esc(n)}<br><small>${pct(v)}</small>`), s.betaByErp.rows.map((r) => ({ label: r.label, values: r.values, fmt: pct })), { caption: 'Sensitivity: WACC by beta source and market risk premium', firstCol: 'Unlevered beta from' });
  const s2 = table(s.weightByKd.cols.map(([n, v]) => `${esc(n)}<br><small>${pct(v)}</small>`), s.weightByKd.rows.map((r) => ({ label: pct(r.label, 1), values: r.values, fmt: pct })), { caption: 'Sensitivity: WACC by target D/V and cost of debt', firstCol: 'Target D/V' });
  const s3 = table(s.taxByRf.cols.map(([n, v]) => `${esc(n)}<br><small>${pct(v)}</small>`), s.taxByRf.rows.map((r) => ({ label: `Tax ${pct(r.label, 0)}`, values: r.values, fmt: pct })), { caption: 'Sensitivity: WACC by tax rate and risk-free rate' });
  const s4 = table(['WACC'], s.premium.map((r) => ({ label: `Premium ${pct(r.label, 0)}`, values: [r.value], fmt: pct })), { caption: 'Sensitivity: size / private-company premium' });

  return `<div class="kpis">
      ${kpi('WACC', pct(W.wacc), 'base case')}${kpi('Cost of equity', pct(W.ke), `β ${num(W.bl, 3)}`)}${kpi('Cost of debt (pre-tax)', pct(W.kd), `after tax ${pct(W.kdAT)}`)}${kpi('Target D / V', pct(W.wd, 1), `βU ${num(W.bu, 3)}`)}
    </div>
    <div class="checks">${check(W.checks.weightsSum, 'Weights add to 100%')}${check(W.checks.hamadaRoundTrip, 'Hamada round trip')}${check(W.checks.waccBetween, 'WACC between Kd and Ke')}${check(W.checks.keAboveKd, 'Ke above Kd')}${check(W.checks.releveredAtLeastUnlevered, 'βL ≥ βU')}</div>
    ${build}${hamada}${weights}
    <p class="note">${W.weightBases[3].dv ? `Site debt of ${money(A.bs.cy.debt)} is ${mult(W.weightBases[3].dv, 1)} the site's value at normalized EBITDA × the market multiple (${money(W.weightBases[3].value)})` : `Normalized EBITDA is not positive, so the site has no meaningful market value`}, so its own book or market weights are meaningless. The app uses the pure-play target structure instead.</p>
    ${comps}
    <div class="grid2 tables">${s1}${s2}${s3}${s4}</div>`;
}

// ---------- working capital (LO3) ----------
export function wcControls(R, settings) {
  const o = R.WC.opts;
  const pol = o.policies;
  return `<form class="controls" id="controls" onsubmit="return false">
    <fieldset><legend>Basis and targets</legend>
      ${input('wc.dioBasis', o.dioBasis, 'select', { label: 'Inventory days basis', options: ['Reported', 'Site-only'] })}
      ${input('wc.dpoBasis', o.dpoBasis, 'select', { label: 'Payable days basis', options: ['Normalized', 'Reported', 'Site-only'] })}
      ${input('wc.targetDSO', o.targetDSO, 'days', { label: 'Target DSO', step: 0.5 })}
      ${input('wc.targetDIO', o.targetDIO, 'days', { label: 'Target DIO' })}
      ${input('wc.targetDPO', o.targetDPO, 'days', { label: 'Target DPO' })}
      ${input('wc.rateBasis', o.rateBasis, 'select', { label: 'Value cash freed at', options: ['LOC', 'WACC'] })}
    </fieldset>
    <fieldset><legend>Fleet credit policy assumptions</legend>
      ${pol.map((p, i) => `<div class="comp"><strong>${esc(p.name)}</strong>
        ${i ? input(`wc.policies.${i}.days`, p.days, 'days', { label: 'Collection days' }) : ''}
        ${i ? input(`wc.policies.${i}.salesChange`, p.salesChange, 'pct', { label: 'Change in fleet sales', step: 1 }) : ''}
        ${i ? input(`wc.policies.${i}.discountShare`, p.discountShare, 'pct', { label: 'Share taking 2% discount', step: 5 }) : ''}
        ${input(`wc.policies.${i}.badDebt`, p.badDebt, 'pct', { label: 'Bad debts, % of sales', step: 0.5 })}</div>`).join('')}
    </fieldset>
  </form>`;
}

export function wcResults(R) {
  const C = R.WC, A = R.A;
  const c = C.cols;
  const metrics = table([`${FY(A.fyPY)} reported`, `${FY(A.fyCY)} reported`, `${FY(A.fyCY)} site-only`, `${FY(A.fyCY)} selected`, 'MCW FY24', 'MCW FY23'],
    [['DSO', 'dso'], ['DIO', 'dio'], ['DPO', 'dpo'], ['Cash conversion cycle', 'ccc'], ['Memo: prepaid-membership float', 'float']].map(([l, k]) => ({
      label: l, values: ['pyReported', 'cyReported', 'cySiteOnly', 'cySelected', 'mcw2024', 'mcw2023'].map((x) => c[x][k]), fmt: days, cls: k === 'ccc' ? 'total' : '' })),
    { caption: 'Days and the cash conversion cycle (CCC = DSO + DIO − DPO)' });
  const gaps = table(['Pleasant Grove', 'MCW', 'Gap (days)', 'Daily base', 'Cash tied up'], [
    ...C.gaps.map((g) => ({ label: g.measure, values: [g.site, g.mcw, g.gap, g.daily, g.cash], fmt: [days, days, days, money, money] })),
    { label: 'Total cash tied up vs. MCW', values: [null, null, null, null, C.gapTotal], fmt: money, cls: 'total' },
  ], { caption: 'Benchmark gaps against Mister Car Wash' });
  const levers = table(['Current days', 'Target days', 'Current balance', 'Target balance', 'Cash freed', 'Saved / yr'], [
    ...C.levers.map((l) => ({ label: l.name, values: [l.cur, l.tgt, l.curBal, l.tgtBal, l.freed, l.saved], fmt: [days, days, money, money, money, money] })),
    { label: 'Total', values: [null, null, null, null, C.freed, C.saved], fmt: money, cls: 'total' },
    { label: 'Company-wide equivalent (site ÷ allocation share)', values: [null, null, null, null, C.companyWide, C.companyWideSaved], fmt: money },
  ], { caption: `Managing the levers (cash freed valued at ${pct(C.rate, 2)})` });
  const pol = C.policies;
  const credit = table(pol.map((p) => esc(p.name)), [
    { label: 'Collection period (days)', values: pol.map((p) => p.days), fmt: days },
    { label: 'Fleet sales', values: pol.map((p) => p.sales) },
    { label: 'Fleet receivables', values: pol.map((p) => p.recv) },
    { label: 'Contribution (sales × (1 − variable cost))', values: pol.map((p) => p.contribution) },
    { label: '− Discounts given', values: pol.map((p) => p.discounts) },
    { label: '− Bad debts', values: pol.map((p) => p.badDebts) },
    { label: '− Cost of carrying receivables', values: pol.map((p) => p.carrying) },
    { label: 'Annual profit from fleet accounts', values: pol.map((p) => p.profit), cls: 'total' },
    { label: 'Change vs. current terms', values: pol.map((p) => p.change) },
    { label: 'Cash freed from receivables', values: pol.map((p) => p.cashFreed) },
    { label: 'Break-even fleet sales change', values: pol.map((p) => p.breakEven), fmt: (v) => pct(v, 1) },
  ], { caption: 'Credit policy: fleet accounts (the only sales on account)' });

  return `<div class="kpis">
      ${kpi('Cash conversion cycle', `${days(c.cySelected.ccc)} days`, `MCW ${days(c.mcw2024.ccc)}`)}
      ${kpi('DSO · DIO · DPO', `${days(c.cySelected.dso)} · ${days(c.cySelected.dio)} · ${days(c.cySelected.dpo)}`, 'days')}
      ${kpi('Cash freed at targets', money(C.freed), `${money(C.saved)} / yr saved`)}
      ${kpi('Best fleet policy', esc(C.best.name), `fleet pays in ${days(C.fleetDays)} days today`)}
    </div>
    <div class="checks">${check(C.checks.inventoryTies, 'Inventory = site + allocated warehouse')}${check(C.checks.payablesTie, 'Payables tie to Data_BS')}${check(C.checks.cccIdentity, 'CCC identity')}${check(C.checks.leversTie, 'Levers tie')}</div>
    ${metrics}
    <p class="note">Reported payables come out negative, ${money(A.bs.cy.payables)}, because the company pays bills centrally and the allocation moves those payments to the site. Site-only payables never clear (${money(C.sitePay)}). The selected basis uses one month of non-labor costs (${money(C.normPay)}), the same assumption as the forecast.</p>
    ${gaps}${levers}${credit}
    <p class="note">Skipping a 2/10 net 30 discount costs a fleet customer ${pct(C.ear, 2)} a year (EAR = (1 + 2/98)<sup>365/20</sup> − 1), so many will take it.</p>`;
}

// ---------- notes ----------
export function notesView(R) {
  const icon = { ok: '✓', warn: '!', error: '✗', info: 'i' };
  return `<section>
    <header class="screen-head"><h2>Data check and method notes</h2></header>
    <div class="card"><h3>What the app found in this file</h3><ul class="datacheck">${R.checks.map((c) => `<li class="${c.level}"><span aria-hidden="true">${icon[c.level]}</span> ${esc(c.text)}</li>`).join('')}</ul></div>
    <div class="card prose">
      <h3>How the numbers are built</h3>
      <p><strong>Statements.</strong> The app reads the raw tabs, not the formatted ones. Income statement = site accounts + allocated company overhead (NetSuite splits overhead by each month's share of company car count). Balance sheet = site balances + company pool × the site's share of store fixed assets (Allocation Support). Home office / intercompany funding is the balancing item. Columns are found by their header text, so next year's export works if the tab layout stays the same.</p>
      <p><strong>Forecast (LO2).</strong> Revenue is built from cars, unlimited members and price; labor and chemicals scale per car; card fees scale with revenue. The latest year is normalized first: one-time items removed, property tax set to the prior-year level (the latest year had a catch-up credit), and payables set to one month of non-labor costs because the allocated balance is negative. Interest is charged on the prior year's balances, so there is no circular reference. The line of credit is the plug: EFN = trial assets − trial liabilities and equity.</p>
      <p><strong>Cost of capital (LO1).</strong> No public pure-play car wash remains, so the beta comes from Mister Car Wash's last trading data (May 2026), unlevered with Hamada and relevered at MCW's market-value capital structure. CAPM gives the cost of equity; the single-B high-yield index stands in for the market yield to maturity on CleanCar's debt. The site's own weights are not usable: allocated debt is about ten times the site's value at a 10x EBITDA multiple.</p>
      <p><strong>Working capital (LO3).</strong> DSO, DIO and DPO use revenue and cost of sales. Inventory includes the site's share of the company warehouse because that is real cash tied up. Mister Car Wash FY2024 is the benchmark (its FY2025 cost of revenue is blank in the course file).</p>
      <h3>What we are still unsure about</h3>
      <ol>
        <li>Unlimited member growth: the team workbook's default (cell E9) uses combined cars + members growth (${pct(R.F.assumptions.passGrowth, 1)}). Members alone grew ${pct(R.A.cars.passesCY / R.A.cars.passesPY - 1, 1)}, which is not sustainable. Change it on the Forecast screen.</li>
        <li>Allocated debt and interest dominate the result. The site loses money because of debt allocated by fixed-asset share, not because of its operations.</li>
        <li>Market inputs (Treasury yields, ERP, high-yield indexes, betas) are typed from public sources with dates and must be refreshed before each use.</li>
        <li>Fleet credit-policy inputs (sales lost, discount take-up, bad debts) are assumptions, not data.</li>
      </ol>
      <h3>Privacy</h3>
      <p>Nothing you open is uploaded. The page's Content Security Policy sets <code>connect-src 'none'</code>, so the browser itself refuses any network request the page might try to make. The service worker only caches the app's own files so it works offline.</p>
    </div>
  </section>`;
}
