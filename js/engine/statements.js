// Builds the site's income statement and balance sheet for both years from the parsed raw tabs.
// Same rules as the team workbook's Income Statement and Balance Sheet tabs:
//   P&L: site + allocated overhead (already split by NetSuite on monthly car-count share). Only "Included" rows.
//   Balance sheet: site + overhead pool x the site's share of store fixed assets. Home office funding is the plug.

// Natural-sign account groups used by the forecast. Every included P&L account falls in exactly one bucket,
// so the buckets always add back to net income.
export function bucketOf(account) {
  const a = String(account);
  if (/^4/.test(a)) return 'revenue';
  if (/^51/.test(a)) return 'labor';
  if (a === '55050') return 'depreciation';           // site depreciation posted in G&A
  if (/^55/.test(a) || /^18/.test(a)) return 'chemicals';
  if (a === '60501' || a === '60502') return 'cardFees';
  if (/^60/.test(a)) return 'fixedOpex';
  if (/^65/.test(a)) return 'ga';
  if (a === '80400') return 'depreciation';
  if (a === '80300' || a === '80302') return 'interest';
  if (a === '80600') return 'tax';
  if (a === '70200' || /^703/.test(a)) return 'otherIncome';
  return 'nonRecurring'; // gains/losses on sale, rounding, implementation, old rent, debt extinguishment, old lease
}

// Accounts the workbook already treats as non-recurring. Anything else landing in that bucket is flagged as new.
export const KNOWN_NON_RECURRING = new Set(['70100', '0700', '80101', '80102', '80103', '80104', '80201', '80304', '812002']);

const PROPERTY_TAX = '60401';
const FLEET = /^430/;

function incomeStatement(accounts, yr) {
  const s = { revenue: 0, single: 0, unlimited: 0, fleet: 0, labor: 0, chemicals: 0, cardFees: 0, fixedOpex: 0, propertyTax: 0,
    ga: 0, otherIncome: 0, depreciation: 0, interest: 0, tax: 0, nonRecurring: 0, netIncome: 0 };
  for (const a of accounts) {
    if (!a.included) continue;
    const v = a[yr];
    const b = bucketOf(a.account);
    // revenue, other income and non-recurring items are shown as income (credit = positive)
    if (b === 'revenue' || b === 'otherIncome' || b === 'nonRecurring') s[b] -= v; else s[b] += v;
    if (a.account === '41011') s.single -= v;
    if (a.account === '41012') s.unlimited -= v;
    if (FLEET.test(a.account)) s.fleet -= v;
    if (a.account === PROPERTY_TAX) s.propertyTax += v;
    s.netIncome -= v;
  }
  s.otherRevenue = s.revenue - s.single - s.unlimited;
  s.costOfSales = s.labor + s.chemicals;
  s.grossProfit = s.revenue - s.costOfSales;
  s.opex = s.cardFees + s.fixedOpex;
  s.fourWall = s.grossProfit - s.opex;
  s.ebitda = s.fourWall - s.ga + s.otherIncome;
  s.ebit = s.ebitda - s.depreciation;
  return s;
}

const BS_LINES = {
  cash: 'Cash & deposits in transit',
  ar: 'Accounts receivable',
  inventory: 'Inventory & site supplies',
  prepaid: 'Prepaid expenses & deposits',
  land: 'Land',
  buildings: 'Buildings & improvements',
  equipment: 'Equipment, signs, vehicles & other',
  accumDep: 'Less: accumulated depreciation',
  rou: 'Right-of-use lease assets, net',
  deposits: 'Deposits & other assets',
  ap: 'Accounts payable',
  cards: 'Credit cards payable',
  accrued: 'Accrued liabilities & taxes',
  deferred: 'Deferred revenue (prepaid washes, washbooks, gift cards)',
  lease: 'Operating lease liabilities',
  debt: 'Notes payable & long-term debt, net',
  capital: "Owners' capital, draws & APIC",
  retained: 'Retained earnings',
};
const CREDIT_SIDE = new Set(['ap', 'cards', 'accrued', 'deferred', 'lease', 'debt', 'capital', 'retained']);
export const KNOWN_BS_LINES = new Set([...Object.values(BS_LINES), 'Intercompany - eliminated']);

function balanceSheet(accounts, yr, share) {
  const site = yr === 'py' ? 'sitePY' : 'siteCY';
  const pool = yr === 'py' ? 'poolPY' : 'poolCY';
  const b = {}; const siteOnly = {}; const poolOnly = {};
  for (const [k, line] of Object.entries(BS_LINES)) {
    let s = 0, p = 0;
    for (const a of accounts) if (a.line === line) { s += a[site]; p += a[pool]; }
    const sign = CREDIT_SIDE.has(k) ? -1 : 1;
    b[k] = sign * (s + p * share);
    siteOnly[k] = sign * s; poolOnly[k] = sign * p;
  }
  b.currentAssets = b.cash + b.ar + b.inventory + b.prepaid;
  b.grossPPE = b.buildings + b.equipment;            // depreciable assets
  b.netPPE = b.land + b.grossPPE + b.accumDep;
  b.otherAssets = b.rou + b.deposits;
  b.totalAssets = b.currentAssets + b.netPPE + b.otherAssets;
  b.payables = b.ap + b.cards;
  b.totalLiabilities = b.payables + b.accrued + b.deferred + b.lease + b.debt;
  b.homeOffice = b.totalAssets - b.totalLiabilities - b.capital - b.retained; // balancing item, as in the workbook
  b.totalEquity = b.capital + b.retained + b.homeOffice;
  b.totalLE = b.totalLiabilities + b.totalEquity;
  b.siteOnly = siteOnly; b.poolOnly = poolOnly;
  return b;
}

export function buildActuals(p) {
  return {
    site: p.site, fyPY: p.fyPY, fyCY: p.fyCY,
    is: { py: incomeStatement(p.pl.accounts, 'py'), cy: incomeStatement(p.pl.accounts, 'cy') },
    bs: { py: balanceSheet(p.bs.accounts, 'py', p.alloc.sharePY), cy: balanceSheet(p.bs.accounts, 'cy', p.alloc.shareCY) },
    cars: p.cars, alloc: p.alloc,
  };
}
