'use strict';

let ledger = readLedger();
let month = ledger.example ? sampleMonth : localMonth();
let page;
let noticeTimer;
const view = document.querySelector('#view');
const monthInput = document.querySelector('#month');
const editor = document.querySelector('#editor');

function notify(message) {
  const notice = editor.open ? editor.querySelector('.form-notice') : document.querySelector('#notice');
  notice.textContent = message;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { notice.textContent = ''; }, 4500);
}

function save(next, message) {
  try {
    const validated = validateLedger(next);
    localStorage.setItem(storageKey, JSON.stringify(validated));
    ledger = validated;
  } catch (error) {
    notify(error.message || 'Could not save in this browser.');
    return false;
  }
  if (message) notify(message);
  return true;
}

function filterTransactions() {
  const search = document.querySelector('#search').value.trim().toLowerCase();
  const kind = document.querySelector('#kind').value;
  const category = document.querySelector('#category').value;
  const { rows } = monthSummary(ledger, month);
  document.querySelector('#results').innerHTML = transactionTable(rows.filter(row =>
    row.label.toLowerCase().includes(search) &&
    (kind === 'All types' || row.kind === kind) &&
    (category === 'All categories' || row.category === category)), true);
}

function render() {
  monthInput.value = month;
  document.querySelector('#data-label').innerHTML = ledger.example
    ? '<span class="data-dot"></span><strong>Example household</strong><span class="sample-copy">Sample numbers · replace with yours</span>'
    : '<span class="data-dot"></span><strong>Local ledger</strong>';
  document.querySelector('#navigation').innerHTML = pages.map(([route, title, icon]) =>
    `<a href="#${route}" ${route === page ? 'aria-current="page"' : ''}><span aria-hidden="true">${icon}</span>${title}</a>`).join('');
  const nav = document.querySelector('#navigation');
  const active = nav.querySelector('[aria-current]');
  if (nav.scrollWidth > nav.clientWidth) {
    nav.scrollLeft += active.getBoundingClientRect().left - nav.getBoundingClientRect().left - 3;
  }
  view.innerHTML = views[page](monthSummary(ledger, month));
  if (page === 'transactions') filterTransactions();
  if (page === 'planner') {
    calculate(document.querySelector('#split'));
    if (ledger.example) calculate(document.querySelector('#debt'));
  }
}

function route() {
  if (location.hash === '#content' && page) return;
  const requested = location.hash.slice(1);
  page = pages.some(([name]) => name === requested) ? requested : 'dashboard';
  render();
  window.scrollTo(0, 0);
  if (location.hash) document.querySelector('#content').focus({ preventScroll: true });
}

function fieldInput([key, label, type], row) {
  let control;
  const value = row[key] ?? '';
  if (Array.isArray(type)) control = `<select name="${key}">${options(type, value)}</select>`;
  else if (type === 'text') control = `<input name="${key}" type="text" maxlength="80" value="${esc(value)}" required>`;
  else if (type === 'date') control = `<input name="${key}" type="date" min="1000-01-01" max="9999-12-31" value="${value || month + '-01'}" required>`;
  else {
    const day = type === 'day';
    const min = day ? 1 : type === 'zeroMoney' ? 0 : '.01';
    control = `<input name="${key}" type="number" min="${min}" max="${day ? 31 : '999999999.99'}" step="${day ? 1 : '.01'}" value="${day || value === '' ? value : value / 100}" required>`;
  }
  return `<label>${label}${type.endsWith?.('Money') || type === 'money' ? ' (' + ledger.currency + ')' : ''}${control}</label>`;
}

function openEditor(group, id) {
  const { title, fields } = records[group];
  const row = ledger[group].find(item => item.id === id);
  if (!row && group === 'budgets' && ledger.budgets.length === categories.length) {
    notify('Every category already has an envelope. Edit an existing limit.');
    return;
  }
  editor.innerHTML = `<form class="stack" id="record" data-group="${group}" data-id="${id || ''}"><h2 id="editor-title">${row ? 'Edit' : 'Add'} ${title}</h2>
    ${fields.map(field => {
      if (group !== 'budgets' || field[0] !== 'category') return fieldInput(field, row || {});
      const available = categories.filter(category => category === row?.category || !ledger.budgets.some(item => item.category === category));
      return fieldInput([field[0], field[1], available], row || {});
    }).join('')}
    <p class="form-notice negative" role="status"></p><div class="actions"><button class="primary">Save ${title}</button><button type="button" class="subtle" data-action="cancel">Cancel</button>
    ${row ? '<button type="button" class="subtle negative" data-action="delete">Delete</button>' : ''}</div></form>`;
  editor.showModal();
}

