// Learning objective 1: WACC for a private company. Pure-play beta (Hamada unlever / relever), CAPM,
// market yield-to-maturity proxy for the cost of debt, and target market-value weights.
// Mirrors the team workbook's "Cost of Capital (WACC)" tab.

export function computeWacc(A, F, market, choices) {
  const c = choices, m = market;
  const rf = c.rf === '20-year' ? m.rf20.value : m.rf10.value;
  const erp = c.erp === 'Cash yield' ? m.erpCash.value : c.erp === '10-yr CF' ? m.erp10yr.value : m.erpTrailing.value;

  const comps = m.comps.map((x) => {
    const de = x.equity ? x.debt / x.equity : 0;
    const bu = x.beta / (1 + (1 - c.compsTax) * de);
    return { ...x, de, dv: x.debt / (x.equity + x.debt), bu };
  });
  const avg = (k) => comps.reduce((s, x) => s + x[k], 0) / comps.length;
  const mcw = comps.find((x) => x.ticker === 'MCW') || comps[0];
  const avgDV = avg('debt') / (avg('equity') + avg('debt'));

  const bu = c.betaSource === 'Average' ? avg('bu') : mcw.bu;
  const wd = c.weights === 'Average' ? avgDV : mcw.dv;
  const we = 1 - wd;
  const de = wd / we;
  const bl = bu * (1 + (1 - c.tax) * de);
  const ke = rf + bl * erp + c.premium;

  const embedded = (A.bs.py.debt + A.bs.cy.debt) ? A.is.cy.interest / ((A.bs.py.debt + A.bs.cy.debt) / 2) : 0;
  const kd = c.kd === 'BB' ? m.yieldBB.value : c.kd === 'Embedded' ? embedded : m.yieldB.value;
  const kdAT = kd * (1 - c.tax);
  const wacc = wd * kdAT + we * ke;

  // One-formula WACC used by the sensitivity tables: change one input, hold the rest at the base case.
  const w = (o = {}) => {
    const p = { wd, kd, tax: c.tax, rf, bu, erp, premium: c.premium, ...o };
    const blx = p.bu * (1 + (1 - p.tax) * (p.wd / (1 - p.wd)));
    return p.wd * p.kd * (1 - p.tax) + (1 - p.wd) * (p.rf + blx * p.erp + p.premium);
  };

  const ebitdaBase = F.base.ebitda, ebitdaLast = F.years.at(-1).ebitda;
  const bookEquity = A.bs.cy.totalEquity, debt = A.bs.cy.debt;
  const weightBases = [
    { basis: 'Target: pure-play market values (selected)', debt: null, value: null, dv: wd },
    { basis: 'Average of the four comparables (market values)', debt: avg('debt'), value: avg('equity'), dv: avgDV },
    { basis: `Site book values, ${A.bs ? 'latest year-end' : ''}`, debt, value: bookEquity, dv: debt / (debt + bookEquity) },
    { basis: 'Site at value: debt vs. normalized EBITDA x multiple', debt, value: ebitdaBase * m.evEbitda.value, dv: ebitdaBase > 0 ? debt / (ebitdaBase * m.evEbitda.value) : null },
    { basis: `Site at value using FY${F.years.at(-1).fy} forecast EBITDA`, debt, value: ebitdaLast * m.evEbitda.value, dv: ebitdaLast > 0 ? debt / (ebitdaLast * m.evEbitda.value) : null },
  ];

  const compWacc = comps.map((x) => {
    const kex = rf + x.beta * erp;
    const kdx = m.yieldBB.value * (1 - c.compsTax);
    return { ticker: x.ticker, name: x.name, beta: x.beta, ke: kex, kdAT: kdx, dv: x.dv, wacc: x.dv * kdx + (1 - x.dv) * kex };
  });

  const sens = {
    betaByErp: {
      cols: [['Cash yield', m.erpCash.value], ['Trailing', m.erpTrailing.value], ['10-yr CF', m.erp10yr.value]],
      rows: [...comps.map((x) => [x.name, x.bu]), ['Average of the four', avg('bu')]].map(([n, b]) => ({ label: n, values: [m.erpCash.value, m.erpTrailing.value, m.erp10yr.value].map((e) => w({ bu: b, erp: e })) })),
    },
    weightByKd: {
      cols: [['BB', m.yieldBB.value], ['Single-B', m.yieldB.value]],
      rows: [0.2, 0.3, wd, 0.5, 0.6].map((x) => ({ label: x, values: [m.yieldBB.value, m.yieldB.value].map((k) => w({ wd: x, kd: k })) })),
    },
    taxByRf: {
      cols: [['10-year', m.rf10.value], ['20-year', m.rf20.value]],
      rows: [0, 0.25].map((t) => ({ label: t, values: [m.rf10.value, m.rf20.value].map((r) => w({ tax: t, rf: r })) })),
    },
    premium: [0, 0.02, 0.04].map((p) => ({ label: p, value: w({ premium: p }) })),
  };

  const checks = {
    weightsSum: Math.abs(wd + we - 1) < 1e-10,
    hamadaRoundTrip: Math.abs(mcw.bu * (1 + (1 - c.compsTax) * mcw.de) - mcw.beta) < 1e-10,
    waccBetween: wacc >= Math.min(kdAT, ke) && wacc <= Math.max(kdAT, ke),
    releveredAtLeastUnlevered: bl >= bu,
    keAboveKd: ke > kd,
  };

  return { rf, erp, comps, avgBu: avg('bu'), bu, wd, we, de, bl, ke, kd, kdAT, embedded, wacc, weightBases, compWacc, sens, checks };
}
