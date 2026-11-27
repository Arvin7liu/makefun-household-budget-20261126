'use strict';

const storageKey = 'fold.household.v1';
const sampleMonth = '2026-11';
const currencies = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'TWD', 'JPY'];
const categories = ['Housing', 'Food', 'Transport', 'Utilities', 'Lifestyle', 'Other'];
const colors = ['#7955de', '#a78aee', '#e7ab72', '#67aa9d', '#df8ca9', '#9a96ac'];
const records = {
  transactions: { title: 'transaction', fields: [
    ['label', 'Description', 'text'], ['date', 'Date', 'date'], ['kind', 'Type', ['Expense', 'Income']],
    ['category', 'Category', categories], ['amount', 'Amount', 'money']
  ] },
  budgets: { title: 'envelope', fields: [['category', 'Category', categories], ['limit', 'Monthly limit', 'money']] },
  goals: { title: 'goal', fields: [['label', 'Goal name', 'text'], ['target', 'Target amount', 'money'], ['saved', 'Saved so far', 'zeroMoney']] },
  bills: { title: 'bill', fields: [['label', 'Bill name', 'text'], ['day', 'Day of month', 'day'], ['category', 'Category', categories], ['amount', 'Amount', 'money']] }
};
const localMonth = () => {
  const date = new Date();
  return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0');
};

function newLedger(example) {
  const ledger = { example, currency: 'USD', transactions: [], budgets: [], goals: [], bills: [] };
  if (!example) return ledger;

  let id = 0;
  const rows = [
    ['01', 'Monthly pay', 'Income', 'Other', 5200],
    ['01', 'Rent', 'Expense', 'Housing', 1650],
    ['06', 'Metro pass', 'Expense', 'Transport', 120],
    ['09', 'Weekly groceries', 'Expense', 'Food', 142],
    ['12', 'Electricity', 'Expense', 'Utilities', 96],
    ['15', 'Side project', 'Income', 'Other', 450],
    ['16', 'Market groceries', 'Expense', 'Food', 174],
    ['18', 'Dinner out', 'Expense', 'Food', 112],
    ['20', 'Home supplies', 'Expense', 'Other', 86],
    ['23', 'Weekend groceries', 'Expense', 'Food', 184],
    ['24', 'Fuel', 'Expense', 'Transport', 144],
    ['25', 'Streaming', 'Expense', 'Lifestyle', 18],
    ['26', 'Clothing', 'Expense', 'Lifestyle', 140]
  ];
  const past = [
    // Month, income, total expenses, food, transport, utilities, lifestyle.
    ['2026-06', 5350, 3120, 585, 230, 97, 325],
    ['2026-07', 5500, 3450, 669, 255, 153, 398],
    ['2026-08', 5400, 3385, 650, 280, 188, 367],
    ['2026-09', 5650, 3790, 735, 294, 166, 490],
    ['2026-10', 5550, 3240, 590, 251, 120, 380]
  ];
  for (const [month, income, expenses, food, transport, utilities, lifestyle] of past) {
    const housing = 1650;
    const other = expenses - housing - food - transport - utilities - lifestyle;
    const spending = { Housing: housing, Food: food, Transport: transport, Utilities: utilities, Lifestyle: lifestyle, Other: other };
    ledger.transactions.push({ id: ++id, label: 'Monthly income', date: month + '-01', kind: 'Income', category: 'Other', amount: income * 100 });
    for (const [category, amount] of Object.entries(spending)) {
      const label = category === 'Housing' ? 'Rent' : category + ' expenses';
      const date = month + (category === 'Housing' ? '-02' : '-26');
      ledger.transactions.push({ id: ++id, label, date, kind: 'Expense', category, amount: amount * 100 });
    }
  }
  for (const [day, label, kind, category, amount] of rows) {
    ledger.transactions.push({ id: ++id, date: sampleMonth + '-' + day, label, kind, category, amount: amount * 100 });
  }
  [1700, 720, 350, 260, 320, 250].forEach((limit, index) => {
    ledger.budgets.push({ id: ++id, category: categories[index], limit: limit * 100 });
  });
  for (const [label, target, saved] of [['Emergency fund', 6000, 3750], ['Summer getaway', 1800, 720], ['Home repairs', 2500, 1050]]) {
    ledger.goals.push({ id: ++id, label, target: target * 100, saved: saved * 100 });
  }
  for (const [label, day, category, amount] of [['Rent', 1, 'Housing', 1650], ['Electricity', 12, 'Utilities', 96], ['Streaming', 25, 'Lifestyle', 18], ['Internet', 28, 'Utilities', 65], ['Mobile plan', 30, 'Utilities', 48]]) {
    ledger.bills.push({ id: ++id, label, day, category, amount: amount * 100 });
  }
  for (const bill of ledger.bills.slice(0, 3)) {
    ledger.transactions.find(row => row.label === bill.label && row.date.startsWith(sampleMonth)).bill = bill.id;
  }
  return ledger;
}

