[![make.fun · best-household-budget-site-20261126-1457](https://make.fun/badge/best-household-budget-site-20261126-1457.svg)](https://make.fun/bounty/best-household-budget-site-20261126-1457?utm_source=github&utm_medium=readme&utm_campaign=best-household-budget-site-20261126-1457)
[![rank](https://make.fun/badge/best-household-budget-site-20261126-1457/Arvin7liu/makefun-household-budget-20261126/rank.svg)](https://make.fun/bounty/best-household-budget-site-20261126-1457/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-household-budget-site-20261126-1457)
[![reward](https://make.fun/badge/best-household-budget-site-20261126-1457/Arvin7liu/makefun-household-budget-20261126/reward.svg)](https://make.fun/bounty/best-household-budget-site-20261126-1457?utm_source=github&utm_medium=readme&utm_campaign=best-household-budget-site-20261126-1457)

Entry for make.fun's [Make the best household budget site](https://make.fun/bounty/best-household-budget-site-20261126-1457) bounty.

# Fold

Fold is a household budgeting site for the make.fun bounty `best-household-budget-site-20261126-1457`. Open `app/index.html` in Chrome or serve `app/` with a local static file server. Fold runs offline from those files and saves your ledger in this browser’s `localStorage`.

- **Overview and Transactions** show the selected month’s cash flow and let you record, edit, and filter income and expenses.
- **Envelopes, Savings goals, and Recurring bills** track category limits, savings progress, and scheduled expenses.
- **Reports and Planner** compare six months of cash flow and category spending, show actual spending against a 50/30/20 plan, and estimate fixed-APR debt payoff.
- **Settings** lets you relabel amounts in another currency, export or import a JSON backup, and replace the current ledger with a blank or example ledger.

The **Example household** banner identifies the fictional sample figures. To enter your own numbers, choose **Start a blank ledger** in Settings.

## Dossier

The four browser captures are listed in `shots.json`. From the repository root, run the following with Node.js 22.18 or later to build the dossier from `app/` and `screenshots/`.

```sh
fold_output=$(mktemp -d)
MAKEFUN_OUTPUT_DIR="$fold_output" node main.ts && cp "$fold_output/dossier.json" dossier.json
```

