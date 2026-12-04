// Learning objective 2: three-year pro forma forecast with the line of credit as the EFN plug.
// Mirrors the team workbook's "Statement Forcasts" tab row for row (row numbers noted in comments).

export function defaultAssumptions(A) {
  const is = A.is, bs = A.bs;
  return {
    years: 3,
    // Revenue drivers
    passGrowth: (A.cars.carsPY + A.cars.passesPY) ? ((A.cars.carsCY + A.cars.passesCY) - (A.cars.carsPY + A.cars.passesPY)) / (A.cars.carsPY + A.cars.passesPY) : 0.05, // E9 (workbook parity; see notes)
    priceGrowth: 0.03,          // E10
    carGrowth: 0.05,            // E11
    singleGrowth: -0.01,        // E14
    otherRevenueAdd: 100000,    // E15, dollars added each year
    // Costs
    laborPerCarGrowth: 0.03,    // E17
    chemPerCarGrowth: 0,        // E19
    cardFeePct: is.cy.revenue ? is.cy.cardFees / is.cy.revenue : 0, // E22
    normalizePropertyTax: true, // D23: use the prior year's property tax (catch-up accrual removed)
    fixedOpexGrowth: null,      // E23: null = normalized CY / PY - 1, as in the workbook
    gaGrowth: 0,                // E25
    // Financing
    depRate: bs.py.grossPPE ? is.cy.depreciation / bs.py.grossPPE : 0,                          // E28
    debtRate: (bs.py.debt + bs.cy.debt) ? is.cy.interest / ((bs.py.debt + bs.cy.debt) / 2) : 0, // E30
    locRate: 0.08,              // E31
    taxRate: 0,                 // E34 (LLC: pass-through)
    distributions: 0,           // E36
    // Balance sheet drivers
    cashPct: is.cy.revenue ? bs.cy.cash / is.cy.revenue : 0,              // E42
    dso: is.cy.revenue ? bs.cy.ar / is.cy.revenue * 365 : 0,             // E44
    dio: is.cy.costOfSales ? bs.cy.inventory / is.cy.costOfSales * 365 : 0, // E45
    prepaidPct: is.cy.revenue ? bs.cy.prepaid / is.cy.revenue : 0,       // E46
    landGrowth: 0,              // E48
    capexToDep: 1,              // E49: capex as a multiple of depreciation (1 = maintain the asset base)
    leaseAssetGrowth: 0,        // E52
    payableMonths: 1,           // E55: AP + cards = this many months of non-labor costs (paid monthly)
    accruedPct: is.cy.revenue ? bs.cy.accrued / is.cy.revenue : 0,       // E56
    deferredPct: is.cy.revenue ? bs.cy.deferred / is.cy.revenue : 0,     // E57
    leaseLiabGrowth: 0,         // E58
    debtRepayment: 0,           // E60, dollars per year
    newOwnerCapital: 0,         // E62
    homeOfficeChange: 0,        // E64
  };
}

function balance(y) {
  y.currentAssets = y.cash + y.excessCash + y.ar + y.inventory + y.prepaid;
  y.netPPE = y.land + y.grossPPE + y.accumDep;
  y.totalAssets = y.currentAssets + y.netPPE + y.otherAssets;
  y.totalLiabilities = y.payables + y.accrued + y.deferred + y.lease + y.loc + y.debt;
  y.totalEquity = y.capital + y.retained + y.homeOffice;
  y.totalLE = y.totalLiabilities + y.totalEquity;
  y.check = Math.round((y.totalAssets - y.totalLE) * 100) / 100;
  y.opNWC = y.cash + y.ar + y.inventory + y.prepaid - y.payables - y.accrued - y.deferred; // row 68
}

function fromActual(is, bs, cars, passes) {
  const y = {
    passes, price: passes ? is.unlimited / passes / 12 : 0, cars,
    unlimited: is.unlimited, single: is.single, otherRevenue: is.otherRevenue, revenue: is.revenue,
    laborPerCar: cars ? is.labor / cars : 0, labor: is.labor, chemicals: is.chemicals,
    cardFees: is.cardFees, fixedOpex: is.fixedOpex, ga: is.ga, otherIncome: is.otherIncome,
    depreciation: is.depreciation, interest: is.interest, locInterest: 0, nonRecurring: is.nonRecurring, tax: is.tax,
    distributions: 0,
    cash: bs.cash, excessCash: 0, ar: bs.ar, inventory: bs.inventory, prepaid: bs.prepaid,
    land: bs.land, grossPPE: bs.grossPPE, accumDep: bs.accumDep, otherAssets: bs.otherAssets,
    payables: bs.payables, accrued: bs.accrued, deferred: bs.deferred, lease: bs.lease, loc: 0, debt: bs.debt,
    capital: bs.capital, retained: bs.retained, homeOffice: bs.homeOffice,
  };
  incomeTotals(y);
  balance(y);
  return y;
}

