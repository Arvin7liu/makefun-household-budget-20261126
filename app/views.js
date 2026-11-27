'use strict';

const pages = [
  ['dashboard', 'Overview', '◫'], ['transactions', 'Transactions', '≡'], ['budgets', 'Envelopes', '▱'],
  ['goals', 'Savings goals', '◎'], ['bills', 'Recurring bills', '▦'], ['reports', 'Reports', '▥'],
  ['planner', 'Planner', '✧'], ['settings', 'Settings', '⚙']
];
const esc = value => String(value).replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character]);
const money = (value, rounded = false) => new Intl.NumberFormat('en-US', {
  style: 'currency', currency: ledger.currency,
  minimumFractionDigits: 0, maximumFractionDigits: rounded ? 0 : 2
}).format(value / 100);
const dateLabel = (date, options) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...options })
  .format(new Date(date + 'T00:00:00Z'));
const monthLabel = value => dateLabel(value + '-01', { month: 'long', year: 'numeric' });
const shortDate = value => dateLabel(value, { month: 'short', day: 'numeric' });
const panel = (title, subtitle, body, action = '') => `<section class="card"><div class="card-head"><div><h2>${title}</h2><p>${subtitle}</p></div>${action}</div>${body}</section>`;
const link = (page, title) => `<a class="text-link" href="#${page}">${title}</a>`;
const add = (group, label) => `<button class="primary" data-edit="${group}">＋ ${label}</button>`;
const edit = (group, id) => `<button class="subtle" data-edit="${group}" data-id="${id}">Edit</button>`;
const heading = (title, subtitle, action = '') => `<header class="page-head"><div><h1>${title}</h1><p>${subtitle}</p></div>${action}</header>`;
const empty = message => `<p class="empty">${message}</p>`;
const ratio = (value, limit) => limit ? Math.round(value / limit * 100) : 0;
const progress = (value, max, label, color = '#7955de') => `<div class="progress" role="progressbar" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100, ratio(value, max))}"><span style="width:${Math.min(100, ratio(value, max))}%;background:${color}"></span></div>`;
const options = (items, current) => items.map(value => `<option${value === current ? ' selected' : ''}>${esc(value)}</option>`).join('');

function recentMonths(summary) {
  return Array.from({ length: 6 }, (_, index) => {
    const period = monthOffset(month, index - 5);
    return { period, ...(period === month ? summary : monthSummary(ledger, period)) };
  });
}

function cashChart(history) {
  const peak = Math.max(100, ...history.flatMap(({ income, expenses }) => [income, expenses]));
  const interval = 10 ** Math.floor(Math.log10(peak));
  const ceiling = Math.ceil(peak / interval) * interval;
  return `<div class="legend"><span><i></i>Income</span><span><i></i>Expenses</span></div>
    <div class="chart"><div class="ticks" aria-hidden="true">${[1, .75, .5, .25, 0].map(mark => `<span>${money(ceiling * mark, true)}</span>`).join('')}</div>
    <div class="plot">${history.map(({ period, income, expenses }) => {
      const label = dateLabel(period + '-01', { month: 'short' });
      const detail = `${label}: income ${money(income)}, expenses ${money(expenses)}`;
      return `<div class="month-column"><div class="bars" tabindex="0" aria-label="${esc(detail)}" data-tooltip="${esc(detail)}"><span style="height:${income / ceiling * 100}%"></span><span style="height:${expenses / ceiling * 100}%"></span></div><span class="month-label">${label}</span></div>`;
    }).join('')}</div></div>`;
}

function categoryChart(summary) {
  const ranked = categories.map((category, index) => ({ category, amount: summary.spending[category], color: colors[index] }))
    .filter(item => item.amount).sort((a, b) => b.amount - a.amount);
  if (!ranked.length) return empty('Record an expense to see the spending breakdown.');
  let start = 0;
  const stops = ranked.map(item => {
    const end = start + item.amount / summary.expenses * 100;
    const stop = `${item.color} ${start}% ${end}%`;
    start = end;
    return stop;
  });
  return `<div class="breakdown"><div class="donut" aria-hidden="true" style="background:conic-gradient(${stops.join(',')})"><div><small>Total spent</small><strong>${money(summary.expenses, true)}</strong></div></div>
    <ul class="category-list">${ranked.map(({ category, amount, color }) => `<li><i style="background:${color}"></i><span>${category}</span><strong>${money(amount)}</strong></li>`).join('')}</ul></div>`;
}

