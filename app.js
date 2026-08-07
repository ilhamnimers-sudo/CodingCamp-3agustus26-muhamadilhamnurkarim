/**
 * Expense Tracker
 * Vanilla JS | LocalStorage | Chart.js
 * Features: Dark/Light mode · Monthly Summary · Sort
 */

// ─── Constants ───────────────────────────────────────────────
const STORAGE_KEY       = 'expense_tracker_transactions';
const THEME_KEY         = 'expense_tracker_theme';

const CATEGORY_COLORS = {
  Food:      '#f97316',
  Transport: '#3b82f6',
  Fun:       '#a855f7',
};

const MONTH_NAMES = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December',
];

// ─── State ───────────────────────────────────────────────────
let transactions   = loadFromStorage();
let chart          = null;
let summaryDate    = new Date();   // currently viewed month in summary
summaryDate.setDate(1);

// ─── DOM References ──────────────────────────────────────────
const htmlEl         = document.documentElement;
const themeToggleBtn = document.getElementById('themeToggle');
const themeIcon      = document.getElementById('themeIcon');
const themeLabel     = document.getElementById('themeLabel');

const tabTransactions = document.getElementById('tabTransactions');
const tabSummary      = document.getElementById('tabSummary');
const panelTransactions = document.getElementById('panelTransactions');
const panelSummary      = document.getElementById('panelSummary');

const form            = document.getElementById('transactionForm');
const itemNameInput   = document.getElementById('itemName');
const amountInput     = document.getElementById('amount');
const categorySelect  = document.getElementById('category');

const itemNameError   = document.getElementById('itemNameError');
const amountError     = document.getElementById('amountError');
const categoryError   = document.getElementById('categoryError');

const totalBalanceEl  = document.getElementById('totalBalance');
const transactionList = document.getElementById('transactionList');
const emptyState      = document.getElementById('emptyState');
const emptyChart      = document.getElementById('emptyChart');
const chartCanvas     = document.getElementById('spendingChart');
const sortSelect      = document.getElementById('sortSelect');

const prevMonthBtn    = document.getElementById('prevMonth');
const nextMonthBtn    = document.getElementById('nextMonth');
const monthLabelEl    = document.getElementById('monthLabel');
const statTotal       = document.getElementById('statTotal');
const statCount       = document.getElementById('statCount');
const statAvg         = document.getElementById('statAvg');
const summaryCategories = document.getElementById('summaryCategories');
const summaryList     = document.getElementById('summaryList');
const summaryEmpty    = document.getElementById('summaryEmptyState');

// ─── LocalStorage ────────────────────────────────────────────
function loadFromStorage() {
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  } catch { return []; }
}

function saveToStorage() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
}

// ─── Theme ───────────────────────────────────────────────────
function applyTheme(theme) {
  htmlEl.setAttribute('data-theme', theme);
  localStorage.setItem(THEME_KEY, theme);

  if (theme === 'dark') {
    themeIcon.textContent  = '☀️';
    themeLabel.textContent = 'Light';
  } else {
    themeIcon.textContent  = '🌙';
    themeLabel.textContent = 'Dark';
  }

  // Update chart border color to match new surface color
  if (chart) {
    const borderColor = theme === 'dark' ? '#1e293b' : '#ffffff';
    chart.data.datasets[0].borderColor = borderColor;
    chart.update();
  }
}

function initTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  const preferred = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  applyTheme(saved || preferred);
}

themeToggleBtn.addEventListener('click', () => {
  const current = htmlEl.getAttribute('data-theme');
  applyTheme(current === 'dark' ? 'light' : 'dark');
});

// ─── Tabs ────────────────────────────────────────────────────
function switchTab(tab) {
  if (tab === 'transactions') {
    tabTransactions.classList.add('active');
    tabSummary.classList.remove('active');
    tabTransactions.setAttribute('aria-selected', 'true');
    tabSummary.setAttribute('aria-selected', 'false');
    panelTransactions.hidden = false;
    panelSummary.hidden      = true;
  } else {
    tabSummary.classList.add('active');
    tabTransactions.classList.remove('active');
    tabSummary.setAttribute('aria-selected', 'true');
    tabTransactions.setAttribute('aria-selected', 'false');
    panelSummary.hidden      = false;
    panelTransactions.hidden = true;
    renderSummary();
  }
}

tabTransactions.addEventListener('click', () => switchTab('transactions'));
tabSummary.addEventListener('click',      () => switchTab('summary'));