function incomeTotals(y) {
  y.costOfSales = y.labor + y.chemicals;
  y.grossProfit = y.revenue - y.costOfSales;
  y.fourWall = y.grossProfit - y.cardFees - y.fixedOpex;
  y.ebitda = y.fourWall - y.ga + y.otherIncome;
  y.ebit = y.ebitda - y.depreciation;
  y.ebt = y.ebit - y.interest - y.locInterest + y.nonRecurring;
  y.netIncome = y.ebt - y.tax;
  y.addToRE = y.netIncome - y.distributions;
}

export function runForecast(A, userAssumptions = {}) {
  const d = { ...defaultAssumptions(A), ...userAssumptions };
  const { is, bs, cars } = A;
  const py = fromActual(is.py, bs.py, cars.carsPY, cars.passesPY);
  const cy = fromActual(is.cy, bs.cy, cars.carsCY, cars.passesCY);

  // Normalized base (column D): one-time items out, payables on the paid-monthly basis.
  const base = { ...cy };
  if (d.normalizePropertyTax) base.fixedOpex = cy.fixedOpex - is.cy.propertyTax + is.py.propertyTax; // D23
  base.nonRecurring = 0;                                                                              // D32
  base.tax = 0; incomeTotals(base); base.tax = Math.max(0, base.ebt) * d.taxRate; incomeTotals(base);
  base.payables = (d.payableMonths / 12) * (base.chemicals + base.cardFees + base.fixedOpex + base.ga); // D55
  base.homeOffice = cy.homeOffice - (base.payables - cy.payables);                                    // D64
  balance(base);

  const fixedOpexGrowth = d.fixedOpexGrowth ?? (py.fixedOpex ? base.fixedOpex / py.fixedOpex - 1 : 0);   // E23
  const years = [];
  let p = base;
  for (let t = 1; t <= d.years; t++) {
    const y = { fy: A.fyCY + t };
    y.passes = p.passes * (1 + d.passGrowth);
    y.price = p.price * (1 + d.priceGrowth);
    y.cars = p.cars * (1 + d.carGrowth);
    y.unlimited = y.passes * y.price * 12;
    y.single = p.single * (1 + d.singleGrowth);
    y.otherRevenue = p.otherRevenue + d.otherRevenueAdd;
    y.revenue = y.unlimited + y.single + y.otherRevenue;
    y.laborPerCar = p.laborPerCar * (1 + d.laborPerCarGrowth);
    y.labor = y.cars * y.laborPerCar;
    y.chemicals = p.cars ? y.cars * (p.chemicals / p.cars) * (1 + d.chemPerCarGrowth) : 0;
    y.cardFees = y.revenue * d.cardFeePct;
    y.fixedOpex = p.fixedOpex * (1 + fixedOpexGrowth);
    y.ga = p.ga * (1 + d.gaGrowth);
    y.otherIncome = p.otherIncome;
    y.depreciation = p.grossPPE * d.depRate;        // on last year's gross depreciable assets
    y.interest = p.debt * d.debtRate;               // on last year's debt: no circular reference
    y.locInterest = p.loc * d.locRate;              // on last year's line of credit
    y.nonRecurring = 0;
    y.distributions = d.distributions;
    y.tax = 0; incomeTotals(y); y.tax = Math.max(0, y.ebt) * d.taxRate; incomeTotals(y);

    y.cash = y.revenue * d.cashPct;
    y.ar = y.revenue * d.dso / 365;
    y.inventory = (y.labor + y.chemicals) * d.dio / 365;
    y.prepaid = y.revenue * d.prepaidPct;
    y.land = p.land * (1 + d.landGrowth);
    y.capex = y.depreciation * d.capexToDep;
    y.grossPPE = p.grossPPE + y.capex;
    y.accumDep = p.accumDep - y.depreciation;
    y.otherAssets = p.otherAssets * (1 + d.leaseAssetGrowth);
    y.payables = (d.payableMonths / 12) * (y.chemicals + y.cardFees + y.fixedOpex + y.ga);
    y.accrued = y.revenue * d.accruedPct;
    y.deferred = y.revenue * d.deferredPct;
    y.lease = p.lease * (1 + d.leaseLiabGrowth);
    y.debt = Math.max(0, p.debt - d.debtRepayment);
    y.capital = p.capital + d.newOwnerCapital;
    y.retained = p.retained + y.addToRE;
    y.homeOffice = p.homeOffice + d.homeOfficeChange;

    // EFN (rows 72-74): trial balance sheet without the plug lines.
    y.trialAssets = y.cash + y.ar + y.inventory + y.prepaid + (y.land + y.grossPPE + y.accumDep) + y.otherAssets;
    y.trialLE = y.payables + y.accrued + y.deferred + y.lease + y.debt + (y.capital + y.retained + y.homeOffice);
    y.efn = y.trialAssets - y.trialLE;
    y.loc = Math.max(0, y.efn);
    y.excessCash = Math.max(0, -y.efn);
    y.newFunding = y.loc - p.loc;
    balance(y);

    // Statement of cash flows, indirect method (rows 88-115)
    const cf = {};
    cf.netIncome = y.netIncome;
    cf.depreciation = y.depreciation;
    cf.dAR = -(y.ar - p.ar);
    cf.dInventory = -(y.inventory - p.inventory);
    cf.dPrepaid = -(y.prepaid - p.prepaid);
    cf.dOtherAssets = -(y.otherAssets - p.otherAssets);
    cf.dPayables = y.payables - p.payables;
    cf.dAccrued = y.accrued - p.accrued;
    cf.dDeferred = y.deferred - p.deferred;
    cf.dLease = y.lease - p.lease;
    cf.cfo = cf.netIncome + cf.depreciation + cf.dAR + cf.dInventory + cf.dPrepaid + cf.dOtherAssets + cf.dPayables + cf.dAccrued + cf.dDeferred + cf.dLease;
    cf.capex = -((y.land + y.grossPPE + y.accumDep) - (p.land + p.grossPPE + p.accumDep) + y.depreciation);
    cf.dExcessCash = -(y.excessCash - p.excessCash);
    cf.cfi = cf.capex + cf.dExcessCash;
    cf.dLoc = y.loc - p.loc;
    cf.dDebt = y.debt - p.debt;
    cf.dCapital = y.capital - p.capital;
    cf.dHomeOffice = y.homeOffice - p.homeOffice;
    cf.distributions = -y.distributions;
    cf.reBasis = (y.retained - p.retained) - y.addToRE;
    cf.cff = cf.dLoc + cf.dDebt + cf.dCapital + cf.dHomeOffice + cf.distributions + cf.reBasis;
    cf.netChange = cf.cfo + cf.cfi + cf.cff;
    cf.beginCash = p.cash; cf.endCash = y.cash;
    cf.check = Math.round((cf.netChange - (y.cash - p.cash)) * 100) / 100;
    y.cf = cf;

    // Free cash flow to the firm (rows 119-127)
    const f = {};
    f.ebit = y.netIncome + y.interest + y.locInterest + y.tax;
    f.taxOnEbit = -Math.max(0, f.ebit) * d.taxRate;
    f.nopat = f.ebit + f.taxOnEbit;
    f.depreciation = y.depreciation;
    f.capex = cf.capex;
    f.dNWC = -(y.opNWC - p.opNWC);
    f.fcf = f.nopat + f.depreciation + f.capex + f.dNWC;
    f.crossCheck = cf.cfo + (y.interest + y.locInterest) * (1 - d.taxRate) + cf.capex - (y.cash - p.cash);
    f.check = Math.round((f.fcf - f.crossCheck) * 100) / 100;
    y.fcf = f;

    // Lender-style credit tests (rows 79-82)
    const totInt = y.interest + y.locInterest;
    y.ratios = {
      interestCover: totInt ? y.ebitda / totInt : 0,
      debtToEbitda: y.ebitda > 0 ? (y.debt + y.loc) / y.ebitda : null,
      currentRatio: (y.payables + y.accrued + y.deferred + y.loc) > 0 ? y.currentAssets / (y.payables + y.accrued + y.deferred + y.loc) : null,
      ebitdaMargin: y.revenue ? y.ebitda / y.revenue : 0,
    };
    years.push(y);
    p = y;
  }
  const checks = {
    balance: years.every((y) => y.check === 0) && base.check === 0,
    cashFlow: years.every((y) => y.cf.check === 0),
    fcf: years.every((y) => y.fcf.check === 0),
  };
  return { assumptions: { ...d, fixedOpexGrowth }, py, cy, base, years, checks };
}