function transactionTable(rows, editable = false) {
  if (!rows.length) return empty('No transactions recorded this month.');
  return `<table class="transactions"><thead><tr><th scope="col">Description</th><th scope="col">Date</th><th scope="col">Amount</th>${editable ? '<th scope="col"><span class="sr-only">Edit</span></th>' : ''}</tr></thead><tbody>
    ${rows.map(row => `<tr><td><strong>${esc(row.label)}</strong> <small>${row.kind === 'Income' ? 'Income' : row.category}</small></td><td>${shortDate(row.date)}</td><td class="${row.kind === 'Income' ? 'positive' : ''}">${row.kind === 'Income' ? '+' : '−'}${money(row.amount)}</td>${editable ? `<td>${edit('transactions', row.id)}</td>` : ''}</tr>`).join('')}
    </tbody></table>`;
}

function envelopeUsage(summary) {
  const items = ledger.budgets.map(row => {
    const spent = summary.spending[row.category];
    return { ...row, spent, room: row.limit - spent };
  });
  const limit = items.reduce((total, row) => total + row.limit, 0);
  const spent = items.reduce((total, row) => total + row.spent, 0);
  return { items, limit, spent, room: limit - spent, over: items.filter(row => row.room < 0).length };
}

const envelopeStatus = room => room === 0 ? 'At limit' : `${money(Math.abs(room))} ${room < 0 ? 'over limit' : 'remaining'}`;
const envelopeProgress = ({ spent, limit, category, room }) =>
  progress(spent, limit, category, room < 0 ? '#b33a5f' : colors[categories.indexOf(category)]);

function envelopePreview(items) {
  if (!items.length) return empty('Add an envelope to set a monthly category limit.');
  return `<div class="envelopes">${items.map(row => {
    return `<article class="envelope"><div class="row"><strong>${row.category}</strong><span>${money(row.spent)} / ${money(row.limit)}</span></div>
      ${envelopeProgress(row)}<small class="${row.room < 0 ? 'negative' : ''}">${envelopeStatus(row.room)}</small></article>`;
  }).join('')}</div>`;
}

function metricCards(cards, featured = -1) {
  return `<div class="metrics">${cards.map(([title, value, caption, icon], index) => `<article class="metric ${index === featured ? 'featured' : ''}">
    <div class="row"><span>${title}</span><i aria-hidden="true">${icon}</i></div><strong>${value}</strong><small>${caption}</small></article>`).join('')}</div>`;
}

function dashboard(summary) {
  const envelopes = envelopeUsage(summary);
  const cards = [
    ['Income', money(summary.income), 'Money received', '↙'],
    ['Expenses', money(summary.expenses), 'Money spent', '↗'],
    ['Net cash flow', money(summary.balance), 'Income less expenses', '≈'],
    ['Envelope room', money(envelopes.room), 'Across planned categories', '◈']
  ];
  return `<div class="overview-page">${heading('Budget overview', `Your household cash flow for ${monthLabel(month)}.`, add('transactions', 'Add transaction'))}
    ${metricCards(cards, 2)}<div class="grid charts">${panel('Cash flow', 'Income and expenses across six months', cashChart(recentMonths(summary)), link('reports', 'View reports'))}
    ${panel('Spending mix', monthLabel(month) + ' by category', categoryChart(summary))}</div>
    <div class="grid lower">${panel('Envelope check', 'Spending against your monthly limits', envelopePreview(envelopes.items), link('budgets', 'All envelopes'))}
    ${panel('Latest activity', 'Most recent transactions this month', transactionTable(summary.rows.slice(0, 5)), link('transactions', 'All transactions'))}</div></div>`;
}

function transactions({ rows, income, expenses, balance }) {
  return heading('Transactions', 'Record and review income and expenses.', add('transactions', 'Add transaction')) +
    panel('Transaction ledger', `Totals for ${monthLabel(month)} include all entries.`, `<dl class="ledger-summary">
      <div><dt>Transactions</dt><dd>${rows.length}</dd></div>
      <div><dt>Income</dt><dd>${money(income)}</dd></div>
      <div><dt>Expenses</dt><dd>${money(expenses)}</dd></div>
      <div><dt>Net cash flow</dt><dd${balance < 0 ? ' class="negative"' : ''}>${money(balance)}</dd></div>
    </dl><div class="filters">
      <label>Search<input id="search" type="search" placeholder="Search descriptions"></label>
      <label>Type<select id="kind">${options(['All types', 'Expense', 'Income'])}</select></label>
      <label>Category<select id="category">${options(['All categories', ...categories])}</select></label>
    </div><p id="transaction-status" role="status"></p><div id="results"></div>`);
}