// ─── Validation ──────────────────────────────────────────────
function clearErrors() {
  itemNameError.textContent = '';
  amountError.textContent   = '';
  categoryError.textContent = '';
  itemNameInput.classList.remove('invalid');
  amountInput.classList.remove('invalid');
  categorySelect.classList.remove('invalid');
}

function validate() {
  let valid = true;

  if (!itemNameInput.value.trim()) {
    itemNameError.textContent = 'Item name is required.';
    itemNameInput.classList.add('invalid');
    valid = false;
  }

  const amt = amountInput.value.trim();
  if (!amt || isNaN(Number(amt)) || Number(amt) <= 0) {
    amountError.textContent = 'Please enter a valid amount greater than 0.';
    amountInput.classList.add('invalid');
    valid = false;
  }

  if (!categorySelect.value) {
    categoryError.textContent = 'Please select a category.';
    categorySelect.classList.add('invalid');
    valid = false;
  }

  return valid;
}

// ─── Formatting ──────────────────────────────────────────────
function formatCurrency(value) {
  return 'Rp ' + Number(value).toLocaleString('id-ID');
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// ─── Sorting ─────────────────────────────────────────────────
function getSorted(list) {
  const mode = sortSelect.value;
  const copy = [...list];

  switch (mode) {
    case 'newest':      return copy.sort((a, b) => b.createdAt - a.createdAt);
    case 'oldest':      return copy.sort((a, b) => a.createdAt - b.createdAt);
    case 'amount-desc': return copy.sort((a, b) => b.amount - a.amount);
    case 'amount-asc':  return copy.sort((a, b) => a.amount - b.amount);
    case 'category':    return copy.sort((a, b) => a.category.localeCompare(b.category) || b.createdAt - a.createdAt);
    default:            return copy;
  }
}

// ─── Render All ──────────────────────────────────────────────
function renderAll() {
  renderBalance();
  renderList();
  renderChart();
  if (!panelSummary.hidden) renderSummary();
}

// ─── Balance ─────────────────────────────────────────────────
function renderBalance() {
  const total = transactions.reduce((sum, t) => sum + t.amount, 0);
  totalBalanceEl.textContent = formatCurrency(total);
}

// ─── Transaction List ────────────────────────────────────────
function renderList() {
  transactionList.querySelectorAll('.transaction-item').forEach(el => el.remove());

  if (transactions.length === 0) {
    emptyState.style.display = 'block';
    return;
  }

  emptyState.style.display = 'none';
  getSorted(transactions).forEach(t => {
    transactionList.appendChild(createTransactionElement(t));
  });
}

function createTransactionElement(transaction, showDelete = true) {
  const div = document.createElement('div');
  div.className = `transaction-item ${transaction.category}`;
  div.dataset.id = transaction.id;

  div.innerHTML = `
    <div class="transaction-info">
      <div class="transaction-name" title="${escapeHtml(transaction.name)}">${escapeHtml(transaction.name)}</div>
      <div class="transaction-meta">
        <span class="transaction-amount">${formatCurrency(transaction.amount)}</span>
        <span class="category-badge badge-${transaction.category}">${transaction.category}</span>
      </div>
    </div>
    ${showDelete ? `<button class="btn-delete" aria-label="Delete ${escapeHtml(transaction.name)}" data-id="${transaction.id}">🗑</button>` : ''}
  `;

  return div;
}

// ─── Chart ───────────────────────────────────────────────────
function renderChart() {
  const totals = { Food: 0, Transport: 0, Fun: 0 };
  transactions.forEach(t => { totals[t.category] += t.amount; });

  const categories = Object.keys(totals).filter(k => totals[k] > 0);
  const hasData    = categories.length > 0;

  emptyChart.style.display   = hasData ? 'none'  : 'block';
  chartCanvas.style.display  = hasData ? 'block' : 'none';

  if (!hasData) {
    if (chart) { chart.destroy(); chart = null; }
    return;
  }

  const isDark     = htmlEl.getAttribute('data-theme') === 'dark';
  const borderCol  = isDark ? '#1e293b' : '#ffffff';
  const data       = categories.map(k => totals[k]);
  const colors     = categories.map(k => CATEGORY_COLORS[k]);
  const labels     = categories.map(k => `${k} (${formatCurrency(totals[k])})`);

  if (chart) {
    chart.data.labels = labels;
    chart.data.datasets[0].data            = data;
    chart.data.datasets[0].backgroundColor = colors;
    chart.data.datasets[0].borderColor     = borderCol;
    chart.update();
  } else {
    chart = new Chart(chartCanvas, {
      type: 'pie',
      data: {
        labels,
        datasets: [{
          data,
          backgroundColor: colors,
          borderColor: borderCol,
          borderWidth: 3,
          hoverOffset: 8,
        }],
      },
      options: {
        responsive: true,
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              padding: 16,
              color: isDark ? '#94a3b8' : '#64748b',
              font: { size: 13, family: "'Segoe UI', system-ui, sans-serif" },
              usePointStyle: true,
              pointStyleWidth: 10,
            },
          },
          tooltip: {
            callbacks: {
              label(ctx) {
                const total = ctx.dataset.data.reduce((a, b) => a + b, 0);
                const pct   = ((ctx.parsed / total) * 100).toFixed(1);
                return ` ${formatCurrency(ctx.parsed)}  (${pct}%)`;
              },
            },
          },
        },
      },
    });
  }
}

