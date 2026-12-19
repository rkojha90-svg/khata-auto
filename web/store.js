/* KhataAuto - Offline LocalStorage Store with Deduplication, Cards & Backup */
(function (root) {
  'use strict';

  const STORAGE_KEY = 'khataauto_state_v1';

  const SAMPLE_SMS_PACK = `Rs.65,000.00 credited to your A/c XX4821 on 01-12-2026 by NEFT-ACME TECH PVT LTD SALARY. Ref 634910283741. Avl Bal Rs.1,12,450.00

Sent Rs.485.00 from HDFC Bank A/c XX4821 to Swiggy via PhonePe UPI (@ybl) on 03-12-2026. UPI Ref 433901283910.

You paid Rs.1,240.00 to Blinkit via Google Pay (@okicici) from A/c XX4821 on 05-12-2026. Ref 434029182736.

Alert: Rs.3,499.00 spent on HDFC Credit Card XX7712 at AMAZON INDIA on 07-12-2026. Avl Lmt Rs.1,46,501.00. Not you? Call 1800...

Dear Customer, Rs.1,500.00 debited from SBI Debit Card XX3309 at HPCL PETROL PUMP on 09-12-2026. Avl Bal Rs.1,09,225.00.

Paid Rs.899.00 to Jio Recharge via Paytm UPI on 11-12-2026. Ref 434519283711.

Payment of Rs.12,500.00 received towards your HDFC Credit Card XX7712 via CRED on 12-12-2026. Thank you!

Rs.649.00 debited via ICICI Credit Card XX9024 at NETFLIX.COM on 14-12-2026. Avl Lmt Rs.87,351.00.

Rs.450.00 credited to your A/c XX4821 on 15-12-2026. Refund from Amazon India. Ref 434998271635.

Paid Rs.18,000.00 to Ramesh Landlord via PhonePe UPI (@ibl) for Rent on 16-12-2026. UPI Ref 435012938475.

Auto-debit of Rs.8,450.00 towards HDFC Bank Personal Loan EMI A/c XX6641 via NACH on 10-12-2026. Ref 991122334455.

Rs.2,999.00 debited from A/c XX4821 towards Bajaj Finserv No Cost EMI on 13-12-2026. Ref 882233445566.

482910 is your OTP for online transaction of Rs.9,999.00. Do not share OTP with anyone.`;

  function createDefaultCards() {
    return [
      { id: 'cc_hdfc_7712', name: 'HDFC Regalia', bank: 'HDFC Bank', last4: '7712', limit: 150000, openingDue: 12500, dueDay: 22, color: '#6366f1' },
      { id: 'cc_icici_9024', name: 'ICICI Amazon Pay', bank: 'ICICI Bank', last4: '9024', limit: 90000, openingDue: 3200, dueDay: 28, color: '#10b981' }
    ];
  }

  function createSampleLoans() {
    return [
      { id: 'ln_home_01', name: 'SBI Home Loan', loanType: 'Home Loan', lender: 'SBI', accountLast4: '2210', principal: 2500000, interestRate: 8.6, tenureMonths: 240, emiAmount: 21854, paidEmis: 18, dueDay: 5, startDate: '2025-06-05', color: '#3b82f6' },
      { id: 'ln_pers_02', name: 'HDFC Personal Loan', loanType: 'Personal Loan', lender: 'HDFC Bank', accountLast4: '6641', principal: 250000, interestRate: 11.5, tenureMonths: 36, emiAmount: 8244, paidEmis: 7, dueDay: 10, startDate: '2026-05-10', color: '#6366f1' },
      { id: 'ln_bajaj_03', name: 'Phone / TV No-Cost EMI', loanType: 'Consumer EMI', lender: 'Bajaj Finserv', accountLast4: '4490', principal: 35988, interestRate: 0, tenureMonths: 12, emiAmount: 2999, paidEmis: 4, dueDay: 13, startDate: '2026-08-13', color: '#f59e0b' }
    ];
  }

  function computeEmi(principal, annualRate, tenureMonths) {
    const P = Number(principal) || 0;
    const n = Math.max(1, parseInt(tenureMonths, 10) || 1);
    const annual = Number(annualRate) || 0;
    if (P <= 0) return 0;
    if (annual <= 0) return Math.round((P / n) * 100) / 100;
    const r = annual / 12 / 100;
    const pow = Math.pow(1 + r, n);
    return Math.round(((P * r * pow) / (pow - 1)) * 100) / 100;
  }

  function computeLoanStats(state) {
    const loans = Array.isArray(state.loans) ? state.loans : [];
    return loans.map((ln) => {
      const tenure = Math.max(1, parseInt(ln.tenureMonths, 10) || 1);
      const emi = Number(ln.emiAmount) > 0 ? Number(ln.emiAmount) : computeEmi(ln.principal, ln.interestRate, tenure);
      const rate = Number(ln.interestRate) || 0;
      const basePaid = Math.max(0, parseInt(ln.paidEmis, 10) || 0);

      // Count extra auto-linked payments recorded via transactions (loanId match)
      const linkedPaid = (state.transactions || []).filter((tx) => tx.loanId === ln.id && tx.type === 'expense').length;
      const paidEmis = Math.min(tenure, basePaid + linkedPaid);
      const remainingEmis = Math.max(0, tenure - paidEmis);

      // Reducing-balance remaining principal calculation
      let remainingPrincipal = 0;
      if (remainingEmis > 0) {
        if (rate <= 0) {
          remainingPrincipal = Math.max(0, (Number(ln.principal) || 0) * (remainingEmis / tenure));
        } else {
          const r = rate / 12 / 100;
          remainingPrincipal = emi * ((1 - Math.pow(1 + r, -remainingEmis)) / r);
        }
      }
      const totalPayable = emi * tenure;
      const totalInterest = Math.max(0, totalPayable - (Number(ln.principal) || 0));
      const progressPct = Math.min(100, Math.round((paidEmis / tenure) * 100));

      return Object.assign({}, ln, {
        emi: round2(emi),
        tenureMonths: tenure,
        paidEmis,
        remainingEmis,
        remainingPrincipal: Math.round(remainingPrincipal),
        totalInterest: Math.round(totalInterest),
        totalPayable: Math.round(totalPayable),
        progressPct,
        isClosed: remainingEmis === 0
      });
    });
  }

  function createDefaultState() {
    return {
      version: 1,
      lang: 'hi', // 'hi' (Hinglish) | 'en' (English)
      theme: 'dark',
      currency: 'INR',
      openingBalance: 47450,
      monthlyBudget: 45000,
      categoryBudgets: {
        'Food & Dining': 6000,
        'Groceries': 8000,
        'Shopping': 10000,
        'Fuel & Auto': 4000,
        'Bills & Recharge': 3000
      },
      goals: [],
      customRules: [], // [{ keyword, category }]
      privacyBlur: false,
      cards: createDefaultCards(),
      loans: [],
      transactions: []
    };
  }

  function createSampleGoals() {
    return [
      { id: 'gl_emg_01', name: 'Emergency Fund (6 mo)', target: 200000, saved: 78000, targetDate: '2027-06-30', color: '#10b981' },
      { id: 'gl_trip_02', name: 'Goa / Manali Trip', target: 45000, saved: 16500, targetDate: '2027-03-15', color: '#06b6d4' },
      { id: 'gl_phone_03', name: 'New Phone Upgrade', target: 60000, saved: 22000, targetDate: '2027-09-01', color: '#6366f1' }
    ];
  }

  function applyCustomRules(state, tx) {
    const rules = Array.isArray(state.customRules) ? state.customRules : [];
    const hay = `${tx.merchant || ''} ${tx.rawText || ''}`.toLowerCase();
    for (const r of rules) {
      if (r && r.keyword && r.category && hay.includes(String(r.keyword).toLowerCase())) {
        tx.category = r.category;
        return tx;
      }
    }
    return tx;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      const def = createDefaultState();
      return Object.assign(def, parsed, {
        cards: Array.isArray(parsed.cards) ? parsed.cards : createDefaultCards(),
        loans: Array.isArray(parsed.loans) ? parsed.loans : [],
        goals: Array.isArray(parsed.goals) ? parsed.goals : [],
        customRules: Array.isArray(parsed.customRules) ? parsed.customRules : [],
        categoryBudgets: parsed.categoryBudgets && typeof parsed.categoryBudgets === 'object' ? parsed.categoryBudgets : def.categoryBudgets,
        transactions: Array.isArray(parsed.transactions) ? parsed.transactions : []
      });
    } catch (e) {
      return createDefaultState();
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn('Could not save to localStorage', e);
    }
  }

  function addTransactionsWithDedup(state, incomingList) {
    const existingSigs = new Set(state.transactions.map((t) => t.signature || root.KhataParser.makeSignature(t)));
    let added = 0;
    let duplicates = 0;
    const addedItems = [];

    incomingList.forEach((rawTx) => {
      const tx = Object.assign({}, rawTx);
      if (!tx.signature) tx.signature = root.KhataParser.makeSignature(tx);
      if (existingSigs.has(tx.signature)) {
        duplicates++;
        return;
      }
      // Also guard against identical amount + date + type + mode + merchant within existing list
      const softDup = state.transactions.some(
        (e) =>
          e.date === tx.date &&
          e.type === tx.type &&
          Math.abs(e.amount - tx.amount) < 0.01 &&
          e.mode === tx.mode &&
          e.merchant.toLowerCase() === tx.merchant.toLowerCase()
      );
      if (softDup) {
        duplicates++;
        return;
      }
      existingSigs.add(tx.signature);
      applyCustomRules(state, tx);
      state.transactions.unshift(tx);
      addedItems.push(tx);
      added++;
    });

    // Sort newest first
    state.transactions.sort((a, b) => {
      const cmp = (b.date || '').localeCompare(a.date || '');
      if (cmp !== 0) return cmp;
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });

    // Auto-create credit card if SMS revealed a new card last4
    addedItems.forEach((tx) => {
      if (tx.mode === 'Credit Card' && tx.accountLast4) {
        const exists = state.cards.some((c) => c.last4 === tx.accountLast4);
        if (!exists) {
          state.cards.push({
            id: `cc_${Date.now()}_${tx.accountLast4}`,
            name: `${tx.bank || 'Credit'} Card`,
            bank: tx.bank || 'Bank',
            last4: tx.accountLast4,
            limit: tx.availableLimit ? Math.round(tx.availableLimit + tx.amount) : 100000,
            openingDue: 0,
            dueDay: 25,
            color: '#f59e0b'
          });
        }
      }
    });

    saveState(state);
    return { added, duplicates, addedItems };
  }

  function computeCardStats(state) {
    return state.cards.map((card) => {
      let spends = 0;
      let payments = 0;
      let latestAvlLimit = null;

      state.transactions.forEach((tx) => {
        const matchesLast4 = tx.accountLast4 && tx.accountLast4 === card.last4;
        const matchesCardId = tx.cardId && tx.cardId === card.id;
        if (!matchesLast4 && !matchesCardId) return;

        if (tx.type === 'expense' && tx.mode === 'Credit Card') {
          spends += tx.amount;
          if (tx.availableLimit != null && latestAvlLimit === null) {
            latestAvlLimit = tx.availableLimit;
          }
        } else if (tx.type === 'cc_payment') {
          payments += tx.amount;
        }
      });

      const outstanding = Math.max(0, Math.round((card.openingDue + spends - payments) * 100) / 100);
      const utilization = card.limit > 0 ? Math.min(100, Math.round((outstanding / card.limit) * 100)) : 0;
      return Object.assign({}, card, { spends, payments, outstanding, utilization, latestAvlLimit });
    });
  }

  function computeSummary(state, monthFilter) {
    const txs = monthFilter && monthFilter !== 'all'
      ? state.transactions.filter((t) => (t.date || '').startsWith(monthFilter))
      : state.transactions;

    let income = 0;
    let expense = 0;
    let ccSpend = 0;
    let ccPayments = 0;
    let cashBankExpense = 0;

    const byMode = {};
    const byCategory = {};

    txs.forEach((tx) => {
      if (tx.type === 'income') {
        income += tx.amount;
      } else if (tx.type === 'cc_payment') {
        ccPayments += tx.amount;
      } else {
        expense += tx.amount;
        if (tx.mode === 'Credit Card') ccSpend += tx.amount;
        else cashBankExpense += tx.amount;

        byMode[tx.mode] = (byMode[tx.mode] || 0) + tx.amount;
        byCategory[tx.category] = (byCategory[tx.category] || 0) + tx.amount;
      }
    });

    const cardStats = computeCardStats(state);
    const totalCardDue = cardStats.reduce((s, c) => s + c.outstanding, 0);

    // Liquid bank balance across all time
    let allIncome = 0;
    let allBankOut = 0;
    state.transactions.forEach((tx) => {
      if (tx.type === 'income') allIncome += tx.amount;
      else if (tx.type === 'cc_payment') allBankOut += tx.amount;
      else if (tx.mode !== 'Credit Card') allBankOut += tx.amount;
    });
    const bankBalance = Math.round((state.openingBalance + allIncome - allBankOut) * 100) / 100;

    return {
      income: round2(income),
      expense: round2(expense),
      netSavings: round2(income - expense),
      ccSpend: round2(ccSpend),
      ccPayments: round2(ccPayments),
      cashBankExpense: round2(cashBankExpense),
      totalCardDue: round2(totalCardDue),
      bankBalance: round2(bankBalance),
      count: txs.length,
      byMode,
      byCategory,
      cardStats,
      loanStats: computeLoanStats(state),
      filteredTransactions: txs
    };
  }

  function round2(n) {
    return Math.round((n || 0) * 100) / 100;
  }

  function exportCsv(transactions) {
    const header = ['Date', 'Type', 'Amount', 'Mode', 'Category', 'Merchant', 'Bank', 'Last4', 'Ref', 'Source', 'Note'];
    const esc = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
    const rows = transactions.map((t) => [
      t.date, t.type, t.amount, t.mode, t.category, t.merchant, t.bank || '', t.accountLast4 || '', t.ref || '', t.source || '', t.note || ''
    ].map(esc).join(','));
    return [header.join(','), ...rows].join('\n');
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 100);
  }

  function getUpcomingDues(state) {
    const today = new Date();
    const todayDay = today.getDate();
    const items = [];

    computeCardStats(state).forEach((c) => {
      if (c.outstanding <= 0) return;
      const dueDay = Number(c.dueDay) || 25;
      const daysLeft = (dueDay - todayDay + 31) % 31;
      items.push({
        kind: 'card',
        id: c.id,
        title: `${c.name} Bill`,
        subtitle: `${c.bank} ••${c.last4}`,
        amount: c.outstanding,
        dueDay,
        daysLeft,
        urgency: daysLeft <= 3 ? 'urgent' : daysLeft <= 7 ? 'soon' : 'ok'
      });
    });

    computeLoanStats(state).forEach((l) => {
      if (l.isClosed) return;
      const dueDay = Number(l.dueDay) || 5;
      const daysLeft = (dueDay - todayDay + 31) % 31;
      items.push({
        kind: 'loan',
        id: l.id,
        title: /\bemi\b/i.test(l.name) ? l.name : `${l.name} EMI`,
        subtitle: `${l.lender} (${l.paidEmis}/${l.tenureMonths})`,
        amount: l.emi,
        dueDay,
        daysLeft,
        urgency: daysLeft <= 3 ? 'urgent' : daysLeft <= 7 ? 'soon' : 'ok'
      });
    });

    return items.sort((a, b) => a.daysLeft - b.daysLeft);
  }

  function detectRecurring(transactions) {
    const subRe = /\b(netflix|hotstar|prime|spotify|youtube|icloud|jio|airtel|broadband|rent|emi|sip|insurance|lic|gym|cult\.fit)\b/i;
    const map = {};
    (transactions || []).forEach((tx) => {
      if (tx.type !== 'expense') return;
      const key = (tx.merchant || '').toLowerCase().trim();
      if (!key) return;
      if (!map[key]) map[key] = { merchant: tx.merchant, category: tx.category, mode: tx.mode, count: 0, total: 0, lastDate: tx.date, isKnownSub: subRe.test(`${tx.merchant} ${tx.category}`) };
      map[key].count++;
      map[key].total += tx.amount;
      if ((tx.date || '') > (map[key].lastDate || '')) map[key].lastDate = tx.date;
    });
    return Object.values(map)
      .filter((x) => x.count >= 2 || x.isKnownSub)
      .map((x) => Object.assign({}, x, { avgAmount: round2(x.total / x.count) }))
      .sort((a, b) => b.avgAmount - a.avgAmount);
  }

  function computePrepaymentSavings(remainingPrincipal, annualRate, emi, extraMonthly) {
    const P0 = Number(remainingPrincipal) || 0;
    const extra = Math.max(0, Number(extraMonthly) || 0);
    const baseEmi = Number(emi) || 0;
    const r = (Number(annualRate) || 0) / 12 / 100;
    if (P0 <= 0 || baseEmi <= 0) return null;

    const sim = (pay) => {
      let bal = P0, months = 0, totalInt = 0;
      while (bal > 0.5 && months < 600) {
        const interest = r > 0 ? bal * r : 0;
        if (pay <= interest) return { months: 600, totalInt: Infinity };
        totalInt += interest;
        bal = Math.max(0, bal + interest - pay);
        months++;
      }
      return { months, totalInt: Math.round(totalInt) };
    };

    const base = sim(baseEmi);
    const fast = sim(baseEmi + extra);
    if (!Number.isFinite(base.totalInt) || !Number.isFinite(fast.totalInt)) return null;
    return {
      baseMonths: base.months,
      newMonths: fast.months,
      monthsSaved: Math.max(0, base.months - fast.months),
      interestSaved: Math.max(0, base.totalInt - fast.totalInt)
    };
  }

  root.KhataStore = {
    STORAGE_KEY,
    SAMPLE_SMS_PACK,
    createDefaultState,
    createSampleLoans,
    createSampleGoals,
    applyCustomRules,
    loadState,
    saveState,
    addTransactionsWithDedup,
    computeCardStats,
    computeEmi,
    computeLoanStats,
    getUpcomingDues,
    detectRecurring,
    computePrepaymentSavings,
    computeSummary,
    exportCsv,
    downloadFile
  };
})(window);