function budgets(summary) {
  const title = heading('Envelopes', `Monthly limits and spending for ${monthLabel(month)}.`, add('budgets', 'Add envelope'));
  const { items, limit, spent, room, over } = envelopeUsage(summary);
  if (!items.length) return title + panel('Category envelopes', 'Set one recurring monthly limit per category.', empty('Add an envelope to compare spending with a limit.'));
  const metrics = metricCards([
    ['Monthly limits', money(limit), `${items.length} planned ${items.length === 1 ? 'category' : 'categories'}`, '▱'],
    ['Spent in envelopes', money(spent), 'In planned categories', '↗'],
    [room < 0 ? 'Over combined limit' : 'Remaining overall', money(Math.abs(room)), `${over} of ${items.length} over limit`, '◈'],
    ['Outside envelopes', money(summary.expenses - spent), 'In categories without a limit', '≡']
  ], 2);
  const description = ledger.example ? 'Sample limits show how expenses use each envelope. Edit a limit to try it.' : 'Expenses count toward the limit for their category.';
  const cards = items.map(row => `<article class="plan-tile">
    <div class="row"><h3>${row.category}</h3>${edit('budgets', row.id)}</div>
    <dl class="plan-figures"><div><dt>Spent</dt><dd>${money(row.spent)}</dd></div><div><dt>Limit</dt><dd>${money(row.limit)}</dd></div></dl>
    ${envelopeProgress(row)}<div class="row plan-status"><strong class="${row.room < 0 ? 'negative' : ''}">${envelopeStatus(row.room)}</strong><span>${ratio(row.spent, row.limit)}% used</span></div>
  </article>`).join('');
  return title + metrics + panel('Category envelopes', description, `<div class="tile-grid">${cards}</div>`);
}

function goals() {
  const title = heading('Savings goals', 'Track balances for the things you are saving toward.', add('goals', 'Add goal'));
  if (!ledger.goals.length) return title + panel('Your goals', 'Update the saved balance as you set money aside.', empty('Add a goal to begin tracking your progress.'));
  const totals = ledger.goals.reduce((result, { saved, target }) => {
    result.saved += saved;
    result.target += target;
    result.remaining += Math.max(0, target - saved);
    if (saved >= target) result.reached++;
    return result;
  }, { saved: 0, target: 0, remaining: 0, reached: 0 });
  const metrics = metricCards([
    ['Saved across goals', money(totals.saved), 'From the balances entered', '◎'],
    ['Combined target', money(totals.target), 'Total of all goal targets', '◈'],
    ['Still to save', money(totals.remaining), 'Across goals below target', '↗'],
    ['Goals reached', `${totals.reached} of ${ledger.goals.length}`, 'At or above target', '✓']
  ], 0);
  const description = ledger.example ? 'Sample targets and balances show how progress is tracked. Edit a goal to update its saved balance.' : 'Edit a goal to update its saved balance as you set money aside.';
  const cards = ledger.goals.map(row => {
    const remaining = row.target - row.saved;
    const status = remaining > 0 ? `${money(remaining)} to go` : remaining === 0 ? 'Target reached' : `${money(-remaining)} above target`;
    return `<article class="plan-tile">
      <div class="row"><h3>${esc(row.label)}</h3>${edit('goals', row.id)}</div>
      <dl class="plan-figures"><div><dt>Saved</dt><dd>${money(row.saved)}</dd></div><div><dt>Target</dt><dd>${money(row.target)}</dd></div></dl>
      ${progress(row.saved, row.target, row.label)}<div class="row plan-status"><strong>${ratio(row.saved, row.target)}% funded</strong><span class="${remaining <= 0 ? 'positive' : ''}">${status}</span></div>
    </article>`;
  }).join('');
  return title + metrics + panel('Goal progress', description, `<div class="tile-grid">${cards}</div>`);
}

