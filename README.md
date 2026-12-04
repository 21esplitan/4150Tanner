# CleanCar Site Financial Analysis (FIN 4150, Team 6)

A progressive web app (PWA) that opens a CleanCar site workbook and shows the three analyses from the assignment:

| Screen | Learning objective | What it shows |
|---|---|---|
| **Cost of capital** | LO1 | Pure-play beta (Hamada unlever and relever), CAPM cost of equity, market yield-to-maturity cost of debt, target market-value weights, WACC, each public comparable's own WACC, four sensitivity tables |
| **Forecast** | LO2 | Three-year pro forma income statement and balance sheet, line of credit as the EFN plug, statement of cash flows (indirect), free cash flow, lender credit tests |
| **Working capital** | LO3 | DSO, DIO, DPO and the cash conversion cycle, gaps against Mister Car Wash, cash freed by hitting targets, fleet credit-policy test |
| **Overview** | all | Headline numbers, plain-English summary, monthly cars and members, EBITDA vs. interest, line of credit |
| **Data & notes** | all | What the app found in the file, warnings, method notes, open questions |

Every input on the three analysis screens can be changed; the tables update right away. Export CSV and Print work on every screen.

**Live app:** https://21esplitan.github.io/4150Tanner/

**Privacy:** the workbook is read and analyzed only inside your browser. There is no server, account, analytics or AI service. The page's Content Security Policy blocks every network request (`connect-src 'none'`), so the browser itself refuses to send the data anywhere.

---

## Use it

1. Open the live URL in Chrome, Edge or Safari.
2. Drop the site workbook on the page (or click to choose it). It needs these tabs, which the NetSuite export already has: `Data_PL`, `Data_BS`, `Car Counts & Passes`, `Allocation Support`. Other tabs are ignored.
3. Check **Data & notes** for warnings, then work through the screens.
4. To install it: use the **Install app** button (Chrome/Edge) or Share → Add to Home Screen (Safari). After the first visit it works offline.
5. Press **Clear** (or close the tab) to remove the data from memory.

