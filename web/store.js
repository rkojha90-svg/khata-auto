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

482910 is your OTP for online transaction of Rs.9,999.00. Do not share OTP with anyone.`;

  function createDefaultCards() {
    return [
      { id: 'cc_hdfc_7712', name: 'HDFC Regalia', bank: 'HDFC Bank', last4: '7712', limit: 150000, openingDue: 12500, dueDay: 22, color: '#6366f1' },
      { id: 'cc_icici_9024', name: 'ICICI Amazon Pay', bank: 'ICICI Bank', last4: '9024', limit: 90000, openingDue: 3200, dueDay: 28, color: '#10b981' }
    ];
  }

  function createDefaultState() {
    return {
      version: 1,
      lang: 'hi', // 'hi' (Hinglish) | 'en' (English)
      theme: 'dark',
      currency: 'INR',
      openingBalance: 47450,
      monthlyBudget: 45000,
      cards: createDefaultCards(),
      transactions: []
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      return Object.assign(createDefaultState(), parsed, {
        cards: Array.isArray(parsed.cards) ? parsed.cards : createDefaultCards(),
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

  root.KhataStore = {
    STORAGE_KEY,
    SAMPLE_SMS_PACK,
    createDefaultState,
    loadState,
    saveState,
    addTransactionsWithDedup,
    computeCardStats,
    computeSummary,
    exportCsv,
    downloadFile
  };
})(window);
