/* KhataAuto - Main SPA Controller */
(function () {
  'use strict';

  const { parseBulkMessages, parseCsvStatement, MODES, CATEGORIES, makeSignature } = window.KhataParser;
  const Store = window.KhataStore;
  const SB = window.KhataSupabase;
  const Charts = window.KhataCharts;
  const { t } = window.KhataI18n;

  let state = Store.loadState();
  state.lang = 'en'; // Hindi is applied on top by lang.js
  {
    const samples = { cc_hdfc_7712: 12500, cc_icici_9024: 3200 };
    const fake = (c) => samples[c.id] === c.openingDue && !state.transactions.some((t) => !t.demo && t.accountLast4 === c.last4);
    if (state.openingBalance === 47450 && !state.transactions.some((t) => !t.demo)) {
      state.openingBalance = 0;
      Store.saveState(state);
    }
    if ((state.cards || []).some(fake)) {
      state.cards = state.cards.filter((c) => !fake(c));
      Store.saveState(state);
    }
  }
  let currentView = 'dashboard';
  let currentMonth = 'all';
  let parsedPreview = [];
  let previewSkipped = [];
  let selectedTxnType = 'expense';
  let activePeriod = 'monthly';
  let activeInvFilter = 'all';
  let autoSyncTimer = null;

  const $ = (id) => document.getElementById(id);

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  const INR_FMT = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
  function fmtINR(n) {
    const val = Number(n) || 0;
    return (val < 0 ? '-₹' : '₹') + INR_FMT.format(Math.abs(val));
  }

  function showToast(msg, isError) {
    const el = $('toast');
    el.textContent = msg;
    el.style.background = isError ? '#f43f5e' : '#10b981';
    el.classList.add('show');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => el.classList.remove('show'), 2900);
  }

  function catIcon(cat, type) {
    if (type === 'cc_payment') return '💳';
    const map = {
      'Food & Dining': '🍔',
      'Groceries': '🛒',
      'Shopping': '🛍️',
      'Travel & Commute': '🚕',
      'Fuel & Auto': '⛽',
      'Bills & Recharge': '⚡',
      'Rent & Housing': '🏠',
      'Entertainment': '🎬',
      'Medical & Health': '💊',
      'Loan & EMI': '🏦',
      'Mutual Fund & Stocks': '📈',
      'Gold & Silver': '🪙',
      'Investment & EMI': '📈',
      'ATM / Cash': '🏧',
      'CC Bill Payment': '💳',
      'Transfer': '🔁',
      'Salary': '💰',
      'Freelance / Business': '💼',
      'Refund / Cashback': '↩️',
      'Interest / Dividend': '🏦'
    };
    return map[cat] || (type === 'income' ? '↗️' : '💸');
  }

  function modeBadgeClass(mode) {
    if (mode === 'PhonePe') return 'badge-phonepe';
    if (mode === 'Google Pay') return 'badge-gpay';
    if (mode === 'Paytm') return 'badge-paytm';
    if (mode === 'Credit Card') return 'badge-cc';
    if (mode === 'Debit Card') return 'badge-dc';
    return '';
  }

  function sourceLabel(src) {
    const map = { sms: 'Auto SMS', notification: 'Notif', csv: 'CSV', manual: 'Manual', sync: 'Android Sync' };
    return map[src] || src;
  }

  function applyThemeAndLang() {
    document.body.classList.toggle('light', state.theme === 'light');
    document.body.classList.toggle('privacy-blur', Boolean(state.privacyBlur));
    const themeTxt = state.theme === 'light' ? '☀️ Light' : '🌙 Dark';
    $('btnToggleTheme').textContent = themeTxt;
    if ($('btnTopTheme')) $('btnTopTheme').textContent = themeTxt;
    $('btnToggleLang').textContent = state.lang === 'hi' ? '🌐 Hinglish' : '🌐 English';
    if ($('btnPrivacyBlur')) {
      $('btnPrivacyBlur').textContent = state.privacyBlur ? '🙈 Show' : '👁 Hide';
    }

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      el.textContent = t(state.lang, key);
    });
    updateTopbarTitle();
  }

  function updateTopbarTitle() {
    const titleKeys = {
      dashboard: 'navDashboard',
      import: 'navImport',
      transactions: 'navTransactions',
      cards: 'navCards',
      loans: 'navLoans',
      wealth: 'navWealth',
      reports: 'navReports',
      android: 'navAndroid',
      settings: 'navSettings'
    };
    $('topbarTitle').textContent = t(state.lang, titleKeys[currentView] || 'navDashboard');
  }

  function switchView(view) {
    window.scrollTo(0, 0); // before the page changes, so no extra layout pass
    currentView = view;
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${view}`));
    document.querySelectorAll('.nav-btn, .bnav-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
    updateTopbarTitle();
    // Only the opened page is redrawn; data changes redraw it through renderAll.
    renderView(view);
  }

  function renderView(view) {
    if (view === 'dashboard') renderDashboard();
    if (window.khataExtras && view !== 'transactions') window.khataExtras(state);
    const draw = { transactions: renderTransactions, cards: renderCards, loans: renderLoans, wealth: renderWealth, reports: renderReports, settings: renderSettings }[view];
    if (draw) draw();
  }

  function populateStaticSelects() {
    const fill = (el, items, includeAll, allLabel) => {
      if (!el) return;
      el.innerHTML = (includeAll ? `<option value="all">${allLabel}</option>` : '') +
        items.map((x) => `<option value="${esc(x)}">${esc(x)}</option>`).join('');
    };
    fill($('txMode'), MODES, false);
    fill($('txCategory'), CATEGORIES, false);
    fill($('filterMode'), MODES, true, 'All Modes');
    fill($('filterCategory'), CATEGORIES, true, 'All Categories');
    fill($('ruleCategory'), CATEGORIES, false);
  }

  function populateMonthFilter() {
    const months = new Set();
    state.transactions.forEach((tx) => {
      if (tx.date && tx.date.length >= 7) months.add(tx.date.slice(0, 7));
    });
    const sorted = Array.from(months).sort().reverse();
    const sel = $('monthFilter');
    const prev = currentMonth;
    sel.innerHTML = `<option value="all">All Months</option>` + sorted.map((ym) => {
      const [y, m] = ym.split('-');
      const label = new Date(Number(y), Number(m) - 1, 1).toLocaleString('en-IN', { month: 'short', year: 'numeric' });
      return `<option value="${ym}">${label}</option>`;
    }).join('');
    currentMonth = sorted.includes(prev) ? prev : 'all';
    sel.value = currentMonth;
  }

  function renderTxnItem(tx, compact) {
    const sign = tx.type === 'income' ? '+' : tx.type === 'cc_payment' ? '⇄ ' : '-';
    const last4Tag = tx.accountLast4 ? `<span>••${esc(tx.accountLast4)}</span>` : '';
    const autoBadge = tx.source !== 'manual' ? `<span class="badge badge-auto">${esc(sourceLabel(tx.source))}</span>` : '';
    const subMerchant = tx.bank ? `<span>${esc(tx.bank)}</span>` : '';
    return `<div class="txn-item">
      <div class="txn-ico ${tx.type}">${catIcon(tx.category, tx.type)}</div>
      <div class="txn-main">
        <div class="txn-title">${esc(tx.merchant)}</div>
        <div class="txn-meta">
          <span>${esc(tx.date)}</span>
          <span class="badge ${modeBadgeClass(tx.mode)}">${esc(tx.mode)}</span>
          <span class="badge">${esc(tx.category)}</span>
          ${last4Tag}${subMerchant}${autoBadge}
        </div>
      </div>
      <div class="txn-right">
        <div class="txn-amt ${tx.type}">${sign}${fmtINR(tx.amount)}</div>
        ${compact ? '' : `<div class="txn-actions">
          <button class="icon-btn" title="Edit" data-edit-id="${esc(tx.id)}">✎</button>
          <button class="icon-btn" title="Delete" data-del-id="${esc(tx.id)}">🗑</button>
        </div>`}
      </div>
    </div>`;
  }

  function renderDashboard() {
    // Upcoming dues alert banner
    const dues = Store.getUpcomingDues(state);
    const urgentSoon = dues.filter((d) => d.daysLeft <= 7);
    const slot = $('dueBannerSlot');
    if (urgentSoon.length > 0) {
      const nearest = urgentSoon[0];
      const totalSoon = urgentSoon.reduce((s, d) => s + d.amount, 0);
      slot.innerHTML = `<div class="due-banner">
        <div>
          <span class="due-badge ${nearest.urgency}">${nearest.daysLeft === 0 ? 'Due Today!' : `In ${nearest.daysLeft}d`}</span>
          <strong style="margin-left:8px;">${esc(nearest.title)}</strong> (${fmtINR(nearest.amount)})
          ${urgentSoon.length > 1 ? ` • +${urgentSoon.length - 1} more bill(s) in 7d (Total ${fmtINR(totalSoon)})` : ''}
        </div>
        <button class="btn btn-sm" id="btnBannerReports">View Bills →</button>
      </div>`;
      $('btnBannerReports').onclick = () => switchView('reports');
    } else {
      slot.innerHTML = '';
    }

    const sum = Store.computeSummary(state, currentMonth);
    $('kpiIncome').textContent = fmtINR(sum.income);
    $('kpiExpense').textContent = fmtINR(sum.expense);
    $('kpiBalance').textContent = fmtINR(sum.bankBalance);
    $('kpiCardDue').textContent = fmtINR(sum.totalCardDue);

    $('kpiExpenseSub').textContent = `${t(state.lang, 'ccSpendLabel')}: ${fmtINR(sum.ccSpend)}`;
    $('kpiSavingsSub').textContent = `${t(state.lang, 'netSavings')}: ${fmtINR(sum.netSavings)}`;
    $('kpiCardPaidSub').textContent = `${t(state.lang, 'ccPaidLabel')}: ${fmtINR(sum.ccPayments)}`;

    // Budget progress
    const budget = Math.max(1, Number(state.monthlyBudget) || 45000);
    const pct = Math.min(100, Math.round((sum.expense / budget) * 100));
    $('budgetText').textContent = `${fmtINR(sum.expense)} ${t(state.lang, 'spentOf')} ${fmtINR(budget)} (${pct}%)`;
    const bar = $('budgetBar');
    bar.style.width = `${pct}%`;
    bar.style.background = pct >= 95 ? 'var(--expense)' : pct >= 75 ? 'var(--warning)' : 'var(--income)';

    // Smart Insights Strip
    const topModeEntry = Object.entries(sum.byMode).sort((a, b) => b[1] - a[1])[0];
    const topCatEntry = Object.entries(sum.byCategory).sort((a, b) => b[1] - a[1])[0];
    const savingsRate = sum.income > 0 ? Math.round(((sum.income - sum.expense) / sum.income) * 100) : 0;
    const uniqueDays = new Set(sum.filteredTransactions.filter((t) => t.type === 'expense').map((t) => t.date)).size;
    const avgDaily = uniqueDays > 0 ? Math.round(sum.expense / uniqueDays) : 0;
    $('insightsStrip').innerHTML = `
      <div class="insight-pill"><span>Savings Rate</span><strong style="color:${savingsRate >= 0 ? 'var(--income)' : 'var(--expense)'}">${savingsRate}%</strong></div>
      <div class="insight-pill"><span>Top Mode</span><strong>${topModeEntry ? `${esc(topModeEntry[0])} (${fmtINR(topModeEntry[1])})` : '—'}</strong></div>
      <div class="insight-pill"><span>Top Category</span><strong>${topCatEntry ? `${esc(topCatEntry[0])}` : '—'}</strong></div>
      <div class="insight-pill"><span>Avg Active Day</span><strong>${fmtINR(avgDaily)}/day</strong></div>
    `;

    // Charts
    Charts.renderMonthlyBar($('chartMonthly'), state.transactions);
    Charts.renderDonut($('chartCategory'), sum.byCategory);
    Charts.renderModeBars($('chartModes'), sum.byMode);
    Charts.renderDailyTrend($('chartDailyTrend'), state.transactions);

    // AI Financial Health Scorecard (CIBIL-style 300-900)
    const sc = Store.computeFinancialScore(state);
    Charts.renderScoreGauge($('chartScoreGauge'), sc);
    const gradeBadge = $('scoreGradeBadge');
    if (gradeBadge) {
      gradeBadge.textContent = `${sc.score} • ${sc.grade}`;
      gradeBadge.style.background = `${sc.gradeColor}26`;
      gradeBadge.style.color = sc.gradeColor;
      gradeBadge.style.border = `1px solid ${sc.gradeColor}66`;
    }
    const pBox = $('scorePillars');
    if (pBox) {
      pBox.innerHTML = sc.pillars.map((p) => `<div class="pillar-row">
        <div class="pillar-top">
          <span>${esc(p.label)} <small style="color:var(--text-muted)">(${esc(p.detail)})</small></span>
          <strong style="color:${p.color}">${p.val}/100</strong>
        </div>
        <div class="progress-track" style="height:6px;"><div class="progress-fill" style="width:${p.val}%;background:${p.color}"></div></div>
      </div>`).join('');
    }
    const tBox = $('scoreTips');
    if (tBox) {
      tBox.innerHTML = sc.tips.map((tip) => `<div class="ai-tip">💡 ${esc(tip)}</div>`).join('');
    }

    // Recent transactions
    const recent = sum.filteredTransactions.slice(0, 6);
    const container = $('recentTxnList');
    if (recent.length === 0) {
      container.innerHTML = `<div class="empty-state">
        <div class="empty-ico">⚡</div>
        <h3>${esc(t(state.lang, 'noTxnsTitle'))}</h3>
        <p>${esc(t(state.lang, 'noTxnsSub'))}</p>
        <div class="row-flex" style="justify-content:center;">
          <button class="btn btn-primary" id="emptyDemoBtn">✨ ${esc(t(state.lang, 'loadDemo'))}</button>
          <button class="btn" id="emptyImportBtn">📋 Paste SMS</button>
        </div>
      </div>`;
      $('emptyDemoBtn').onclick = loadDemoSmsAndImport;
      $('emptyImportBtn').onclick = () => switchView('import');
    } else {
      container.innerHTML = `<div class="txn-list">${recent.map((tx) => renderTxnItem(tx, true)).join('')}</div>`;
    }
  }

  function getFilteredTransactions() {
    const q = ($('searchInput').value || '').trim().toLowerCase();
    const fType = $('filterType').value;
    const fMode = $('filterMode').value;
    const fCat = $('filterCategory').value;
    const fSrc = $('filterSource').value;

    return state.transactions.filter((tx) => {
      if (currentMonth !== 'all' && !(tx.date || '').startsWith(currentMonth)) return false;
      if (fType !== 'all' && tx.type !== fType) return false;
      if (fMode !== 'all' && tx.mode !== fMode) return false;
      if (fCat !== 'all' && tx.category !== fCat) return false;
      if (fSrc !== 'all' && tx.source !== fSrc) return false;
      if (q) {
        const hay = `${tx.merchant} ${tx.bank || ''} ${tx.category} ${tx.mode} ${tx.ref || ''} ${tx.accountLast4 || ''} ${tx.note || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  let shown = 40;
  let shownFor = '';
  function renderTransactions() {
    const list = getFilteredTransactions();
    $('txnCount').textContent = list.length;
    const box = $('allTxnList');
    if (list.length === 0) {
      box.innerHTML = `<div class="chart-empty">No matching transactions found.</div>`;
      return;
    }
    // Only a screenful or two is drawn; thousands of rows made every tap slow.
    const key = ['searchInput', 'filterType', 'filterMode', 'filterCategory', 'filterSource', 'globalMonth'].map((id) => ($(id) || {}).value).join('|');
    if (key !== shownFor) { shownFor = key; shown = 40; }
    const hi = localStorage.getItem('khata_ui_lang') === 'hi';
    const more = list.length > shown ? `<button type="button" class="btn btn-sm" id="txnMore">${hi ? 'और दिखाएँ' : 'Show more'} (${list.length - shown})</button>` : '';
    box.innerHTML = `<div class="txn-list">${list.slice(0, shown).map((tx) => renderTxnItem(tx, false)).join('')}</div>${more}`;
    if (more) $('txnMore').onclick = () => { shown += 40; renderTransactions(); };
    box.querySelectorAll('[data-edit-id]').forEach((btn) => {
      btn.onclick = () => openTxnModal(btn.dataset.editId);
    });
    box.querySelectorAll('[data-del-id]').forEach((btn) => {
      btn.onclick = () => deleteTxn(btn.dataset.delId);
    });
  }

  function renderCards() {
    const cards = Store.computeCardStats(state);
    const grid = $('cardsGrid');
    if (!cards.length) {
      grid.innerHTML = `<div class="card empty-state" style="grid-column:1/-1;">
        <div class="empty-ico">💳</div>
        <h3>No credit cards added</h3>
        <p>Import a Credit Card SMS or click "+ Add Card" to start tracking card dues and limits.</p>
      </div>`;
      return;
    }
    grid.innerHTML = cards.map((c) => {
      const grad = `linear-gradient(135deg, ${c.color || '#6366f1'}, #0f172a)`;
      return `<div class="cc-visual" style="background:${grad}">
        <div class="cc-top">
          <div>
            <div class="cc-bank">${esc(c.bank)}</div>
            <div class="cc-name">${esc(c.name)}</div>
          </div>
          <span style="font-size:22px;">💳</span>
        </div>
        <div class="cc-num">•••• •••• •••• ${esc(c.last4)}</div>
        <div class="cc-stats-row">
          <div>Current Due<strong>${fmtINR(c.outstanding)}</strong></div>
          <div style="text-align:right;">Limit<strong>${fmtINR(c.limit)}</strong></div>
        </div>
        <div class="cc-bar"><div style="width:${c.utilization}%"></div></div>
        <div class="cc-footer">
          <span>${c.utilization}% used • Due Day ${c.dueDay || 25}</span>
          <div style="display:flex;gap:6px;">
            <button data-pay-card="${esc(c.id)}">Pay Bill</button>
            <button data-del-card="${esc(c.id)}" title="Delete">✕</button>
          </div>
        </div>
      </div>`;
    }).join('');

    grid.querySelectorAll('[data-pay-card]').forEach((btn) => {
      btn.onclick = () => {
        const card = cards.find((x) => x.id === btn.dataset.payCard);
        if (!card) return;
        openTxnModal(null, {
          type: 'cc_payment',
          amount: card.outstanding > 0 ? card.outstanding : '',
          mode: 'Bank Transfer',
          category: 'CC Bill Payment',
          merchant: `${card.name} Bill Payment`,
          bank: card.bank,
          accountLast4: card.last4
        });
      };
    });
    grid.querySelectorAll('[data-del-card]').forEach((btn) => {
      btn.onclick = () => {
        if (!confirm('Remove this credit card? (Transactions remain saved)')) return;
        state.cards = state.cards.filter((c) => c.id !== btn.dataset.delCard);
        Store.saveState(state);
        renderCards();
        showToast('Card removed');
      };
    });
  }

  function renderSettings() {
    $('setOpeningBalance').value = state.openingBalance;
    $('setMonthlyBudget').value = state.monthlyBudget;
    renderCustomRules();
    renderSupabaseStatus();
  }

  function renderCustomRules() {
    const box = $('rulesList');
    if (!box) return;
    const rules = Array.isArray(state.customRules) ? state.customRules : [];
    if (!rules.length) {
      box.innerHTML = `<span class="helper-note">No custom rules yet.</span>`;
      return;
    }
    box.innerHTML = rules.map((r, i) => `<span class="rule-chip">
      <strong>"${esc(r.keyword)}"</strong> → ${esc(r.category)}
      <button class="icon-btn" data-del-rule="${i}" title="Remove">✕</button>
    </span>`).join('');
    box.querySelectorAll('[data-del-rule]').forEach((b) => {
      b.onclick = () => {
        state.customRules.splice(Number(b.dataset.delRule), 1);
        Store.saveState(state);
        renderCustomRules();
      };
    });
  }

  function renderSupabaseStatus(msg) {
    if (!SB) return;
    const cfg = SB.loadConfig();
    const session = SB.loadSession();
    $('sbUrl').value = cfg.url || '';
    $('sbKey').value = cfg.publishableKey || '';

    const badge = $('sbStatusBadge');
    if (session && session.user) {
      badge.textContent = 'Synced / Signed In';
      badge.className = 'badge badge-auto';
      $('sbAuthBox').style.display = 'none';
      $('sbSyncBox').style.display = 'block';
      $('sbUserEmail').textContent = session.user.email || session.user.id;
    } else if (cfg.url && cfg.publishableKey) {
      badge.textContent = 'Configured (Sign In)';
      badge.className = 'badge badge-gpay';
      $('sbAuthBox').style.display = 'block';
      $('sbSyncBox').style.display = 'none';
    } else {
      badge.textContent = 'Not Connected';
      badge.className = 'badge';
      $('sbAuthBox').style.display = 'block';
      $('sbSyncBox').style.display = 'none';
    }
    if (typeof msg === 'string') {
      $('sbFeedback').textContent = msg;
    }
  }

  function renderLoans() {
    const loans = Store.computeLoanStats(state);
    const activeLoans = loans.filter((l) => !l.isClosed);
    const monthlyTotal = activeLoans.reduce((s, l) => s + l.emi, 0);
    const remainingTotal = activeLoans.reduce((s, l) => s + l.remainingPrincipal, 0);
    const totalInterest = activeLoans.reduce((s, l) => s + l.totalInterest, 0);
    const today = new Date().getDate();
    const nextLoan = activeLoans.slice().sort((a, b) => {
      const da = ((a.dueDay || 5) - today + 31) % 31;
      const db = ((b.dueDay || 5) - today + 31) % 31;
      return da - db;
    })[0];

    $('loanKpiMonthly').textContent = fmtINR(monthlyTotal);
    $('loanKpiRemaining').textContent = fmtINR(remainingTotal);
    $('loanKpiCount').textContent = activeLoans.length;
    $('loanKpiClosedSub').textContent = `${loans.length - activeLoans.length} closed loans`;
    $('loanKpiInterest').textContent = fmtINR(totalInterest);
    $('loanKpiNextDue').textContent = nextLoan ? `Next: ${nextLoan.name} (Day ${nextLoan.dueDay})` : 'Next Due: —';

    const grid = $('loansGrid');
    if (!loans.length) {
      grid.innerHTML = `<div class="card empty-state" style="grid-column:1/-1;">
        <div class="empty-ico">🏦</div>
        <h3>No loans or EMI added yet</h3>
        <p>Add a loan or EMI, or tap <strong>Demo Loans</strong> to try it.</p>
        <div class="row-flex" style="justify-content:center;">
          <button class="btn" id="emptyDemoLoansBtn">✨ Demo Loans</button>
          <button class="btn btn-primary" id="emptyAddLoanBtn">+ Add Loan / EMI</button>
        </div>
      </div>`;
      $('emptyDemoLoansBtn').onclick = loadDemoLoans;
      $('emptyAddLoanBtn').onclick = () => openLoanModal(null);
      return;
    }

    grid.innerHTML = loans.map((l) => {
      const grad = `linear-gradient(135deg, ${l.color || '#3b82f6'}, #0f172a)`;
      return `<div class="cc-visual" style="background:${grad}">
        <div class="cc-top">
          <div>
            <div class="cc-bank">${esc(l.lender)} • ${esc(l.loanType)}</div>
            <div class="cc-name">${esc(l.name)}</div>
          </div>
          <span style="font-size:20px;">${l.isClosed ? '✅' : '🏦'}</span>
        </div>
        <div class="cc-num">${l.accountLast4 ? `A/c •••• ${esc(l.accountLast4)}` : `${l.interestRate}% p.a.`}</div>
        <div class="cc-stats-row">
          <div>Monthly EMI<strong>${fmtINR(l.emi)}</strong></div>
          <div style="text-align:right;">Remaining<strong>${fmtINR(l.remainingPrincipal)}</strong></div>
        </div>
        <div class="cc-bar"><div style="width:${l.progressPct}%"></div></div>
        <div class="cc-footer" style="flex-wrap:wrap;gap:6px;">
          <span>${l.paidEmis}/${l.tenureMonths} EMIs • ${l.isClosed ? 'Closed!' : `Due Day ${l.dueDay}`}</span>
          <div style="display:flex;gap:5px;">
            ${l.isClosed ? '' : `<button data-pay-loan="${esc(l.id)}">Pay EMI</button>`}
            <button data-edit-loan="${esc(l.id)}" title="Edit">✎</button>
            <button data-del-loan="${esc(l.id)}" title="Delete">✕</button>
          </div>
        </div>
      </div>`;
    }).join('');

    grid.querySelectorAll('[data-pay-loan]').forEach((btn) => {
      btn.onclick = () => {
        const ln = loans.find((x) => x.id === btn.dataset.payLoan);
        if (!ln) return;
        openTxnModal(null, {
          type: 'expense',
          amount: ln.emi,
          mode: 'Bank Transfer',
          category: 'Loan & EMI',
          merchant: /\bemi\b/i.test(ln.name) ? ln.name : `${ln.name} EMI`,
          bank: ln.lender,
          accountLast4: ln.accountLast4 || '',
          loanId: ln.id
        });
      };
    });
    grid.querySelectorAll('[data-edit-loan]').forEach((btn) => {
      btn.onclick = () => openLoanModal(btn.dataset.editLoan);
    });
    grid.querySelectorAll('[data-del-loan]').forEach((btn) => {
      btn.onclick = () => {
        if (!confirm('Remove this loan / EMI?')) return;
        state.loans = (state.loans || []).filter((l) => l.id !== btn.dataset.delLoan);
        Store.saveState(state);
        renderLoans();
        showToast('Loan removed');
      };
    });
  }

  function loadDemoLoans() {
    if (!Array.isArray(state.loans)) state.loans = [];
    const existingIds = new Set(state.loans.map((l) => l.id));
    let added = 0;
    Store.createSampleLoans().forEach((ln) => {
      if (!existingIds.has(ln.id)) {
        state.loans.push(ln);
        added++;
      }
    });
    Store.saveState(state);
    renderLoans();
    showToast(added > 0 ? `Added ${added} sample loans / EMIs!` : 'Demo loans already added');
  }

  function updateLoanCalcHint() {
    const P = Number($('lnPrincipal').value) || 0;
    const r = Number($('lnRate').value) || 0;
    const n = parseInt($('lnTenure').value, 10) || 1;
    const emi = Store.computeEmi(P, r, n);
    if (emi > 0) {
      const totalInt = Math.max(0, Math.round(emi * n - P));
      $('lnCalcHint').textContent = `Auto EMI: ${fmtINR(emi)}/mo • Total Interest: ${fmtINR(totalInt)} • Total Payable: ${fmtINR(Math.round(emi * n))}`;
      if (!$('lnEmi').dataset.manual) $('lnEmi').value = emi;
    } else {
      $('lnCalcHint').textContent = '';
    }
  }

  function openLoanModal(editId) {
    $('loanForm').reset();
    $('lnId').value = '';
    delete $('lnEmi').dataset.manual;
    if (editId) {
      const ln = (state.loans || []).find((x) => x.id === editId);
      if (!ln) return;
      $('loanModalTitle').textContent = 'Edit Loan / EMI';
      $('lnId').value = ln.id;
      $('lnName').value = ln.name;
      $('lnType').value = ln.loanType || 'Personal Loan';
      $('lnLender').value = ln.lender || '';
      $('lnPrincipal').value = ln.principal;
      $('lnRate').value = ln.interestRate;
      $('lnTenure').value = ln.tenureMonths;
      $('lnEmi').value = ln.emiAmount || '';
      $('lnEmi').dataset.manual = '1';
      $('lnPaid').value = ln.paidEmis || 0;
      $('lnDueDay').value = ln.dueDay || 5;
      $('lnLast4').value = ln.accountLast4 || '';
      $('lnColor').value = ln.color || '#3b82f6';
    } else {
      $('loanModalTitle').textContent = 'Add Loan / EMI';
    }
    updateLoanCalcHint();
    $('loanModal').classList.add('open');
  }

  function renderWealth() {
    const stats = Store.computeInvestmentStats(state);
    $('invKpiInvested').textContent = fmtINR(stats.totalInvested);
    $('invKpiCurrent').textContent = fmtINR(stats.totalCurrent);
    $('invKpiGain').textContent = `${stats.totalGain >= 0 ? '+' : ''}${fmtINR(stats.totalGain)}`;
    $('invKpiGain').style.color = stats.totalGain >= 0 ? 'var(--income)' : 'var(--expense)';
    $('invKpiGainPct').textContent = `${stats.totalGainPct >= 0 ? '+' : ''}${stats.totalGainPct}% overall return`;
    $('invKpiCount').textContent = stats.items.length;

    Charts.renderDonut($('chartAssetAlloc'), stats.byClass);

    const visible = activeInvFilter === 'all'
      ? stats.items
      : stats.items.filter((x) => x.assetClass === activeInvFilter);
    const box = $('invList');
    if (!visible.length) {
      box.innerHTML = `<div class="chart-empty">No holdings in this view. Click <strong>✨ Demo Portfolio</strong> or <strong>+ Add Holding</strong>!</div>`;
      return;
    }
    const ico = (cls) => ({ 'Mutual Fund': '📈', 'Stocks / Equity': '🏛️', 'Gold': '🥇', 'Silver': '🥈', 'FD / PPF / NPS': '🏦' })[cls] || '💎';
    box.innerHTML = `<div class="txn-list">${visible.map((x) => `
      <div class="txn-item">
        <div class="txn-ico">${ico(x.assetClass)}</div>
        <div class="txn-main">
          <div class="txn-title">${esc(x.name)}</div>
          <div class="txn-meta">
            <span class="badge">${esc(x.assetClass)}</span>
            ${x.platform ? `<span>${esc(x.platform)}</span>` : ''}
            <span>${x.quantity} ${esc(x.unit || 'units')} @ ₹${Number(x.currentPrice).toLocaleString('en-IN')}</span>
          </div>
        </div>
        <div class="txn-right">
          <div class="txn-amt income">${fmtINR(x.currentValue)}</div>
          <div class="${x.gain >= 0 ? 'gain-pos' : 'gain-neg'}" style="font-size:11.5px;">${x.gain >= 0 ? '+' : ''}${fmtINR(x.gain)} (${x.gainPct}%)</div>
          <div class="txn-actions">
            <button class="icon-btn" data-edit-inv="${esc(x.id)}" title="Edit / Update Price">✎</button>
            <button class="icon-btn" data-del-inv="${esc(x.id)}" title="Delete">🗑</button>
          </div>
        </div>
      </div>
    `).join('')}</div>`;
    box.querySelectorAll('[data-edit-inv]').forEach((b) => { b.onclick = () => openInvModal(b.dataset.editInv); });
    box.querySelectorAll('[data-del-inv]').forEach((b) => {
      b.onclick = () => {
        state.investments = (state.investments || []).filter((i) => i.id !== b.dataset.delInv);
        Store.saveState(state);
        renderAll();
        showToast('Holding removed');
      };
    });
  }

  function openInvModal(editId) {
    $('invForm').reset();
    $('invId').value = '';
    if (editId) {
      const x = (state.investments || []).find((i) => i.id === editId);
      if (!x) return;
      $('invModalTitle').textContent = 'Edit Holding / Update Price';
      $('invId').value = x.id;
      $('invName').value = x.name;
      $('invClass').value = x.assetClass || 'Mutual Fund';
      $('invPlatform').value = x.platform || '';
      $('invQty').value = x.quantity;
      $('invUnit').value = x.unit || 'units';
      $('invAvg').value = x.avgPrice;
      $('invCur').value = x.currentPrice;
      $('invColor').value = x.color || '#6366f1';
    } else {
      $('invModalTitle').textContent = 'Add Investment Holding';
    }
    $('invModal').classList.add('open');
  }

  function renderPeriodReport() {
    const rep = Store.buildPeriodReport(state.transactions, activePeriod);
    const box = $('periodReportBox');
    if (!box) return;
    if (!rep.rows.length) {
      box.innerHTML = `<div class="chart-empty">Add or import transactions to generate financial reports.</div>`;
      return;
    }
    box.innerHTML = `<table class="report-table">
      <thead>
        <tr>
          <th>Period</th><th>Income</th><th>Expense</th><th>EMI</th><th>Invested</th><th>CC Spend</th><th>Net</th><th>Savings %</th>
        </tr>
      </thead>
      <tbody>
        ${rep.rows.map((r) => `<tr>
          <td><strong>${esc(r.period)}</strong> <small style="color:var(--text-muted)">(${r.count})</small></td>
          <td class="gain-pos">${fmtINR(r.income)}</td>
          <td class="gain-neg">${fmtINR(r.expense)}</td>
          <td>${fmtINR(r.emi)}</td>
          <td>${fmtINR(r.invested)}</td>
          <td>${fmtINR(r.ccSpend)}</td>
          <td class="${r.net >= 0 ? 'gain-pos' : 'gain-neg'}">${fmtINR(r.net)}</td>
          <td>${r.savingsRate}%</td>
        </tr>`).join('')}
      </tbody>
      <tfoot>
        <tr>
          <td>TOTAL (${rep.totals.count})</td>
          <td class="gain-pos">${fmtINR(rep.totals.income)}</td>
          <td class="gain-neg">${fmtINR(rep.totals.expense)}</td>
          <td>${fmtINR(rep.totals.emi)}</td>
          <td>${fmtINR(rep.totals.invested)}</td>
          <td>${fmtINR(rep.totals.ccSpend)}</td>
          <td class="${rep.totals.net >= 0 ? 'gain-pos' : 'gain-neg'}">${fmtINR(rep.totals.net)}</td>
          <td>${rep.totals.savingsRate}%</td>
        </tr>
      </tfoot>
    </table>`;
  }

  function renderNotifCenter() {
    const dues = Store.getUpcomingDues(state);
    const alerts = dues.filter((d) => d.daysLeft <= 7).map((d) => ({
      ico: d.kind === 'card' ? '💳' : '🏦',
      title: d.title,
      meta: `${d.daysLeft === 0 ? 'Due Today!' : `Due in ${d.daysLeft}d`} • ${d.subtitle}`,
      amt: fmtINR(d.amount),
      urgency: d.urgency
    }));
    const sum = Store.computeSummary(state, currentMonth);
    const budget = Math.max(1, Number(state.monthlyBudget) || 45000);
    if (sum.expense >= budget * 0.8) {
      alerts.push({
        ico: '⚠️',
        title: sum.expense >= budget ? 'Monthly Budget Exceeded!' : 'Budget 80%+ Used',
        meta: `${fmtINR(sum.expense)} / ${fmtINR(budget)}`,
        amt: `${Math.round((sum.expense / budget) * 100)}%`,
        urgency: sum.expense >= budget ? 'urgent' : 'soon'
      });
    }
    const badge = $('bellCount');
    if (badge) {
      badge.textContent = alerts.length;
      badge.style.display = alerts.length > 0 ? 'inline-grid' : 'none';
    }
    const list = $('notifPopoverList');
    if (list) {
      list.innerHTML = alerts.length
        ? `<div class="txn-list">${alerts.map((a) => `<div class="txn-item" style="padding:10px;">
            <div class="txn-ico" style="width:32px;height:32px;font-size:15px;">${a.ico}</div>
            <div class="txn-main"><div class="txn-title" style="font-size:13px;">${esc(a.title)}</div><div class="txn-meta">${esc(a.meta)}</div></div>
            <span class="due-badge ${a.urgency}">${esc(a.amt)}</span>
          </div>`).join('')}</div>`
        : `<div class="chart-empty" style="padding:18px 8px;">No urgent bills or budget alerts! 🎉</div>`;
    }
  }

  function requestAndFireDueNotifications() {
    if (!('Notification' in window)) {
      return showToast('Browser does not support desktop notifications', true);
    }
    Notification.requestPermission().then((perm) => {
      if (perm !== 'granted') {
        return showToast('Notification permission denied', true);
      }
      const dueSoon = Store.getUpcomingDues(state).filter((d) => d.daysLeft <= 7);
      if (!dueSoon.length) {
        new Notification('KhataAuto Alerts Enabled', { body: 'No Credit Card or Loan EMI bills due in the next 7 days!' });
      } else {
        const first = dueSoon[0];
        new Notification(`KhataAuto: ${first.title}`, {
          body: `${fmtINR(first.amount)} due ${first.daysLeft === 0 ? 'TODAY' : `in ${first.daysLeft} day(s)`} (+${dueSoon.length - 1} more).`
        });
      }
      showToast('Due date alerts enabled!');
    });
  }

  function setupAutoCloudSyncTimer() {
    clearInterval(autoSyncTimer);
    if (!state.autoCloudSync) return;
    autoSyncTimer = setInterval(async () => {
      const session = SB && SB.loadSession();
      if (!session || !session.user) return;
      try {
        const res = await SB.twoWaySync(state);
        if (res.addedNew > 0) {
          renderAll();
          showToast(`Live sync: +${res.addedNew} new transaction(s)!`);
        }
      } catch (_) {}
    }, 60000);
  }

  function renderReports() {
    // Net Worth Breakdown (NOW INCLUDES INVESTMENTS!)
    const sumNW = Store.computeSummary(state, 'all');
    const goalsList = Array.isArray(state.goals) ? state.goals : [];
    const goalsSaved = goalsList.reduce((s, g) => s + (Number(g.saved) || 0), 0);
    const invStats = Store.computeInvestmentStats(state);
    const loansLeft = sumNW.loanStats.reduce((s, l) => s + l.remainingPrincipal, 0);
    const liabilities = sumNW.totalCardDue + loansLeft;
    const netWorth = Math.round(sumNW.bankBalance + goalsSaved + invStats.totalCurrent - liabilities);
    const nwEl = $('netWorthGrid');
    if (nwEl) {
      nwEl.innerHTML = `
        <div class="nw-box"><span>Bank + Goals</span><strong style="color:var(--income)">${fmtINR(sumNW.bankBalance + goalsSaved)}</strong></div>
        <div class="nw-box"><span>Investments (MF/Stock/Gold/Silver)</span><strong style="color:var(--info)">${fmtINR(invStats.totalCurrent)}</strong></div>
        <div class="nw-box"><span>Liabilities (CC + Loans)</span><strong style="color:var(--expense)">${fmtINR(liabilities)}</strong></div>
        <div class="nw-box"><span>True Net Worth</span><strong id="netWorthTotal" style="color:${netWorth >= 0 ? 'var(--income)' : 'var(--expense)'}">${fmtINR(netWorth)}</strong></div>
      `;
    }
    renderPeriodReport();

    // Savings Goals
    const gGrid = $('goalsGrid');
    if (gGrid) {
      if (!goalsList.length) {
        gGrid.innerHTML = `<div class="helper-note" style="grid-column:1/-1;text-align:center;padding:18px;">No savings goals yet. Tap <strong>+ Add Goal</strong> or <strong>Demo Goals</strong>.</div>`;
      } else {
        gGrid.innerHTML = goalsList.map((g) => {
          const pct = g.target > 0 ? Math.min(100, Math.round((g.saved / g.target) * 100)) : 0;
          return `<div class="cc-visual" style="background:linear-gradient(135deg,${g.color || '#10b981'},#0f172a)">
            <div class="cc-top">
              <div><div class="cc-bank">Savings Goal</div><div class="cc-name">${esc(g.name)}</div></div>
              <span style="font-size:20px;">${pct >= 100 ? '🏆' : '🎯'}</span>
            </div>
            <div class="cc-stats-row">
              <div>Saved<strong>${fmtINR(g.saved)}</strong></div>
              <div style="text-align:right;">Target<strong>${fmtINR(g.target)}</strong></div>
            </div>
            <div class="cc-bar"><div style="width:${pct}%"></div></div>
            <div class="cc-footer">
              <span>${pct}% done${g.targetDate ? ` • By ${esc(g.targetDate)}` : ''}</span>
              <div style="display:flex;gap:5px;">
                <button data-add-goal="${esc(g.id)}">+ ₹1k</button>
                <button data-del-goal="${esc(g.id)}" title="Delete">✕</button>
              </div>
            </div>
          </div>`;
        }).join('');
        gGrid.querySelectorAll('[data-add-goal]').forEach((b) => {
          b.onclick = () => {
            const g = state.goals.find((x) => x.id === b.dataset.addGoal);
            if (!g) return;
            g.saved = (Number(g.saved) || 0) + 1000;
            Store.saveState(state);
            renderReports();
            showToast(`Added ₹1,000 to ${g.name}!`);
          };
        });
        gGrid.querySelectorAll('[data-del-goal]').forEach((b) => {
          b.onclick = () => {
            state.goals = state.goals.filter((x) => x.id !== b.dataset.delGoal);
            Store.saveState(state);
            renderReports();
            showToast('Goal removed');
          };
        });
      }
    }

    const dues = Store.getUpcomingDues(state);
    const totalDue = dues.reduce((s, d) => s + d.amount, 0);
    $('upcomingTotalText').textContent = `Total: ${fmtINR(totalDue)}`;
    const duesBox = $('upcomingDuesList');
    if (!dues.length) {
      duesBox.innerHTML = `<div class="chart-empty">No upcoming Credit Card bills or Loan EMIs due! 🎉</div>`;
    } else {
      duesBox.innerHTML = `<div class="txn-list">${dues.map((d) => `
        <div class="txn-item">
          <div class="txn-ico">${d.kind === 'card' ? '💳' : '🏦'}</div>
          <div class="txn-main">
            <div class="txn-title">${esc(d.title)}</div>
            <div class="txn-meta">
              <span>${esc(d.subtitle)}</span>
              <span>Due Day ${d.dueDay}</span>
              <span class="due-badge ${d.urgency}">${d.daysLeft === 0 ? 'Today' : `${d.daysLeft}d left`}</span>
            </div>
          </div>
          <div class="txn-right"><div class="txn-amt expense">${fmtINR(d.amount)}</div></div>
        </div>
      `).join('')}</div>`;
    }

    const rec = Store.detectRecurring(state.transactions);
    const estMonthly = rec.reduce((s, r) => s + r.avgAmount, 0);
    $('recurringTotalText').textContent = `Est. ${fmtINR(estMonthly)}/mo`;
    const recBox = $('recurringList');
    if (!rec.length) {
      recBox.innerHTML = `<div class="chart-empty">Import more SMS / months to auto-detect recurring bills &amp; subscriptions.</div>`;
    } else {
      recBox.innerHTML = `<div class="txn-list">${rec.slice(0, 8).map((r) => `
        <div class="txn-item">
          <div class="txn-ico">${catIcon(r.category, 'expense')}</div>
          <div class="txn-main">
            <div class="txn-title">${esc(r.merchant)}</div>
            <div class="txn-meta">
              <span class="badge ${modeBadgeClass(r.mode)}">${esc(r.mode)}</span>
              <span>${r.count}× recorded</span>
              <span>Last: ${esc(r.lastDate)}</span>
            </div>
          </div>
          <div class="txn-right"><div class="txn-amt expense">${fmtINR(r.avgAmount)}</div></div>
        </div>
      `).join('')}</div>`;
    }

    // Category budgets
    const sum = Store.computeSummary(state, currentMonth);
    const budgets = state.categoryBudgets || {};
    const trackedCats = Object.keys(budgets);
    $('catBudgetsBox').innerHTML = trackedCats.map((cat) => {
      const limit = Math.max(0, Number(budgets[cat]) || 0);
      const spent = Math.round(sum.byCategory[cat] || 0);
      const pct = limit > 0 ? Math.min(100, Math.round((spent / limit) * 100)) : 0;
      const color = pct >= 100 ? 'var(--expense)' : pct >= 75 ? 'var(--warning)' : 'var(--income)';
      return `<div class="cat-budget-row">
        <div class="cat-budget-top">
          <span>${catIcon(cat, 'expense')} <strong>${esc(cat)}</strong> — ${fmtINR(spent)} spent (${pct}%)</span>
          <span>Limit ₹ <input type="number" class="cat-budget-input" data-cb-cat="${esc(cat)}" value="${limit}" min="0" step="100" /></span>
        </div>
        <div class="progress-track"><div class="progress-fill" style="width:${pct}%;background:${color}"></div></div>
      </div>`;
    }).join('');

    // Prepayment loan dropdown
    const activeLoans = Store.computeLoanStats(state).filter((l) => !l.isClosed);
    const sel = $('prepLoanSelect');
    if (sel) {
      sel.innerHTML = activeLoans.length
        ? activeLoans.map((l) => `<option value="${esc(l.id)}">${esc(l.name)} (Rem: ${fmtINR(l.remainingPrincipal)})</option>`).join('')
        : `<option value="">Add a Loan first</option>`;
    }
  }

  function runPrepaymentCalc() {
    const id = $('prepLoanSelect').value;
    const extra = Math.max(0, Number($('prepExtraInput').value) || 0);
    const out = $('prepResult');
    if (!id) {
      out.textContent = 'Add a loan or EMI first (or tap Demo Loans).';
      return;
    }
    const ln = Store.computeLoanStats(state).find((l) => l.id === id);
    if (!ln) return;
    const res = Store.computePrepaymentSavings(ln.remainingPrincipal, ln.interestRate, ln.emi, extra);
    if (!res) {
      out.textContent = 'This amount does not cover the interest.';
      return;
    }
    out.innerHTML = `Extra <strong>${fmtINR(extra)}/month</strong> pay karne par <strong>${esc(ln.name)}</strong>:
      <strong style="color:var(--income);"> ${res.monthsSaved} months earlier</strong> (${res.baseMonths} → ${res.newMonths} months)
      and you save about <strong style="color:var(--income);">${fmtINR(res.interestSaved)} interest</strong>.`;
  }

  window.loadSample = () => {
    loadDemoSmsAndImport();
    const add = (list, items) => items.forEach((x) => { if (!list.some((y) => y.id === x.id)) list.push(Object.assign(x, { demo: true })); });
    add(state.loans, Store.createSampleLoans());
    add(state.investments, Store.createSampleInvestments());
    add(state.goals, Store.createSampleGoals());
    add(state.cards, [{ id: 'demo_cc', name: 'HDFC Regalia', bank: 'HDFC Bank', last4: '7712', limit: 150000, openingDue: 12500, dueDay: 22, color: '#0d9488' }]);
    const day = new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10);
    add(state.records || (state.records = []), [['Insurance', 'LIC policy', 12000], ['FD / RD', 'SBI FD', 50000], ['Money lent', 'Ravi', 3000], ['Bill / Rent', 'Electricity', 1800]]
      .map((r, i) => ({ id: 'demo_rec_' + i, type: r[0], name: r[1], amount: r[2], date: day })));
    Store.saveState(state);
    renderAll();
  };
  window.removeSample = () => {
    if (!confirm('Remove the sample data? Your own entries stay.')) return;
    ['transactions', 'cards', 'loans', 'investments', 'goals', 'records'].forEach((k) => { if (state[k]) state[k] = state[k].filter((x) => !x.demo); });
    Store.saveState(state);
    renderAll();
  };

  function syncDemoChip() {
    let chip = $('clearDemo');
    if (!chip) {
      chip = document.createElement('button');
      chip.id = 'clearDemo'; chip.className = 'btn btn-sm';
      chip.textContent = 'Remove sample data';
      $('dueBannerSlot').before(chip);
    }
    const has = ['transactions', 'cards', 'loans', 'investments', 'goals', 'records'].some((k) => (state[k] || []).some((x) => x.demo));
    chip.textContent = has ? 'Remove sample data' : 'Load sample data';
    chip.onclick = () => (has ? window.removeSample() : window.loadSample());
  }

  function renderAll() {
    syncDemoChip();
    populateMonthFilter();
    if ($('navCntTxns')) $('navCntTxns').textContent = state.transactions.length;
    if ($('navCntCards')) $('navCntCards').textContent = (state.cards || []).length;
    if ($('navCntLoans')) $('navCntLoans').textContent = (state.loans || []).length;
    if ($('navCntInv')) $('navCntInv').textContent = (state.investments || []).length;
    renderDashboard();
    if (window.khataExtras) window.khataExtras(state);
    if (currentView !== 'dashboard') {
      const draw = { transactions: renderTransactions, cards: renderCards, loans: renderLoans, wealth: renderWealth, reports: renderReports, settings: renderSettings }[currentView];
      if (draw) draw();
    }
    renderNotifCenter();
  }

  // ===== AUTO-IMPORT PREVIEW =====
  function showPreview(txns, skipped) {
    parsedPreview = txns.map((tx) => {
      const existingSig = state.transactions.some((e) => (e.signature || makeSignature(e)) === tx.signature);
      return Object.assign({}, tx, { isDuplicate: existingSig, checked: !existingSig });
    });
    previewSkipped = skipped || [];

    const card = $('previewCard');
    card.style.display = 'block';
    const newCount = parsedPreview.filter((x) => !x.isDuplicate).length;
    $('previewHeading').textContent = `Parsed ${parsedPreview.length} entries (${newCount} new)`;

    const list = $('previewList');
    if (parsedPreview.length === 0) {
      list.innerHTML = `<div class="chart-empty">No valid transaction found. Try a sample bank SMS.</div>`;
    } else {
      list.innerHTML = parsedPreview.map((tx, idx) => {
        const sign = tx.type === 'income' ? '+' : tx.type === 'cc_payment' ? '⇄ ' : '-';
        return `<div class="preview-row ${tx.isDuplicate ? 'dup' : ''}">
          <input type="checkbox" class="preview-check" data-pidx="${idx}" ${tx.checked ? 'checked' : ''} />
          <div class="txn-main">
            <div class="txn-title">${esc(tx.merchant)} ${tx.isDuplicate ? `<span class="badge badge-dup">${t(state.lang, 'dupBadge')}</span>` : ''}</div>
            <div class="txn-meta">
              <span>${esc(tx.date)}</span>
              <span class="badge ${modeBadgeClass(tx.mode)}">${esc(tx.mode)}</span>
              <span class="badge">${esc(tx.category)}</span>
              ${tx.bank ? `<span>${esc(tx.bank)}</span>` : ''}
              ${tx.accountLast4 ? `<span>••${esc(tx.accountLast4)}</span>` : ''}
            </div>
          </div>
          <div class="txn-amt ${tx.type}">${sign}${fmtINR(tx.amount)}</div>
        </div>`;
      }).join('');
      list.querySelectorAll('[data-pidx]').forEach((cb) => {
        cb.onchange = () => { parsedPreview[Number(cb.dataset.pidx)].checked = cb.checked; };
      });
    }

    if (previewSkipped.length > 0) {
      $('skippedSummary').textContent = `Auto-ignored ${previewSkipped.length} message(s): ` +
        previewSkipped.slice(0, 3).map((s) => `"${s.text.slice(0, 36)}..." (${s.reason})`).join(' • ');
    } else {
      $('skippedSummary').textContent = '';
    }
    card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function loadDemoSmsAndImport() {
    const res = parseBulkMessages(Store.SAMPLE_SMS_PACK, 'sms');
    res.transactions.forEach((t) => { t.demo = true; });
    const out = Store.addTransactionsWithDedup(state, res.transactions);
    renderAll();
    if (out.added > 0) {
      showToast(`Auto-recorded ${out.added} demo entries! (${res.skipped.length} OTP skipped, ${out.duplicates} dup skipped)`);
    } else {
      showToast(`Demo SMS already imported (${out.duplicates} duplicates skipped)`);
    }
  }

  // ===== MODAL HANDLERS =====
  function setModalType(type) {
    selectedTxnType = type;
    document.querySelectorAll('.type-pill').forEach((p) => {
      p.classList.toggle('active', p.dataset.type === type);
    });
  }

  function openTxnModal(editId, prefill) {
    const form = $('txnForm');
    form.reset();
    $('txId').value = '';
    $('txLoanId').value = '';
    $('txDate').value = new Date().toISOString().slice(0, 10);

    if (editId) {
      const tx = state.transactions.find((x) => x.id === editId);
      if (!tx) return;
      $('txnModalTitle').textContent = 'Edit Transaction';
      $('txId').value = tx.id;
      $('txLoanId').value = tx.loanId || '';
      setModalType(tx.type);
      $('txAmount').value = tx.amount;
      $('txDate').value = tx.date;
      $('txMode').value = tx.mode;
      $('txCategory').value = tx.category;
      $('txMerchant').value = tx.merchant;
      $('txBank').value = tx.bank || '';
      $('txLast4').value = tx.accountLast4 || '';
      $('txNote').value = tx.note || '';
    } else {
      $('txnModalTitle').textContent = 'Add Transaction';
      const p = prefill || {};
      $('txLoanId').value = p.loanId || '';
      setModalType(p.type || 'expense');
      if (p.amount !== undefined) $('txAmount').value = p.amount;
      $('txMode').value = p.mode || 'PhonePe';
      $('txCategory').value = p.category || 'Food & Dining';
      $('txMerchant').value = p.merchant || '';
      $('txBank').value = p.bank || '';
      $('txLast4').value = p.accountLast4 || '';
    }
    $('txnModal').classList.add('open');
  }

  function deleteTxn(id) {
    if (!confirm('Delete this transaction?')) return;
    state.transactions = state.transactions.filter((t) => t.id !== id);
    Store.saveState(state);
    renderAll();
    showToast('Transaction deleted');
  }

  // ===== EVENTS =====
  function bindEvents() {
    // Nav
    document.querySelectorAll('[data-view]').forEach((btn) => {
      btn.onclick = () => switchView(btn.dataset.view);
    });
    $('btnGoAllTxns').onclick = () => switchView('transactions');

    // Theme, Privacy Blur & Language
    const toggleTheme = () => {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      Store.saveState(state);
      applyThemeAndLang();
    };
    $('btnToggleTheme').onclick = toggleTheme;
    if ($('btnTopTheme')) $('btnTopTheme').onclick = toggleTheme;
    $('btnPrivacyBlur').onclick = () => {
      state.privacyBlur = !state.privacyBlur;
      document.body.classList.toggle('privacy-blur', Boolean(state.privacyBlur));
      Store.saveState(state);
      applyThemeAndLang();
    };
    $('btnToggleLang').onclick = () => {
      state.lang = state.lang === 'hi' ? 'en' : 'hi';
      Store.saveState(state);
      applyThemeAndLang();
      renderDashboard();
    };

    // Month filter
    $('monthFilter').onchange = (e) => {
      currentMonth = e.target.value;
      renderDashboard();
      renderTransactions();
    };

    // Demo + Quick Add
    $('btnDemoSms').onclick = loadDemoSmsAndImport;
    $('btnQuickAdd').onclick = () => openTxnModal(null);

    // Import tabs
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.onclick = () => {
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
        document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${btn.dataset.tab}`));
      };
    });

    // SMS Import
    $('btnFillSampleSms').onclick = () => { $('smsInput').value = Store.SAMPLE_SMS_PACK; };
    $('btnClearSms').onclick = () => { $('smsInput').value = ''; $('previewCard').style.display = 'none'; };
    $('btnParseSms').onclick = () => {
      const txt = $('smsInput').value.trim();
      if (!txt) return showToast('Paste SMS text first', true);
      const res = parseBulkMessages(txt, 'sms');
      showPreview(res.transactions, res.skipped);
    };

    // CSV Import
    $('btnDownloadSampleCsv').onclick = () => {
      const sample = [
        'Date,Description,Debit,Credit,Ref',
        '02-12-2026,UPI/PhonePe/ZOMATO,540.00,,433812345678',
        '04-12-2026,UPI/Google Pay/UBER INDIA,285.00,,433912345679',
        '06-12-2026,POS HDFC Debit Card XX3309 DMART,2150.00,,434112345680',
        '08-12-2026,NEFT SALARY CREDIT ACME TECH,,65000.00,NEFT99887766',
        '10-12-2026,CRED CLUB CC BILL PAYMENT,12500.00,,434412345681'
      ].join('\n');
      Store.downloadFile('khataauto-sample-statement.csv', sample, 'text/csv');
    };
    $('csvFileInput').onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const res = parseCsvStatement(reader.result, $('csvDefaultMode').value);
        showPreview(res.transactions, res.skipped);
      };
      reader.readAsText(file);
      e.target.value = '';
    };

    // JSON Sync Import
    $('jsonFileInput').onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => { $('jsonSyncInput').value = reader.result; };
      reader.readAsText(file);
      e.target.value = '';
    };
    $('btnParseJsonSync').onclick = () => {
      try {
        const arr = JSON.parse($('jsonSyncInput').value.trim());
        if (!Array.isArray(arr)) throw new Error('JSON must be an array');
        const normalized = arr.filter((x) => x && Number(x.amount) > 0).map((x, i) => {
          const tx = {
            id: x.id || `sync_${Date.now()}_${i}`,
            date: x.date || new Date().toISOString().slice(0, 10),
            time: x.time || '12:00',
            type: ['income', 'expense', 'cc_payment'].includes(x.type) ? x.type : 'expense',
            amount: Number(x.amount),
            mode: x.mode || 'UPI',
            category: x.category || 'Other Expense',
            merchant: x.merchant || 'Synced Entry',
            bank: x.bank || '',
            accountLast4: x.accountLast4 || '',
            ref: x.ref || '',
            note: x.note || '',
            source: x.source || 'sync',
            createdAt: x.createdAt || new Date().toISOString()
          };
          tx.signature = x.signature || makeSignature(tx);
          return tx;
        });
        showPreview(normalized, []);
      } catch (err) {
        showToast('Invalid JSON format: ' + err.message, true);
      }
    };

    // Preview Save
    $('btnSelectAllPreview').onclick = () => {
      parsedPreview.forEach((p) => { p.checked = !p.isDuplicate; });
      document.querySelectorAll('[data-pidx]').forEach((cb) => {
        cb.checked = parsedPreview[Number(cb.dataset.pidx)].checked;
      });
    };
    $('btnSavePreview').onclick = () => {
      const selected = parsedPreview.filter((x) => x.checked).map((x) => {
        const copy = Object.assign({}, x);
        delete copy.isDuplicate;
        delete copy.checked;
        return copy;
      });
      if (!selected.length) return showToast('Select at least 1 entry to save', true);
      const res = Store.addTransactionsWithDedup(state, selected);
      $('previewCard').style.display = 'none';
      parsedPreview = [];
      renderAll();
      showToast(`Saved ${res.added} entries! (${res.duplicates} duplicates skipped)`);
      switchView('dashboard');
    };

    // Transaction filters
    ['searchInput', 'filterType', 'filterMode', 'filterCategory', 'filterSource'].forEach((id) => {
      $(id).addEventListener('input', renderTransactions);
      $(id).addEventListener('change', renderTransactions);
    });
    $('btnResetFilters').onclick = () => {
      $('searchInput').value = '';
      $('filterType').value = 'all';
      $('filterMode').value = 'all';
      $('filterCategory').value = 'all';
      $('filterSource').value = 'all';
      document.querySelectorAll('[data-qchip]').forEach((c) => c.classList.toggle('active', c.dataset.qchip === 'all'));
      renderTransactions();
    };

    // Quick Filter Chips
    document.querySelectorAll('[data-qchip]').forEach((chip) => {
      chip.onclick = () => {
        document.querySelectorAll('[data-qchip]').forEach((c) => c.classList.toggle('active', c === chip));
        const val = chip.dataset.qchip;
        $('filterType').value = 'all';
        $('filterMode').value = 'all';
        $('filterCategory').value = 'all';
        if (val === 'income') $('filterType').value = 'income';
        else if (val === 'Loan & EMI') $('filterCategory').value = 'Loan & EMI';
        else if (val !== 'all') $('filterMode').value = val;
        renderTransactions();
      };
    });

    // Reports actions & Prepayment Calc
    $('btnPrintReport').onclick = () => window.print();
    $('btnEnableBrowserNotifs').onclick = requestAndFireDueNotifications;
    $('btnPopEnableNotifs').onclick = requestAndFireDueNotifications;
    $('btnNotifBell').onclick = () => $('notifPopover').classList.toggle('open');
    $('closeNotifPopover').onclick = () => $('notifPopover').classList.remove('open');

    // Period Report Chips & Export
    document.querySelectorAll('[data-period]').forEach((btn) => {
      btn.onclick = () => {
        activePeriod = btn.dataset.period;
        document.querySelectorAll('[data-period]').forEach((b) => b.classList.toggle('active', b === btn));
        renderPeriodReport();
      };
    });
    $('btnExportPeriodCsv').onclick = () => {
      const rep = Store.buildPeriodReport(state.transactions, activePeriod);
      if (!rep.rows.length) return showToast('No data to export', true);
      const header = 'Period,Count,Income,Expense,EMI,Invested,CC_Spend,Net,Savings_Rate_Pct';
      const rows = rep.rows.map((r) => [r.period, r.count, r.income, r.expense, r.emi, r.invested, r.ccSpend, r.net, r.savingsRate].join(','));
      Store.downloadFile(`khataauto-${activePeriod}-report.csv`, [header, ...rows].join('\n'), 'text/csv');
      showToast(`Exported ${activePeriod} report CSV!`);
    };

    // Wealth & Investments actions
    document.querySelectorAll('[data-ichip]').forEach((btn) => {
      btn.onclick = () => {
        activeInvFilter = btn.dataset.ichip;
        document.querySelectorAll('[data-ichip]').forEach((b) => b.classList.toggle('active', b === btn));
        renderWealth();
      };
    });
    $('btnDemoInvestments').onclick = () => {
      if (!Array.isArray(state.investments)) state.investments = [];
      const ids = new Set(state.investments.map((i) => i.id));
      let added = 0;
      Store.createSampleInvestments().forEach((x) => { if (!ids.has(x.id)) { state.investments.push(x); added++; } });
      Store.saveState(state);
      renderAll();
      showToast(added > 0 ? `Added ${added} sample holdings (MF, Stocks, Gold, Silver, FD)!` : 'Demo portfolio already added');
    };
    $('btnAddInv').onclick = () => openInvModal(null);
    $('closeInvModal').onclick = () => $('invModal').classList.remove('open');
    $('cancelInvModal').onclick = () => $('invModal').classList.remove('open');
    $('invForm').onsubmit = (e) => {
      e.preventDefault();
      if (!Array.isArray(state.investments)) state.investments = [];
      const id = $('invId').value;
      const qty = Math.max(0, Number($('invQty').value) || 0);
      const avg = Math.max(0, Number($('invAvg').value) || 0);
      const cur = Math.max(0, Number($('invCur').value) || 0);
      const obj = {
        id: id || `inv_${Date.now()}`,
        name: $('invName').value.trim(),
        assetClass: $('invClass').value,
        platform: $('invPlatform').value.trim(),
        quantity: qty,
        unit: $('invUnit').value,
        avgPrice: avg,
        currentPrice: cur,
        invested: Math.round(qty * avg * 100) / 100,
        currentValue: Math.round(qty * cur * 100) / 100,
        color: $('invColor').value || '#6366f1'
      };
      if (id) {
        const idx = state.investments.findIndex((i) => i.id === id);
        if (idx >= 0) state.investments[idx] = obj;
        showToast('Holding updated!');
      } else {
        state.investments.push(obj);
        showToast('Holding added!');
      }
      Store.saveState(state);
      $('invModal').classList.remove('open');
      renderAll();
    };

    // Live Auto-Sync (60s)
    if ($('chkAutoCloudSync')) {
      $('chkAutoCloudSync').checked = Boolean(state.autoCloudSync);
      $('chkAutoCloudSync').onchange = (e) => {
        state.autoCloudSync = e.target.checked;
        Store.saveState(state);
        setupAutoCloudSyncTimer();
        showToast(state.autoCloudSync ? 'Live Auto-Sync (60s) ON!' : 'Live Auto-Sync OFF');
      };
    }
    $('btnSaveCatBudgets').onclick = () => {
      state.categoryBudgets = state.categoryBudgets || {};
      document.querySelectorAll('[data-cb-cat]').forEach((inp) => {
        state.categoryBudgets[inp.dataset.cbCat] = Math.max(0, Number(inp.value) || 0);
      });
      Store.saveState(state);
      renderReports();
      showToast('Category budgets saved!');
    };
    $('btnCalcPrepay').onclick = runPrepaymentCalc;

    // Goals actions
    $('btnDemoGoals').onclick = () => {
      if (!Array.isArray(state.goals)) state.goals = [];
      const ids = new Set(state.goals.map((g) => g.id));
      let added = 0;
      Store.createSampleGoals().forEach((g) => { if (!ids.has(g.id)) { state.goals.push(g); added++; } });
      Store.saveState(state);
      renderReports();
      showToast(added > 0 ? `Added ${added} sample savings goals!` : 'Demo goals already added');
    };
    $('btnAddGoal').onclick = () => { $('goalForm').reset(); $('goalModal').classList.add('open'); };
    $('closeGoalModal').onclick = () => $('goalModal').classList.remove('open');
    $('cancelGoalModal').onclick = () => $('goalModal').classList.remove('open');
    $('goalForm').onsubmit = (e) => {
      e.preventDefault();
      if (!Array.isArray(state.goals)) state.goals = [];
      state.goals.push({
        id: `gl_${Date.now()}`,
        name: $('glName').value.trim(),
        target: Number($('glTarget').value) || 0,
        saved: Number($('glSaved').value) || 0,
        targetDate: $('glDate').value || '',
        color: $('glColor').value || '#10b981'
      });
      Store.saveState(state);
      $('goalModal').classList.remove('open');
      renderReports();
      showToast('Savings goal added!');
    };

    // Custom auto-categorize rules
    $('btnAddRule').onclick = () => {
      const kw = $('ruleKeyword').value.trim();
      const cat = $('ruleCategory').value;
      if (!kw) return showToast('Enter a merchant keyword first', true);
      if (!Array.isArray(state.customRules)) state.customRules = [];
      state.customRules.push({ keyword: kw, category: cat });
      $('ruleKeyword').value = '';
      Store.saveState(state);
      renderCustomRules();
      showToast(`Rule added: "${kw}" → ${cat}`);
    };
    $('btnApplyRulesAll').onclick = () => {
      let updated = 0;
      state.transactions.forEach((tx) => {
        const before = tx.category;
        Store.applyCustomRules(state, tx);
        if (tx.category !== before) updated++;
      });
      Store.saveState(state);
      renderAll();
      showToast(`Updated ${updated} existing transaction(s)!`);
    };

    // Keyboard shortcuts: 'n' for quick add, 'Escape' closes modals
    document.addEventListener('keydown', (e) => {
      const tag = (e.target && e.target.tagName) || '';
      if (e.key === 'Escape') {
        ['txnModal', 'cardModal', 'loanModal', 'goalModal', 'invModal'].forEach((id) => $(id).classList.remove('open'));
        $('notifPopover').classList.remove('open');
        return;
      }
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
      if (e.key === 'n' || e.key === 'N') openTxnModal(null);
    });

    // Export CSV
    const doExportAll = () => {
      if (!state.transactions.length) return showToast('No transactions to export', true);
      Store.downloadFile('khataauto-transactions.csv', Store.exportCsv(state.transactions), 'text/csv');
      showToast('CSV exported!');
    };
    $('btnQuickExportCsv').onclick = doExportAll;
    $('btnExportFilteredCsv').onclick = () => {
      const list = getFilteredTransactions();
      if (!list.length) return showToast('No matching rows to export', true);
      Store.downloadFile('khataauto-filtered.csv', Store.exportCsv(list), 'text/csv');
      showToast(`Exported ${list.length} rows`);
    };

    // Transaction Modal
    $('btnAutoFillModal').onclick = () => {
      const raw = $('txQuickSms').value.trim();
      if (!raw) return showToast('Paste an SMS message first!', true);
      const res = window.KhataParser.parseMessage(raw, { source: 'sms' });
      if (!res.parsed) return showToast(res.reason || 'Could not parse SMS', true);
      const tx = res.tx;
      setModalType(tx.type);
      $('txAmount').value = tx.amount;
      $('txDate').value = tx.date;
      $('txMode').value = tx.mode;
      $('txCategory').value = tx.category;
      $('txMerchant').value = tx.merchant;
      $('txBank').value = tx.bank || '';
      $('txLast4').value = tx.accountLast4 || '';
      $('txNote').value = tx.ref ? `Ref: ${tx.ref}` : '';
      showToast('Auto-filled from SMS!');
    };
    document.querySelectorAll('.type-pill').forEach((p) => {
      p.onclick = () => setModalType(p.dataset.type);
    });
    $('closeTxnModal').onclick = () => $('txnModal').classList.remove('open');
    $('cancelTxnModal').onclick = () => $('txnModal').classList.remove('open');
    $('txnForm').onsubmit = (e) => {
      e.preventDefault();
      const id = $('txId').value;
      const amount = parseFloat($('txAmount').value);
      if (!amount || amount <= 0) return;

      const obj = {
        id: id || `tx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        date: $('txDate').value,
        time: new Date().toTimeString().slice(0, 5),
        type: selectedTxnType,
        amount: Math.round(amount * 100) / 100,
        mode: $('txMode').value,
        category: $('txCategory').value,
        merchant: $('txMerchant').value.trim(),
        bank: $('txBank').value.trim(),
        accountLast4: $('txLast4').value.trim(),
        ref: '',
        loanId: $('txLoanId').value || '',
        note: $('txNote').value.trim(),
        source: 'manual',
        createdAt: new Date().toISOString()
      };
      obj.signature = makeSignature(obj);

      if (id) {
        const idx = state.transactions.findIndex((t) => t.id === id);
        if (idx >= 0) {
          obj.source = state.transactions[idx].source;
          state.transactions[idx] = obj;
        }
        Store.saveState(state);
        showToast('Entry updated');
      } else {
        state.transactions.unshift(obj);
        state.transactions.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
        Store.saveState(state);
        showToast('Entry saved!');
      }
      $('txnModal').classList.remove('open');
      renderAll();
    };

    // Loan Modal
    $('btnAddLoan').onclick = () => openLoanModal(null);
    $('btnLoadDemoLoans').onclick = loadDemoLoans;
    $('closeLoanModal').onclick = () => $('loanModal').classList.remove('open');
    $('cancelLoanModal').onclick = () => $('loanModal').classList.remove('open');
    ['lnPrincipal', 'lnRate', 'lnTenure'].forEach((id) => {
      $(id).addEventListener('input', updateLoanCalcHint);
    });
    $('lnEmi').addEventListener('input', () => { $('lnEmi').dataset.manual = '1'; });
    $('loanForm').onsubmit = (e) => {
      e.preventDefault();
      if (!Array.isArray(state.loans)) state.loans = [];
      const id = $('lnId').value;
      const principal = Number($('lnPrincipal').value) || 0;
      const rate = Number($('lnRate').value) || 0;
      const tenure = Math.max(1, parseInt($('lnTenure').value, 10) || 12);
      const emiVal = Number($('lnEmi').value) > 0 ? Number($('lnEmi').value) : Store.computeEmi(principal, rate, tenure);

      const obj = {
        id: id || `ln_${Date.now()}`,
        name: $('lnName').value.trim(),
        loanType: $('lnType').value,
        lender: $('lnLender').value.trim(),
        accountLast4: $('lnLast4').value.trim(),
        principal,
        interestRate: rate,
        tenureMonths: tenure,
        emiAmount: emiVal,
        paidEmis: Math.max(0, parseInt($('lnPaid').value, 10) || 0),
        dueDay: Math.min(31, Math.max(1, parseInt($('lnDueDay').value, 10) || 5)),
        startDate: new Date().toISOString().slice(0, 10),
        color: $('lnColor').value || '#3b82f6'
      };
      if (id) {
        const idx = state.loans.findIndex((x) => x.id === id);
        if (idx >= 0) state.loans[idx] = obj;
        showToast('Loan updated!');
      } else {
        state.loans.push(obj);
        showToast('Loan / EMI added!');
      }
      Store.saveState(state);
      $('loanModal').classList.remove('open');
      renderLoans();
    };

    // Card Modal
    $('btnAddCard').onclick = () => {
      $('cardForm').reset();
      $('cardModal').classList.add('open');
    };
    $('closeCardModal').onclick = () => $('cardModal').classList.remove('open');
    $('cancelCardModal').onclick = () => $('cardModal').classList.remove('open');
    $('cardForm').onsubmit = (e) => {
      e.preventDefault();
      state.cards.push({
        id: `cc_${Date.now()}`,
        name: $('ccName').value.trim(),
        bank: $('ccBank').value.trim(),
        last4: $('ccLast4').value.trim(),
        limit: Number($('ccLimit').value) || 0,
        openingDue: Number($('ccOpeningDue').value) || 0,
        dueDay: Number($('ccDueDay').value) || 25,
        color: $('ccColor').value || '#6366f1'
      });
      Store.saveState(state);
      $('cardModal').classList.remove('open');
      renderAll();
      showToast('Credit card added!');
    };

    // Settings
    $('btnSaveSettings').onclick = () => {
      state.openingBalance = Number($('setOpeningBalance').value) || 0;
      state.monthlyBudget = Math.max(100, Number($('setMonthlyBudget').value) || 45000);
      Store.saveState(state);
      renderAll();
      showToast('Settings saved!');
    };
    $('btnBackupJson').onclick = () => {
      Store.downloadFile('khataauto-backup.json', JSON.stringify(state, null, 2), 'application/json');
      showToast('Backup downloaded!');
    };
    $('restoreJsonInput').onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const restored = JSON.parse(reader.result);
          if (Array.isArray(restored)) {
            const res = Store.addTransactionsWithDedup(state, restored);
            showToast(`Merged ${res.added} entries`);
          } else if (restored && Array.isArray(restored.transactions)) {
            state = Object.assign(Store.createDefaultState(), restored);
            Store.saveState(state);
            showToast('Backup restored!');
          } else {
            throw new Error('Unknown backup structure');
          }
          applyThemeAndLang();
          renderAll();
        } catch (err) {
          showToast('Restore failed: ' + err.message, true);
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    };
    $('btnClearAllData').onclick = () => {
      if (!confirm('Saare transactions delete karne hain? (Backup pehle download kar lo!)')) return;
      state.transactions = [];
      Store.saveState(state);
      renderAll();
      showToast('All transactions cleared');
    };

    // Supabase Cloud Sync & Auth
    $('btnSbSaveCfg').onclick = () => {
      try {
        SB.saveConfig({ url: $('sbUrl').value, publishableKey: $('sbKey').value });
        renderSupabaseStatus('Config saved securely in localStorage.');
        showToast('Supabase config saved!');
      } catch (err) {
        renderSupabaseStatus(err.message);
        showToast(err.message, true);
      }
    };
    $('btnSbClearCfg').onclick = () => {
      SB.clearConfig();
      renderSupabaseStatus('Disconnected from Supabase.');
      showToast('Supabase disconnected');
    };
    $('btnSbSignIn').onclick = async () => {
      try {
        if (!SB.isConfigured()) {
          SB.saveConfig({ url: $('sbUrl').value, publishableKey: $('sbKey').value });
        }
        await SB.signIn($('sbEmail').value.trim(), $('sbPassword').value);
        $('sbPassword').value = '';
        renderSupabaseStatus('Login successful! Click "Two-Way Sync Now" to sync.');
        showToast('Signed in to Supabase!');
      } catch (err) {
        renderSupabaseStatus('Login failed: ' + err.message);
        showToast(err.message, true);
      }
    };
    $('btnSbSignUp').onclick = async () => {
      try {
        if (!SB.isConfigured()) {
          SB.saveConfig({ url: $('sbUrl').value, publishableKey: $('sbKey').value });
        }
        const res = await SB.signUp($('sbEmail').value.trim(), $('sbPassword').value);
        $('sbPassword').value = '';
        if (res.needsEmailConfirm) {
          renderSupabaseStatus('Account created. Open the confirmation link in your email, then sign in.');
          showToast('Verification email sent!');
        } else {
          renderSupabaseStatus('Account created & signed in!');
          showToast('Account created!');
        }
      } catch (err) {
        renderSupabaseStatus('Sign up failed: ' + err.message);
        showToast(err.message, true);
      }
    };
    $('btnSbSignOut').onclick = async () => {
      await SB.signOut();
      renderSupabaseStatus('Signed out.');
      showToast('Signed out');
    };
    $('btnSbSyncNow').onclick = async () => {
      try {
        renderSupabaseStatus('Syncing with Supabase...');
        const res = await SB.twoWaySync(state);
        applyThemeAndLang();
        renderAll();
        const msg = `Sync complete! Pushed ${res.pushedTxns} txns & ${res.pushedCards} cards, pulled ${res.addedNew} new (${res.duplicates} dup skipped).`;
        renderSupabaseStatus(msg);
        showToast('Cloud sync complete!');
      } catch (err) {
        renderSupabaseStatus('Sync failed: ' + err.message);
        showToast(err.message, true);
      }
    };
    $('btnSbPush').onclick = async () => {
      try {
        renderSupabaseStatus('Pushing to cloud...');
        const res = await SB.pushLocalToCloud(state);
        renderSupabaseStatus(`Pushed ${res.pushedTxns} txns & ${res.pushedCards} cards to Supabase.`);
        showToast('Pushed to cloud!');
      } catch (err) {
        renderSupabaseStatus('Push failed: ' + err.message);
        showToast(err.message, true);
      }
    };
    $('btnSbPull').onclick = async () => {
      try {
        renderSupabaseStatus('Pulling from cloud...');
        const res = await SB.pullCloudToLocal(state);
        applyThemeAndLang();
        renderAll();
        renderSupabaseStatus(`Pulled ${res.pulledTotal} cloud txns (${res.addedNew} new merged, ${res.duplicates} dup skipped).`);
        showToast('Pulled from cloud!');
      } catch (err) {
        renderSupabaseStatus('Pull failed: ' + err.message);
        showToast(err.message, true);
      }
    };

    // Backdrop click close
    ['txnModal', 'cardModal', 'loanModal', 'goalModal', 'invModal'].forEach((id) => {
      $(id).addEventListener('click', (e) => {
        if (e.target.id === id) $(id).classList.remove('open');
      });
    });
  }

  // Register Service Worker only on http/https (safe when opened via file://)
  if ('serviceWorker' in navigator && (location.protocol === 'http:' || location.protocol === 'https:')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  // Inside the Android app: pull auto-captured SMS/alerts and use native share, print and permissions
  function setupNative() {
    const N = window.Native;
    if (!N) return;
    window.nativeSync = () => {
      const list = JSON.parse(N.pending());
      if (!list.length) return;
      const out = Store.addTransactionsWithDedup(state, list);
      Store.saveState(state);
      N.ack(JSON.stringify(list.map((x) => x.id)));
      renderAll();
      if (out.added) showToast(`Added ${out.added} new entries`);
    };
    Store.downloadFile = (name, content) => N.share(name, content);
    window.print = () => N.print();
    const row = (id, label) => `<button class="btn btn-primary" id="${id}">${label}</button>`;
    $('view-android').innerHTML = `<div class="kpi-card native-panel"><h3>Auto capture</h3>
      <p class="helper-note">Bank, card and UPI messages are recorded on this phone.</p>
      ${row('natSms', '📩 Allow SMS')}${row('natScan', '⚡ Scan last 30 days')}${row('natAlerts', '🔔 Payment app alerts')}${row('natUpdate', '⬇ Check for update')}</div>`;
    $('natSms').onclick = () => N.allowSms();
    $('natScan').onclick = () => N.scanSms();
    $('natAlerts').onclick = () => N.openAlerts();
    $('natUpdate').onclick = () => N.checkUpdate();
    window.nativeSync();
  }

  populateStaticSelects();
  applyThemeAndLang();
  bindEvents();
  renderAll();
  setupAutoCloudSyncTimer();
  setupNative();
  window.khataRender = renderAll;
})();