function bills() {
  const sorted = [...ledger.bills].sort((a, b) => a.day - b.day);
  const paid = row => ledger.transactions.some(item => item.bill === row.id && item.kind === 'Expense' && item.date.startsWith(month));
  const outstanding = sorted.reduce((sum, row) => sum + (paid(row) ? 0 : row.amount), 0);
  const subtitle = sorted.length ? `${money(outstanding)} left to log. Expenses use the scheduled date.` : 'Track regular expenses by their due date.';
  return heading('Recurring bills', monthLabel(month), add('bills', 'Add bill')) +
    panel('Bill schedule', subtitle, sorted.length ? `<div class="bill-list">${sorted.map(row => {
      const date = billDate(month, row.day);
      return `<article class="bill"><time datetime="${date}">${shortDate(date)}</time>
        <div class="bill-name"><strong>${esc(row.label)}</strong><small>${row.category}</small></div>
        <strong class="bill-amount">${money(row.amount)}</strong>
        <div class="bill-actions">${paid(row) ? '<span class="pill">Logged</span>' : `<button class="subtle" data-pay="${row.id}">Log expense</button>`}${edit('bills', row.id)}</div></article>`;
    }).join('')}</div>` : empty('Add a bill to see it on your monthly schedule.'));
}

function categoryHistory(history) {
  return `<div class="table-scroll" role="region" aria-label="Six months of category spending" tabindex="0">
    <table class="report-table category-history"><thead><tr><th scope="col">Category</th>${history.map(({ period }) =>
      `<th scope="col" aria-label="${monthLabel(period)}"><time datetime="${period}" title="${monthLabel(period)}">${dateLabel(period + '-01', { month: 'short' })}</time></th>`).join('')}</tr></thead>
    <tbody>${categories.map(category => `<tr><th scope="row">${category}</th>${history.map(({ spending }) => `<td>${money(spending[category])}</td>`).join('')}</tr>`).join('')}</tbody></table>
  </div>`;
}

function reports(summary) {
  const history = recentMonths(summary);
  const { items, limit, spent, room, over } = envelopeUsage(summary);
  const monthlyTotals = `<table class="report-table monthly-totals"><thead><tr><th scope="col">Month</th><th scope="col">Income</th><th scope="col">Expenses</th><th scope="col">Net</th></tr></thead><tbody>
    ${history.slice().reverse().map(({ period, income, expenses, balance }) => `<tr>
      <th scope="row"><button class="text-link" data-period="${period}">${monthLabel(period)}</button></th><td>${money(income)}</td><td>${money(expenses)}</td>
      <td class="${balance < 0 ? 'negative' : ''}">${money(balance)}</td></tr>`).join('')}</tbody></table>`;
  const snapshot = items.length ? `<section class="card report-envelope" aria-labelledby="report-envelope-title">
    <div><h2 id="report-envelope-title">Envelope performance</h2><p>${monthLabel(month)} · ${over} of ${items.length} over limit</p></div>
    <div><strong>${money(spent)} of ${money(limit)}</strong><p>Spent against limits</p></div>
    <strong class="${room < 0 ? 'negative' : ''}">${envelopeStatus(room)}</strong>${link('budgets', 'View envelopes')}</section>` : '';
  return `<div class="reports-page">${heading('Reports', 'Review trends and compare cash flow across months.')}
    <div class="grid charts">${panel('Six-month cash flow', 'Income compared with expenses', cashChart(history))}
      ${panel('Spending mix', monthLabel(month) + ' by category', categoryChart(summary))}</div>
    <div class="grid report-details">${panel('Category spending', 'Six months of expenses. The selected month is shaded.', categoryHistory(history))}
      ${panel('Monthly totals', 'Select a month to open its dashboard.', monthlyTotals)}</div>${snapshot}</div>`;
}