function nextId(group) {
  const rows = group === 'bills' ? [...ledger.bills.map(row => row.id), ...ledger.transactions.map(row => row.bill || 0)] : ledger[group].map(row => row.id);
  const used = new Set(rows);
  let id = Math.max(0, ...rows) + 1;
  if (!Number.isSafeInteger(id)) {
    id = 1;
    while (used.has(id)) id++;
  }
  return id;
}

function saveRecord(form) {
  const { group, id } = form.dataset;
  const old = ledger[group].find(row => row.id === Number(id));
  const row = { ...old, id: old?.id ?? nextId(group) };
  const values = new FormData(form);
  for (const [key, , type] of records[group].fields) {
    const value = values.get(key);
    row[key] = type === 'money' || type === 'zeroMoney' ? Math.round(Number(value) * 100) : type === 'day' ? Number(value) : value.trim();
  }
  if (row.bill && (old.date !== row.date || row.kind !== 'Expense')) delete row.bill;
  const list = old ? ledger[group].map(item => item.id === old.id ? row : item) : [...ledger[group], row];
  if (save({ ...ledger, [group]: list }, 'Saved locally.')) {
    if (group === 'transactions') month = row.date.slice(0, 7);
    editor.close();
    render();
  }
}

function calculate(form) {
  const values = new FormData(form);
  if (form.id === 'split') {
    const income = Math.round(Number(values.get('income')) * 100);
    const needs = Math.round(income * .5);
    const wants = Math.round(income * .3);
    form.querySelector('output').innerHTML = `<div class="split-results"><span>Needs<strong>${money(needs)}</strong></span><span>Wants<strong>${money(wants)}</strong></span><span>Savings<strong>${money(income - needs - wants)}</strong></span></div>`;
  } else {
    const result = payoff(Math.round(Number(values.get('balance')) * 100), Number(values.get('apr')), Math.round(Number(values.get('payment')) * 100));
    form.querySelector('output').textContent = result
      ? `${result.months} ${result.months === 1 ? 'month' : 'months'} to pay off · ${money(result.interest)} estimated interest`
      : 'Increase the monthly payment to cover interest and finish within 100 years.';
  }
}

document.addEventListener('submit', event => {
  event.preventDefault();
  if (event.target.id === 'record') saveRecord(event.target);
  else calculate(event.target);
});

document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  const { edit: group, id, pay, period, action } = button.dataset;
  if (group) openEditor(group, Number(id));
  if (period) {
    month = period;
    location.hash = 'dashboard';
  }
  if (pay) {
    const bill = ledger.bills.find(row => row.id === Number(pay));
    const date = billDate(month, bill.day);
    if (ledger.transactions.some(row => row.bill === bill.id && row.kind === 'Expense' && row.date.startsWith(month))) return;
    const row = { id: nextId('transactions'), bill: bill.id, label: bill.label, date, kind: 'Expense', category: bill.category, amount: bill.amount };
    if (save({ ...ledger, transactions: [...ledger.transactions, row] }, 'Bill logged as an expense.')) render();
  }
  if (action === 'cancel') editor.close();
  if (action === 'delete' && confirm('Delete this record?')) {
    const form = editor.querySelector('form');
    const { group: collection, id: recordId } = form.dataset;
    if (save({ ...ledger, [collection]: ledger[collection].filter(row => row.id !== Number(recordId)) }, 'Record deleted.')) {
      editor.close();
      render();
    }
  }
  if ((action === 'example' || action === 'blank') && confirm('Replace the current ledger?')) {
    const example = action === 'example';
    if (save(newLedger(example), example ? 'Example household restored.' : 'Blank ledger ready.')) {
      month = example ? sampleMonth : localMonth();
      render();
    }
  }
  if (action === 'export') {
    const url = URL.createObjectURL(new Blob([JSON.stringify(ledger, null, 2)], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'fold-budget.json';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
});

document.addEventListener('input', event => {
  if (['search', 'kind', 'category'].includes(event.target.id)) filterTransactions();
});

document.addEventListener('change', async event => {
  const field = event.target;
  if (field.id === 'month') {
    if (validDate(field.value + '-01')) month = field.value;
    render();
  }
  if (field.id === 'currency') {
    save({ ...ledger, currency: field.value }, 'Currency updated.');
    render();
  }
  if (field.id === 'import') {
    const file = field.files[0];
    if (!file) return;
    try {
      if (file.size > 4000000) throw Error('Backup exceeds the 4 MB import limit.');
      const next = validateLedger(JSON.parse(await file.text()));
      if (confirm('Replace the current ledger with this backup?') && save(next, 'Backup imported.')) {
        month = next.transactions.map(row => row.date.slice(0, 7)).sort().at(-1) || localMonth();
        render();
      }
    } catch (error) {
      notify(error.message);
    }
    field.value = '';
  }
});

window.addEventListener('hashchange', route);
route();