No workbook? `samples/next-year-sample.xlsx` has made-up numbers in the same layout (also linked from the app's first screen).

## Next year's workbook

The app reads the raw tabs, not the formatted ones, and finds columns by their header text (`Site PY …`, `Site CY …`, `Overhead pool …`, `Fiscal year`, and so on). The latest year in the file becomes the base year and the forecast rolls forward from it. Fiscal years are read from the headers (`Oct25-Sep26` → FY2026, `9/30/2026` → FY2026).

What can change without breaking anything: amounts, fiscal years, the order of columns, the order of rows, new accounts, extra tabs.
What must stay: the four tab names and the header text of their columns.

New P&L accounts are placed by account number (4xxxx revenue, 51xxx labor, 60xxx opex, 65xxx G&A, and so on, see `js/engine/statements.js`). Anything the app does not recognize is listed on the **Data & notes** screen.

## Run it on your own computer

Any static web server works. From the repository folder:

```bash
python3 -m http.server 8080      # or: npx serve .
```

Then open http://localhost:8080. (Opening `index.html` straight from disk does not work: browsers block ES modules on `file://`.)

## Host it on GitHub Pages

1. Push this repository to GitHub.
2. Settings → Pages → Source: **Deploy from a branch**, Branch: `main`, Folder: `/ (root)`.
3. Wait a minute; the site is at `https://<user>.github.io/<repo>/`. GitHub Pages serves HTTPS, which a PWA needs.

There is no build step. The repository is the website.

## Test it

```bash
node tests/run-tests.mjs
```

The tests generate synthetic next-year workbooks (several seeds and fiscal years up to FY2030), open them with the same code the browser uses, and check that:

- the fiscal years are detected and the forecast rolls forward;
- the balance sheet balances every year, cash flow ties to the change in cash, and free cash flow ties to its cross-check;
- WACC and working-capital checks pass;
- moved columns and renamed tabs (case, spaces) still parse, and a wrong file gives a clear message;
- hand-checked formulas: Hamada, CAPM, WACC, MCW cash conversion cycle, EAR of 2/10 net 30.

Make a new synthetic workbook: `node scripts/make-test-workbook.mjs out.xlsx <seed> <latestFY>`.

### Check the app against the team workbook

The client workbook is confidential and is not in this repository. With a copy on your own machine:

```bash
node scripts/verify-against-workbook.mjs "/path/to/1.1 CleanCar - Pleasant Grove - Site Financials FY2025-FY2026 (WACC).xlsx"
```

It compares 42 numbers (statements, forecast, EFN, cash flow, FCF, WACC, working capital, credit policy) with the values Excel saved in the workbook and prints ✓ or ✗ for each. Last run: 42 of 42 match.

## Update the market data (before each use)

Market inputs are public data, not client data, so they ship with the app in `js/engine/market-data.js`, each with its source and date. They can also be edited on the **Cost of capital** screen for a session. To change the defaults, edit the file:

| Input | Source |
|---|---|
| 10- and 20-year Treasury | FRED DGS10, DGS20 |
| Equity risk premium | Damodaran Online, implied ERP (monthly) |
| BB and single-B yields | FRED BAMLH0A1HYBBEY, BAMLH0A2HYBEY (ICE BofA effective yields) |
| Comparable betas, market cap, debt | StockAnalysis.com or Yahoo Finance (5-year monthly beta) |
| Car wash EV/EBITDA | Car Wash Advisory annual M&A report |

After editing any file, bump `VERSION` in `sw.js` so installed copies pick up the change.

## How it is built

```
index.html               page shell, Content Security Policy, nav
manifest.webmanifest     PWA install info (name, icons, colors)
sw.js                    service worker: caches the app's own files for offline use
css/app.css              layout, light and dark mode, print styles
vendor/xlsx.full.min.js  SheetJS 0.18.5 (Apache-2.0), bundled so nothing loads from a CDN
js/app.js                file loading, routing, inputs, CSV export, install button
js/engine/               the finance, with no browser code (also runs in Node for tests)
  parse.js               reads the four raw tabs by header text
  statements.js          income statement and balance sheet with the allocation rules
  forecast.js            LO2: normalized base, 3-year forecast, EFN plug, CFS, FCF, credit tests
  wacc.js                LO1: Hamada, CAPM, cost of debt, weights, WACC, sensitivities
  working-capital.js     LO3: DSO/DIO/DPO, CCC, benchmark gaps, levers, credit policy
  market-data.js         public market inputs and the Mister Car Wash benchmark, with sources
  index.js               runs everything and builds the data check
js/ui/                   screen rendering, tables, SVG charts, number formats
tests/run-tests.mjs      automated tests (synthetic workbooks only)
tests/fixtures/          chart-of-accounts structure (no amounts) for the test generator
scripts/                 test-workbook generator and the workbook comparison script
samples/                 synthetic sample workbook (made-up numbers)
```

Design choices:

- **No framework, no build, no CDN.** Plain ES modules and one bundled library keep the app small, auditable and offline-ready, and there is nothing that could phone home.
- **The engine mirrors the team workbook row for row** (row numbers are in the code comments), so the app and the Excel model can be checked against each other.
- **Interest is charged on last year's balances**, so the forecast has no circular reference, the same as the workbook.

## Method notes and judgment calls

- **Allocation.** P&L = site + allocated overhead (NetSuite allocates monthly by car-count share). Balance sheet = site + company pool × the site's share of store fixed assets. Home office / intercompany funding is the balancing item.
- **Normalized base year.** Non-recurring items removed; property tax set to the prior-year level (the latest year carried a catch-up credit); payables set to one month of non-labor costs because the allocated balance is negative (the company pays bills centrally).
- **Tax.** 0% for the LLC (owners pay the tax), so there is no interest tax shield. The sensitivity table shows 25%.
- **Beta.** No listed pure-play car wash remains after Mister Car Wash went private in May 2026; its last beta is used, with three auto-service companies as a cross-check.
- **Weights.** The site's allocated debt is about ten times its value at 10x normalized EBITDA, so its own weights are meaningless; the pure-play target structure is used.
- **Unlimited member growth.** The default matches the team workbook (cell E9 of the forecast tab), which uses the combined growth of cars and members. Members alone grew much faster. The input is on the Forecast screen; the team should settle this assumption.

## Team and AI use

Team 6: Tanner Esplin (forecast, LO2), Deacon Colwell, Jacob Ostler, Wade Phillips. FIN 4150 Corporate Finance, Prof. Wells, Utah Tech University, Fall 2026.

The course allows AI tools for building the app. The code was written with Claude (Anthropic) and checked by the team against the team workbook. The finished app sends no client data anywhere, including to any AI service.

Educational analysis of unaudited figures; not investment advice.