function splitComparison({ income, spending, balance }) {
  const { Housing, Food, Transport, Utilities, Lifestyle, Other } = spending;
  const groups = [
    ['Needs', 'Housing, food, transport and utilities', Housing + Food + Transport + Utilities, 50],
    ['Wants', 'Lifestyle expenses', Lifestyle, 30],
    ['Savings', 'Income left after all expenses', balance, 20]
  ];
  const targets = splitIncome(income);
  const scale = Math.max(income, ...groups.map(([, , amount]) => amount));
  const reference = income
    ? `${money(income)} in recorded income for ${monthLabel(month)}.`
    : `Record income for ${monthLabel(month)} to see target amounts.`;
  return panel('Actual vs. 50 / 30 / 20', reference, `<div class="split-comparison">${groups.map(([title, description, amount, percent], index) => {
    const target = targets[index];
    const actual = amount < 0 ? `${money(-amount)} shortfall` : money(amount);
    return `<div class="split-group">
      <h3>${title}</h3><p>${description}</p>
      ${income ? `<div class="split-track" aria-hidden="true"><span class="split-actual" style="width:${Math.max(0, amount) / scale * 100}%"></span><span class="split-target" style="left:${target / scale * 100}%"></span></div>` : ''}
      <dl class="split-figures"><div><dt>Actual</dt><dd${amount < 0 ? ' class="negative"' : ''}>${actual}</dd></div>
        <div><dt>${percent}% target</dt><dd>${income ? money(target) : '—'}</dd></div></dl>
    </div>`;
  }).join('')}</div><p class="split-note">${income ? 'The solid bar shows actual amounts. The marker shows the target. ' : ''}Other expenses (${money(Other)}) reduce what’s left for savings.</p>`);
}

function planner(summary) {
  const debtExample = ledger.example ? '<p class="calculator-note" id="debt-example">Sample numbers prefilled for the example household.</p>' : '';
  return heading('Planner', 'Compare this month with a 50 / 30 / 20 plan and estimate debt payoff.') + splitComparison(summary) + `<div class="grid planner-tools">
    ${panel('Split calculator', 'Try a different monthly take-home amount.', `<form id="split" class="stack calculator">
      <label>Monthly take-home income (${ledger.currency})<input name="income" type="number" min="0" max="999999999.99" step=".01" value="${summary.income / 100}" required></label>
      <button class="primary">Calculate split</button><output id="split-result" aria-live="polite"></output></form>`)}
    ${panel('Debt payoff', 'Assumes fixed APR, monthly interest, and no new charges or fees.', `<form id="debt" class="stack calculator"${ledger.example ? ' aria-describedby="debt-example"' : ''}>
      ${debtExample}<div class="debt-fields">
      <label>Balance (${ledger.currency})<input name="balance" type="number" min=".01" max="999999999.99" step=".01" value="${ledger.example ? 4200 : ''}" required></label>
      <label>APR (%)<input name="apr" type="number" min="0" max="1000" step=".01" value="${ledger.example ? 18 : ''}" required></label>
      <label>Monthly payment (${ledger.currency})<input name="payment" type="number" min=".01" max="999999999.99" step=".01" value="${ledger.example ? 250 : ''}" required></label></div>
      <button class="primary">Estimate payoff</button><output id="debt-result" aria-live="polite"></output></form>`)}
    </div>`;
}

function settings() {
  return heading('Settings', 'Manage how amounts display and which ledger this browser uses.') + `<div class="settings-panels">
    <section class="card settings-storage" aria-labelledby="storage-heading">
      <div><h2 id="storage-heading">Stored on this device</h2><p>Fold keeps your entries in this browser on this device. Clearing this site’s browser data removes the saved ledger.</p></div>
      <dl class="settings-current"><dt>Current ledger</dt><dd>${ledger.example ? 'Example household' : 'Local ledger'}</dd></dl>
    </section>
    <div class="grid settings-options">
      ${panel('Display currency', 'Switch the currency label or symbol. An amount of 100 stays 100.', `<label>Currency<select id="currency">${options(currencies, ledger.currency)}</select></label>`)}
      ${panel('JSON backup', 'Export saves a copy on your device. Import replaces the current ledger with the selected backup.', `<div class="actions"><button class="subtle" data-action="export">Export JSON</button><label class="subtle file-button">Import JSON<input id="import" type="file" accept=".json,application/json" aria-label="Import JSON"></label></div>`)}
    </div>
    ${panel('Start over', 'Both actions replace the current ledger. Export a backup first to keep a copy.', `<div class="settings-choices">
      <div><p>Begin with empty records and the default currency.</p><button class="subtle" data-action="blank">Start a blank ledger</button></div>
      <div><p>Reload the example household with fictional sample figures.</p><button class="subtle" data-action="example">Reset example data</button></div>
    </div>`)}
  </div>`;
}

const views = {
  dashboard, transactions, budgets, goals, bills, reports, planner, settings
};
