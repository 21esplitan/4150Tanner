// Learning objective 3: short-term asset management. DSO, DIO, DPO, cash conversion cycle, benchmark gaps
// against Mister Car Wash, the cash freed by hitting targets (Electromark method) and a fleet credit-policy test.
// Mirrors the team workbook's "Working Capital (CCC)" tab.

export const WC_DEFAULTS = {
  dioBasis: 'Reported',      // 'Reported' | 'Site-only'
  dpoBasis: 'Normalized',    // 'Normalized' | 'Reported' | 'Site-only'
  targetDSO: 1, targetDIO: 25, targetDPO: 30,
  rateBasis: 'LOC',          // 'LOC' | 'WACC'
  policies: [
    { name: 'Current terms', days: null, salesChange: 0, discountShare: 0, badDebt: 0.02 },
    { name: 'A: 2/10, net 30', days: 25, salesChange: -0.05, discountShare: 0.5, badDebt: 0.01 },
    { name: 'B: card on file (autopay)', days: 2, salesChange: -0.15, discountShare: 0, badDebt: 0 },
  ],
};

export function computeWorkingCapital(A, F, W, mcw, opts = {}) {
  const o = { ...WC_DEFAULTS, ...opts };
  const is = A.is, bs = A.bs;
  const rev = is.cy.revenue, cos = is.cy.costOfSales;
  const day = (bal, base) => (base ? bal / base * 365 : 0);
  const share = A.alloc.shareCY;

  const siteAR = bs.cy.siteOnly.ar, siteInv = bs.cy.siteOnly.inventory;
  const sitePay = bs.cy.siteOnly.ap + bs.cy.siteOnly.cards;
  const warehouseInv = bs.cy.poolOnly.inventory;
  const normPay = F.base.payables;

  const cols = {
    pyReported: { dso: day(bs.py.ar, is.py.revenue), dio: day(bs.py.inventory, is.py.costOfSales), dpo: day(bs.py.payables, is.py.costOfSales), float: day(bs.py.deferred, is.py.revenue) },
    cyReported: { dso: day(bs.cy.ar, rev), dio: day(bs.cy.inventory, cos), dpo: day(bs.cy.payables, cos), float: day(bs.cy.deferred, rev) },
    cySiteOnly: { dso: day(siteAR, rev), dio: day(siteInv, cos), dpo: day(sitePay, cos), float: null },
  };
  cols.cySelected = {
    dso: cols.cyReported.dso,
    dio: o.dioBasis === 'Site-only' ? cols.cySiteOnly.dio : cols.cyReported.dio,
    dpo: o.dpoBasis === 'Reported' ? cols.cyReported.dpo : o.dpoBasis === 'Site-only' ? cols.cySiteOnly.dpo : day(normPay, cos),
    float: cols.cyReported.float,
  };
  const m4 = mcw.fy2024, m3 = mcw.fy2023;
  cols.mcw2024 = { dso: day(m4.ar, m4.revenue), dio: day(m4.inventory, m4.costOfRevenue), dpo: day(m4.ap, m4.costOfRevenue), float: day(m4.deferred, m4.revenue) };
  cols.mcw2023 = { dso: day(m3.ar, m3.revenue), dio: day(m3.inventory, m3.costOfRevenue), dpo: day(m3.ap, m3.costOfRevenue), float: day(m3.deferred, m3.revenue) };
  for (const c of Object.values(cols)) c.ccc = c.dso + c.dio - c.dpo;

  const S = cols.cySelected, M = cols.mcw2024;
  const gaps = [
    { measure: 'DSO', site: S.dso, mcw: M.dso, gap: S.dso - M.dso, daily: rev / 365 },
    { measure: 'DIO', site: S.dio, mcw: M.dio, gap: S.dio - M.dio, daily: cos / 365 },
    { measure: 'DPO', site: S.dpo, mcw: M.dpo, gap: M.dpo - S.dpo, daily: cos / 365 },
  ].map((g) => ({ ...g, cash: g.gap * g.daily }));
  const gapTotal = gaps.reduce((s, g) => s + g.cash, 0);

  const rate = o.rateBasis === 'WACC' ? W.wacc : F.assumptions.locRate;
  const lever = (name, cur, tgt, base, sign) => {
    const curBal = cur * base / 365, tgtBal = tgt * base / 365;
    const freed = sign * (curBal - tgtBal);
    return { name, cur, tgt, curBal, tgtBal, freed, saved: freed * rate };
  };
  const levers = [
    lever('Collect faster (DSO)', S.dso, o.targetDSO, rev, 1),
    lever('Carry less inventory (DIO)', S.dio, o.targetDIO, cos, 1),
    lever('Pay suppliers later (DPO)', S.dpo, o.targetDPO, cos, -1),
  ];
  const freed = levers.reduce((s, l) => s + l.freed, 0);
  const saved = levers.reduce((s, l) => s + l.saved, 0);
  const cccAfter = o.targetDSO + o.targetDIO - o.targetDPO;
  const companyWide = share ? freed / share : 0;

  // Fleet credit policy (the only sales on account)
  const fleetRev = is.cy.fleet;
  const fleetDays = fleetRev ? bs.cy.ar / fleetRev * 365 : 0;
  const varCost = rev ? (is.cy.chemicals + is.cy.cardFees) / rev : 0;
  const policies = o.policies.map((p) => {
    const days = p.days ?? fleetDays;
    const sales = fleetRev * (1 + p.salesChange);
    const recv = sales * days / 365;
    const contribution = sales * (1 - varCost);
    const discounts = -0.02 * p.discountShare * sales;
    const badDebts = -p.badDebt * sales;
    const carrying = -recv * rate;
    return { ...p, days, sales, recv, contribution, discounts, badDebts, carrying, profit: contribution + discounts + badDebts + carrying };
  });
  const cur = policies[0];
  policies.forEach((p, i) => {
    p.change = p.profit - cur.profit;
    p.cashFreed = cur.recv - p.recv;
    p.breakEven = i === 0 ? null : cur.profit / (fleetRev * ((1 - varCost) - 0.02 * p.discountShare - p.badDebt - p.days / 365 * rate)) - 1;
  });
  const best = policies.reduce((a, b) => (b.profit > a.profit ? b : a));
  const ear = Math.pow(1 + 0.02 / 0.98, 365 / 20) - 1;

  const checks = {
    inventoryTies: Math.abs(bs.cy.inventory - (siteInv + warehouseInv * share)) < 0.01,
    payablesTie: Math.abs(bs.cy.payables - (sitePay + (bs.cy.poolOnly.ap + bs.cy.poolOnly.cards) * share)) < 0.01,
    cccIdentity: Math.abs(S.ccc - (S.dso + S.dio - S.dpo)) < 1e-9,
    leversTie: Math.abs(freed - levers.reduce((s, l) => s + l.freed, 0)) < 0.01,
  };

  return { opts: o, rate, siteAR, siteInv, sitePay, warehouseInv, normPay, share, cols, gaps, gapTotal, levers, freed, saved, cccAfter,
    companyWide, companyWideSaved: companyWide * rate, fleetRev, fleetDays, varCost, policies, best, ear, checks };
}
