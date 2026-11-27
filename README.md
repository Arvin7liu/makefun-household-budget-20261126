# Fold

Fold is a static household budget site for the make.fun bounty `best-household-budget-site-20261126-1457`. Open `app/index.html` in Chrome or serve the `app/` directory with any static file server.

Set the budget month to review cash flow, record transactions, compare spending with envelope limits, check savings goals, or log recurring bills. Reports cover the selected month and the five preceding months. The planner includes a 50/30/20 split and a fixed-APR payoff estimate.

The included example household is fictional. Use **Settings → Start a blank ledger** to enter your own figures. The app uses browser localStorage and has no external dependencies or connections. Download a JSON backup from Settings when you need to keep a separate copy. Currency selection relabels existing amounts and does not perform conversion.

## Dossier

The four browser captures are listed in `shots.json`. To regenerate the dossier with the vendored make.fun library, run the following with Node.js 22.18 or later and an empty destination.

```sh
MAKEFUN_OUTPUT_DIR=/tmp/fold-output node main.ts
```

`dossier.json` at the repository root is a copy of the generated dossier. The release inputs are in `app/` and `screenshots/`.
