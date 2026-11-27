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

function cashChart() {
  const months = Array.from({ length: 6 }, (_, index) => monthOffset(month, index - 5));
  const data = months.map(period => monthSummary(ledger, period));
  const peak = Math.max(100, ...data.flatMap(({ income, expenses }) => [income, expenses]));
  const interval = 10 ** Math.floor(Math.log10(peak));
  const ceiling = Math.ceil(peak / interval) * interval;
  return `<div class="legend"><span><i></i>Income</span><span><i></i>Expenses</span></div>
    <div class="chart"><div class="ticks" aria-hidden="true">${[1, .75, .5, .25, 0].map(mark => `<span>${money(ceiling * mark, true)}</span>`).join('')}</div>
    <div class="plot">${data.map(({ income, expenses }, index) => {
      const label = dateLabel(months[index] + '-01', { month: 'short' });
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
  if (!rows.length) return empty('No transactions match this view.');
  return `<table class="transactions"><thead><tr><th scope="col">Description</th><th scope="col">Date</th><th scope="col">Amount</th>${editable ? '<th scope="col"><span class="sr-only">Edit</span></th>' : ''}</tr></thead><tbody>
    ${rows.map(row => `<tr><td><strong>${esc(row.label)}</strong><small>${row.kind === 'Income' ? 'Income' : row.category}</small></td><td>${shortDate(row.date)}</td><td class="${row.kind === 'Income' ? 'positive' : ''}">${row.kind === 'Income' ? '+' : '−'}${money(row.amount)}</td>${editable ? `<td>${edit('transactions', row.id)}</td>` : ''}</tr>`).join('')}
    </tbody></table>`;
}

function envelopes(summary, editable = false) {
  if (!ledger.budgets.length) return empty('Add an envelope to set a monthly category limit.');
  return `<div class="envelopes">${ledger.budgets.map(row => {
    const spent = summary.spending[row.category];
    const left = row.limit - spent;
    return `<article class="envelope"><div class="row"><strong>${row.category}</strong><span>${money(spent)} / ${money(row.limit)}</span>${editable ? edit('budgets', row.id) : ''}</div>
      ${progress(spent, row.limit, row.category, left < 0 ? '#b33a5f' : colors[categories.indexOf(row.category)])}
      <small class="${left < 0 ? 'negative' : ''}">${money(Math.abs(left))} ${left < 0 ? 'over budget' : 'left'}</small></article>`;
  }).join('')}</div>`;
}

function dashboard(summary) {
  const planned = ledger.budgets.reduce((sum, row) => sum + row.limit, 0);
  const tracked = ledger.budgets.reduce((sum, row) => sum + summary.spending[row.category], 0);
  const cards = [
    ['Income', summary.income, 'Money received', '↙'],
    ['Expenses', summary.expenses, 'Money spent', '↗'],
    ['Net cash flow', summary.balance, 'Income less expenses', '≈'],
    ['Envelope room', planned - tracked, 'Across planned categories', '◈']
  ];
  return heading('Budget overview', `Your household cash flow for ${monthLabel(month)}.`, add('transactions', 'Add transaction')) +
    `<div class="metrics">${cards.map(([title, value, caption, icon], index) => `<article class="metric ${index === 2 ? 'featured' : ''}"><div class="row"><span>${title}</span><i aria-hidden="true">${icon}</i></div><strong>${money(value)}</strong><small>${caption}</small></article>`).join('')}</div>
    <div class="grid charts">${panel('Cash flow', 'Income and expenses across six months', cashChart(), link('reports', 'View reports'))}
    ${panel('Spending mix', monthLabel(month) + ' by category', categoryChart(summary))}</div>
    <div class="grid lower">${panel('Envelope check', 'Spending against your monthly limits', envelopes(summary), link('budgets', 'All envelopes'))}
    ${panel('Latest activity', 'Most recent transactions this month', transactionTable(summary.rows.slice(0, 5)), link('transactions', 'All transactions'))}</div>`;
}

function transactions() {
  return heading('Transactions', 'Log income and expenses for ' + monthLabel(month) + '.', add('transactions', 'Add transaction')) +
    panel('Transaction ledger', 'Filter the selected month by description, type or category.', `<div class="filters">
      <label>Search<input id="search" type="search" placeholder="Search descriptions"></label>
      <label>Type<select id="kind">${options(['All types', 'Expense', 'Income'])}</select></label>
      <label>Category<select id="category">${options(['All categories', ...categories])}</select></label>
    </div><div id="results" aria-live="polite"></div>`);
}

function goals() {
  return heading('Savings goals', 'Track balances for the things you are saving toward.', add('goals', 'Add goal')) +
    (ledger.goals.length ? `<div class="tile-grid">${ledger.goals.map(row => panel(esc(row.label), ratio(row.saved, row.target) + '% funded',
      `<p class="big">${money(row.saved)}</p>${progress(row.saved, row.target, row.label)}<p class="muted">${money(Math.max(0, row.target - row.saved))} to reach ${money(row.target)}</p>`, edit('goals', row.id))).join('')}</div>`
      : panel('Your goals', 'Update the saved balance as you set money aside.', empty('Add a goal to begin tracking your progress.')));
}

function bills() {
  const sorted = [...ledger.bills].sort((a, b) => a.day - b.day);
  const paid = row => ledger.transactions.some(item => item.bill === row.id && item.kind === 'Expense' && item.date.startsWith(month));
  const outstanding = sorted.reduce((sum, row) => sum + (paid(row) ? 0 : row.amount), 0);
  return heading('Recurring bills', `Monthly schedule for ${monthLabel(month)}.`, add('bills', 'Add bill')) +
    panel('Bill schedule', `${money(outstanding)} left to log. Logging a bill creates an expense on its scheduled date.`,
      sorted.length ? `<div class="bill-list">${sorted.map(row => `<article class="bill"><time datetime="${billDate(month, row.day)}">${shortDate(billDate(month, row.day))}</time>
      <div><strong>${esc(row.label)}</strong><small>${row.category}</small></div><strong>${money(row.amount)}</strong>
      ${paid(row) ? '<span class="pill">Logged</span>' : `<button class="subtle" data-pay="${row.id}">Log expense</button>`}${edit('bills', row.id)}</article>`).join('')}</div>`
      : empty('Add a bill to see it on your monthly schedule.'));
}

function reports(summary) {
  const periods = Array.from({ length: 6 }, (_, index) => monthOffset(month, -index));
  return heading('Reports', 'Review trends and compare cash flow across months.') +
    `<div class="grid charts">${panel('Six-month cash flow', 'Income compared with expenses', cashChart())}
      ${panel('Spending mix', monthLabel(month) + ' by category', categoryChart(summary))}</div>` +
    panel('Monthly totals', 'Select a month to inspect its dashboard.', `<table><thead><tr><th>Month</th><th>Income</th><th>Expenses</th><th>Net</th></tr></thead><tbody>
      ${periods.map(period => {
        const item = monthSummary(ledger, period);
        return `<tr><td><button class="text-link" data-period="${period}">${monthLabel(period)}</button></td><td>${money(item.income)}</td><td>${money(item.expenses)}</td><td>${money(item.balance)}</td></tr>`;
      }).join('')}</tbody></table>`);
}

function planner(summary) {
  return heading('Planner', 'Estimate a spending split and a debt payoff timeline.') + `<div class="grid">
    ${panel('50 / 30 / 20', 'Divide monthly take-home income into needs, wants and savings.', `<form id="split" class="stack">
      <label>Monthly take-home income (${ledger.currency})<input name="income" type="number" min="0" max="999999999.99" step=".01" value="${summary.income / 100}" required></label>
      <button class="primary">Calculate split</button><output id="split-result" aria-live="polite"></output></form>`)}
    ${panel('Debt payoff', 'Assumes fixed APR, monthly interest, and no new charges or fees.', `<form id="debt" class="stack">
      <label>Balance (${ledger.currency})<input name="balance" type="number" min=".01" max="999999999.99" step=".01" value="${ledger.example ? 4200 : ''}" required></label>
      <label>Annual percentage rate (%)<input name="apr" type="number" min="0" max="1000" step=".01" value="${ledger.example ? 18 : ''}" required></label>
      <label>Monthly payment (${ledger.currency})<input name="payment" type="number" min=".01" max="999999999.99" step=".01" value="${ledger.example ? 250 : ''}" required></label>
      <button class="primary">Estimate payoff</button><output id="debt-result" aria-live="polite"></output></form>`)}
    </div>`;
}

function settings() {
  return heading('Settings', 'Manage your local ledger, example figures and backups.') + `<div class="grid">
    ${panel('Display currency', 'Changes how amounts are labeled. Amounts are kept at face value.', `<label>Currency<select id="currency">${options(currencies, ledger.currency)}</select></label>`)}
    ${panel('Local backup', 'Export downloads a JSON copy. Import replaces this browser’s current ledger.', `<div class="actions"><button class="subtle" data-action="export">Export JSON</button><label class="subtle file-button">Import JSON<input id="import" type="file" accept=".json,application/json" aria-label="Import JSON"></label></div>`)}
    ${panel('Ledger data', 'Choose a blank ledger or restore the example household. Either choice replaces current records.', '<div class="actions"><button class="subtle" data-action="blank">Start a blank ledger</button><button class="subtle" data-action="example">Reset example data</button></div>')}
    </div>`;
}

const views = {
  dashboard, transactions, budgets: summary => heading('Envelopes', 'Set one recurring monthly limit per spending category.', add('budgets', 'Add envelope')) +
    panel('Category envelopes', 'Actual spending for ' + monthLabel(month), envelopes(summary, true)),
  goals, bills, reports, planner, settings
};