function validDate(value) {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(+parsed) && parsed.toISOString().slice(0, 10) === value;
}

function validateLedger(data) {
  if (typeof data?.example !== 'boolean' || !currencies.includes(data.currency)) throw Error('This file is not a Fold backup.');
  const clean = { example: data.example, currency: data.currency };
  for (const [group, { fields }] of Object.entries(records)) {
    const items = data[group];
    if (!Array.isArray(items) || items.length > 10000) throw Error('Invalid ' + group + ' list.');
    const ids = new Set();
    clean[group] = items.map(item => {
      if (!Number.isSafeInteger(item?.id) || item.id < 1 || ids.has(item.id)) throw Error('Invalid record ID.');
      ids.add(item.id);
      const row = { id: item.id };
      for (const [key, label, type] of fields) {
        const value = item[key];
        const valid = Array.isArray(type) ? type.includes(value)
          : type === 'text' ? typeof value === 'string' && value.trim().length > 0 && value.length <= 80
          : type === 'date' ? validDate(value)
          : Number.isSafeInteger(value) && value >= (type === 'zeroMoney' ? 0 : 1) && value <= (type === 'day' ? 31 : 99999999999);
        if (!valid) throw Error('Invalid ' + label.toLowerCase() + ' in ' + group + '.');
        row[key] = value;
      }
      if (group === 'transactions' && Number.isSafeInteger(item.bill) && item.bill > 0) row.bill = item.bill;
      return row;
    });
  }
  if (new Set(clean.budgets.map(row => row.category)).size !== clean.budgets.length) throw Error('Duplicate envelopes.');
  return clean;
}

function readLedger() {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) return validateLedger(JSON.parse(saved));
  } catch {
    return newLedger(true);
  }
  return newLedger(true);
}

function monthSummary(ledger, month) {
  const rows = ledger.transactions.filter(row => row.date.startsWith(month)).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  const spending = Object.fromEntries(categories.map(category => [category, 0]));
  let income = 0;
  let expenses = 0;
  for (const row of rows) {
    if (row.kind === 'Income') income += row.amount;
    else {
      expenses += row.amount;
      spending[row.category] += row.amount;
    }
  }
  return { rows, income, expenses, spending, balance: income - expenses };
}

function monthOffset(month, offset) {
  const [year, number] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year, number - 1 + offset, 1));
  return date.toISOString().slice(0, 7);
}

function billDate(month, day) {
  const [year, number] = month.split('-').map(Number);
  const last = new Date(Date.UTC(year, number, 0)).getUTCDate();
  return month + '-' + String(Math.min(day, last)).padStart(2, '0');
}

function splitIncome(income) {
  const needs = Math.round(income * .5);
  const wants = Math.round(income * .3);
  return [needs, wants, income - needs - wants];
}

function payoff(balance, apr, payment) {
  const monthly = apr / 1200;
  let interest = 0;
  let months = 0;
  if (payment <= Math.round(balance * monthly)) return null;
  while (balance > 0 && months < 1200) {
    const charge = Math.round(balance * monthly);
    interest += charge;
    balance = Math.max(0, balance + charge - payment);
    months++;
  }
  return balance === 0 ? { months, interest } : null;
}
