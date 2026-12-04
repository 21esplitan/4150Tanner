// Public market inputs for the cost of capital. These are NOT client data: they are typed from public sources,
// shipped with the app, and editable on the Cost of capital screen. Refresh them before each use (see README).
export const MARKET_DEFAULTS = {
  asOf: '2026-12-02',
  rf10: { value: 0.0507, asOf: '12/2/2026', source: 'FRED DGS10 (10-year Treasury)', url: 'https://fred.stlouisfed.org/series/DGS10' },
  rf20: { value: 0.0546, asOf: '12/2/2026', source: 'FRED DGS20 (20-year Treasury)', url: 'https://fred.stlouisfed.org/series/DGS20' },
  erpTrailing: { value: 0.0462, asOf: '12/1/2026', source: 'Damodaran implied ERP, trailing 12-month adjusted payout', url: 'https://pages.stern.nyu.edu/~adamodar/New_Home_Page/home.htm' },
  erpCash: { value: 0.0397, asOf: '12/1/2026', source: 'Damodaran implied ERP, trailing 12-month cash yield', url: 'https://pages.stern.nyu.edu/~adamodar/New_Home_Page/home.htm' },
  erp10yr: { value: 0.0608, asOf: '12/1/2026', source: 'Damodaran implied ERP, average cash-flow yield last 10 years', url: 'https://pages.stern.nyu.edu/~adamodar/New_Home_Page/home.htm' },
  yieldBB: { value: 0.0697, asOf: '12/2/2026', source: 'ICE BofA BB US High Yield effective yield (FRED BAMLH0A1HYBBEY)', url: 'https://fred.stlouisfed.org/series/BAMLH0A1HYBBEY' },
  yieldB: { value: 0.0876, asOf: '12/1/2026', source: 'ICE BofA Single-B US High Yield effective yield (FRED BAMLH0A2HYBEY)', url: 'https://fred.stlouisfed.org/series/BAMLH0A2HYBEY' },
  evEbitda: { value: 10, asOf: '2024', source: 'Car Wash Advisory, 2024 Annual Carwash M&A Report, p. 20 (low end of 10-12x)', url: '' },
  comps: [
    { name: 'Mister Car Wash', ticker: 'MCW', beta: 1.29, equity: 2340, debt: 1750, asOf: '5/18/2026', note: 'Last trading data before the 5/19/2026 take-private; still the only pure-play car wash beta.' },
    { name: 'Valvoline', ticker: 'VVV', beta: 1.04, equity: 4140, debt: 1980, asOf: '10/22/2026', note: 'StockAnalysis.com' },
    { name: 'Monro', ticker: 'MNRO', beta: 1.08, equity: 413.62, debt: 527.84, asOf: '10/23/2026', note: 'StockAnalysis.com' },
    { name: 'Driven Brands', ticker: 'DRVN', beta: 0.96, equity: 1940, debt: 2220, asOf: '10/23/2026', note: 'StockAnalysis.com' },
  ],
};

// Mister Car Wash FY2024 / FY2023 ($ millions), from the course file "MCW Financials and Ratios.xlsx".
export const MCW_BENCHMARK = {
  source: 'MCW Financials and Ratios.xlsx (course file), FY2024 10-K figures',
  fy2024: { revenue: 994.73, costOfRevenue: 290.71, ar: 0.79, inventory: 5.73, ap: 30.02, deferred: 33.96 },
  fy2023: { revenue: 927.07, costOfRevenue: 279.38, ar: 6.3, inventory: 8.95, ap: 33.64, deferred: 32.69 },
};

export const WACC_CHOICES = {
  rf: '10-year',            // or '20-year'
  erp: 'Trailing',          // 'Trailing' | 'Cash yield' | '10-yr CF'
  betaSource: 'MCW',        // 'MCW' | 'Average'
  compsTax: 0.25,           // comparables' marginal tax rate (for unlevering)
  tax: 0,                   // CleanCar tax rate (LLC)
  weights: 'MCW',           // 'MCW' | 'Average'
  kd: 'Single-B',           // 'Single-B' | 'BB' | 'Embedded'
  premium: 0,               // size / private-company premium on Ke
};