// ─── Monthly Summary ─────────────────────────────────────────
function getMonthTransactions(date) {
  const y = date.getFullYear();
  const m = date.getMonth();
  return transactions.filter(t => {
    const d = new Date(t.createdAt);
    return d.getFullYear() === y && d.getMonth() === m;
  });
}

function renderSummary() {
  monthLabelEl.textContent = `${MONTH_NAMES[summaryDate.getMonth()]} ${summaryDate.getFullYear()}`;

  const monthly = getMonthTransactions(summaryDate);
  const total   = monthly.reduce((s, t) => s + t.amount, 0);
  const count   = monthly.length;
  const avg     = count > 0 ? total / count : 0;

  statTotal.textContent = formatCurrency(total);
  statCount.textContent = count;
  statAvg.textContent   = formatCurrency(avg);

  // Category breakdown bars
  const catTotals = { Food: 0, Transport: 0, Fun: 0 };
  monthly.forEach(t => { catTotals[t.category] += t.amount; });

  summaryCategories.innerHTML = '';
  Object.entries(catTotals).forEach(([cat, amt]) => {
    const pct = total > 0 ? (amt / total) * 100 : 0;
    const row = document.createElement('div');
    row.className = 'summary-cat-row';
    row.innerHTML = `
      <span class="summary-cat-label">
        <span class="category-badge badge-${cat}">${cat}</span>
      </span>
      <div class="summary-cat-bar-wrap">
        <div class="summary-cat-bar" style="width:${pct}%; background:${CATEGORY_COLORS[cat]};"></div>
      </div>
      <span class="summary-cat-amount">${formatCurrency(amt)}</span>
    `;
    summaryCategories.appendChild(row);
  });

  // Transaction list for this month
  summaryList.querySelectorAll('.transaction-item').forEach(el => el.remove());

  if (monthly.length === 0) {
    summaryEmpty.style.display = 'block';
    return;
  }

  summaryEmpty.style.display = 'none';
  // Sort by newest in summary
  [...monthly].sort((a, b) => b.createdAt - a.createdAt).forEach(t => {
    summaryList.appendChild(createTransactionElement(t, false));
  });
}

prevMonthBtn.addEventListener('click', () => {
  summaryDate.setMonth(summaryDate.getMonth() - 1);
  renderSummary();
});

nextMonthBtn.addEventListener('click', () => {
  summaryDate.setMonth(summaryDate.getMonth() + 1);
  renderSummary();
});

// ─── Add Transaction ─────────────────────────────────────────
function addTransaction(name, amount, category) {
  transactions.push({
    id:        crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(),
    name:      name.trim(),
    amount:    parseFloat(amount),
    category,
    createdAt: Date.now(),
  });
  saveToStorage();
  renderAll();
}

// ─── Delete Transaction ──────────────────────────────────────
function deleteTransaction(id) {
  transactions = transactions.filter(t => t.id !== id);
  saveToStorage();
  renderAll();
}

// ─── Event Handlers ──────────────────────────────────────────
form.addEventListener('submit', e => {
  e.preventDefault();
  clearErrors();
  if (!validate()) return;
  addTransaction(itemNameInput.value, amountInput.value, categorySelect.value);
  form.reset();
  itemNameInput.focus();
});

transactionList.addEventListener('click', e => {
  const btn = e.target.closest('.btn-delete');
  if (btn?.dataset.id) deleteTransaction(btn.dataset.id);
});

sortSelect.addEventListener('change', renderList);

itemNameInput.addEventListener('input', () => {
  itemNameError.textContent = '';
  itemNameInput.classList.remove('invalid');
});
amountInput.addEventListener('input', () => {
  amountError.textContent = '';
  amountInput.classList.remove('invalid');
});
categorySelect.addEventListener('change', () => {
  categoryError.textContent = '';
  categorySelect.classList.remove('invalid');
});

// ─── Init ────────────────────────────────────────────────────
initTheme();
renderAll();
