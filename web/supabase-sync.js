/* KhataAuto - Zero-Dependency Supabase Auth & Cloud Sync Client
 * Follows modern Supabase API key guidelines:
 * - Only accepts Publishable keys (sb_publishable_...) or legacy anon JWTs (NEVER sb_secret_ / service_role).
 * - Sends publishable key strictly on the `apikey` header; Authorization: Bearer carries only the user's JWT.
 * - Direct REST calls to /auth/v1/* and /rest/v1/* (no external CDN dependency, works offline in PWA).
 */
(function (root) {
  'use strict';

  const CONFIG_KEY = 'khataauto_supabase_cfg_v1';
  const SESSION_KEY = 'khataauto_supabase_session_v1';
  const DEFAULT_URL = 'https://cbgasdkqovsbqutojwoz.supabase.co';
  const DEFAULT_PUBLISHABLE_KEY = 'sb_publishable_B563bY8VkkrTj2zqUlb52A_HQDS3e97';

  function loadConfig() {
    try {
      const raw = localStorage.getItem(CONFIG_KEY);
      if (!raw) return { url: DEFAULT_URL, publishableKey: DEFAULT_PUBLISHABLE_KEY, autoSync: false };
      const parsed = JSON.parse(raw);
      return {
        url: normalizeUrl(parsed.url || DEFAULT_URL),
        publishableKey: String(parsed.publishableKey || DEFAULT_PUBLISHABLE_KEY).trim(),
        autoSync: Boolean(parsed.autoSync)
      };
    } catch (_) {
      return { url: DEFAULT_URL, publishableKey: DEFAULT_PUBLISHABLE_KEY, autoSync: false };
    }
  }

  function saveConfig(cfg) {
    const clean = {
      url: normalizeUrl(cfg.url || ''),
      publishableKey: String(cfg.publishableKey || '').trim(),
      autoSync: Boolean(cfg.autoSync)
    };
    validateClientKey(clean.publishableKey);
    localStorage.setItem(CONFIG_KEY, JSON.stringify(clean));
    return clean;
  }

  function clearConfig() {
    localStorage.removeItem(CONFIG_KEY);
    localStorage.removeItem(SESSION_KEY);
  }

  function normalizeUrl(url) {
    return String(url || '').trim().replace(/\/+$/, '');
  }

  function validateClientKey(key) {
    if (!key) return;
    if (/^sb_secret_/i.test(key)) {
      throw new Error('Security Error: Never use a secret key (sb_secret_...) in the browser! Use the Publishable key (sb_publishable_...).');
    }
    if (key.split('.').length === 3) {
      try {
        const payload = JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
        if (payload && payload.role === 'service_role') {
          throw new Error('Security Error: Never use a service_role key in the browser! Use the Publishable or anon key.');
        }
      } catch (e) {
        if (String(e.message).startsWith('Security Error:')) throw e;
      }
    }
  }

  function loadSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function saveSession(session) {
    if (!session) {
      localStorage.removeItem(SESSION_KEY);
      return;
    }
    const stored = {
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      expires_at: session.expires_at || Math.floor(Date.now() / 1000) + (session.expires_in || 3600),
      user: session.user ? { id: session.user.id, email: session.user.email } : null
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(stored));
  }

  function isConfigured() {
    const cfg = loadConfig();
    return Boolean(cfg.url && cfg.publishableKey);
  }

  async function apiFetch(path, opts) {
    const cfg = loadConfig();
    if (!cfg.url || !cfg.publishableKey) {
      throw new Error('Supabase URL aur Publishable Key pehle configure karo.');
    }
    validateClientKey(cfg.publishableKey);

    const headers = Object.assign({
      'apikey': cfg.publishableKey,
      'Content-Type': 'application/json'
    }, (opts && opts.headers) || {});

    const res = await fetch(`${cfg.url}${path}`, Object.assign({}, opts, { headers }));
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (_) { data = text; }

    if (!res.ok) {
      const msg = (data && (data.msg || data.error_description || data.message || data.error)) || `HTTP ${res.status}`;
      throw new Error(msg);
    }
    return data;
  }

  async function ensureFreshSession() {
    const session = loadSession();
    if (!session || !session.access_token) {
      throw new Error('Pehle Supabase account se Login karo.');
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (session.expires_at && session.expires_at - nowSec > 60) {
      return session;
    }
    if (!session.refresh_token) {
      saveSession(null);
      throw new Error('Session expired. Dobara Login karo.');
    }
    const refreshed = await apiFetch('/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      body: JSON.stringify({ refresh_token: session.refresh_token })
    });
    saveSession(refreshed);
    return loadSession();
  }

  async function signUp(email, password) {
    const data = await apiFetch('/auth/v1/signup', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    if (data && data.access_token) {
      saveSession(data);
      return { session: loadSession(), needsEmailConfirm: false };
    }
    return { session: null, needsEmailConfirm: true };
  }

  async function signIn(email, password) {
    const data = await apiFetch('/auth/v1/token?grant_type=password', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    saveSession(data);
    return loadSession();
  }

  async function signOut() {
    const session = loadSession();
    try {
      if (session && session.access_token) {
        await apiFetch('/auth/v1/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${session.access_token}` }
        });
      }
    } catch (_) {
      // Clear local session regardless of network response
    }
    saveSession(null);
  }

  function txToRow(tx, userId) {
    return {
      id: tx.id,
      user_id: userId,
      date: tx.date,
      time: tx.time || '12:00',
      type: tx.type,
      amount: Number(tx.amount),
      mode: tx.mode,
      category: tx.category,
      merchant: tx.merchant,
      bank: tx.bank || '',
      account_last4: tx.accountLast4 || '',
      ref: tx.ref || '',
      balance: tx.balance == null ? null : Number(tx.balance),
      available_limit: tx.availableLimit == null ? null : Number(tx.availableLimit),
      note: tx.note || '',
      source: tx.source || 'manual',
      signature: tx.signature,
      raw_text: String(tx.rawText || '').slice(0, 300),
      created_at: tx.createdAt || new Date().toISOString()
    };
  }

  function rowToTx(row) {
    return {
      id: row.id,
      date: row.date,
      time: row.time || '12:00',
      type: row.type,
      amount: Number(row.amount),
      mode: row.mode,
      category: row.category,
      merchant: row.merchant,
      bank: row.bank || '',
      accountLast4: row.account_last4 || '',
      ref: row.ref || '',
      balance: row.balance == null ? null : Number(row.balance),
      availableLimit: row.available_limit == null ? null : Number(row.available_limit),
      note: row.note || '',
      source: row.source || 'sync',
      signature: row.signature,
      rawText: row.raw_text || '',
      createdAt: row.created_at || new Date().toISOString()
    };
  }

  function cardToRow(card, userId) {
    return {
      id: card.id,
      user_id: userId,
      name: card.name,
      bank: card.bank || '',
      last4: card.last4,
      credit_limit: Number(card.limit) || 0,
      opening_due: Number(card.openingDue) || 0,
      due_day: Number(card.dueDay) || 25,
      color: card.color || '#6366f1'
    };
  }

  function rowToCard(row) {
    return {
      id: row.id,
      name: row.name,
      bank: row.bank || '',
      last4: row.last4,
      limit: Number(row.credit_limit) || 0,
      openingDue: Number(row.opening_due) || 0,
      dueDay: Number(row.due_day) || 25,
      color: row.color || '#6366f1'
    };
  }

  function loanToRow(loan, userId) {
    return {
      id: loan.id,
      user_id: userId,
      name: loan.name,
      loan_type: loan.loanType || 'Personal Loan',
      lender: loan.lender || '',
      account_last4: loan.accountLast4 || '',
      principal: Number(loan.principal) || 0,
      interest_rate: Number(loan.interestRate) || 0,
      tenure_months: parseInt(loan.tenureMonths, 10) || 12,
      emi_amount: Number(loan.emiAmount) || 0,
      paid_emis: parseInt(loan.paidEmis, 10) || 0,
      due_day: parseInt(loan.dueDay, 10) || 5,
      start_date: loan.startDate || new Date().toISOString().slice(0, 10),
      color: loan.color || '#6366f1'
    };
  }

  function rowToLoan(row) {
    return {
      id: row.id,
      name: row.name,
      loanType: row.loan_type || 'Personal Loan',
      lender: row.lender || '',
      accountLast4: row.account_last4 || '',
      principal: Number(row.principal) || 0,
      interestRate: Number(row.interest_rate) || 0,
      tenureMonths: Number(row.tenure_months) || 12,
      emiAmount: Number(row.emi_amount) || 0,
      paidEmis: Number(row.paid_emis) || 0,
      dueDay: Number(row.due_day) || 5,
      startDate: row.start_date || '',
      color: row.color || '#6366f1'
    };
  }

  function invToRow(inv, userId) {
    return {
      id: inv.id,
      user_id: userId,
      name: inv.name,
      asset_class: inv.assetClass || 'Mutual Fund',
      platform: inv.platform || '',
      quantity: Number(inv.quantity) || 0,
      unit: inv.unit || 'units',
      avg_price: Number(inv.avgPrice) || 0,
      current_price: Number(inv.currentPrice) || 0,
      invested: Number(inv.invested) || 0,
      current_value: Number(inv.currentValue) || 0,
      color: inv.color || '#6366f1'
    };
  }

  function rowToInv(row) {
    return {
      id: row.id,
      name: row.name,
      assetClass: row.asset_class || 'Mutual Fund',
      platform: row.platform || '',
      quantity: Number(row.quantity) || 0,
      unit: row.unit || 'units',
      avgPrice: Number(row.avg_price) || 0,
      currentPrice: Number(row.current_price) || 0,
      invested: Number(row.invested) || 0,
      currentValue: Number(row.current_value) || 0,
      color: row.color || '#6366f1'
    };
  }

  async function pushLocalToCloud(state) {
    const session = await ensureFreshSession();
    const userId = session.user.id;
    const authHeader = { Authorization: `Bearer ${session.access_token}` };

    // 1. Settings upsert
    await apiFetch('/rest/v1/khata_settings?on_conflict=user_id', {
      method: 'POST',
      headers: Object.assign({}, authHeader, { Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify({
        user_id: userId,
        opening_balance: Number(state.openingBalance) || 0,
        monthly_budget: Number(state.monthlyBudget) || 45000,
        lang: state.lang === 'en' ? 'en' : 'hi',
        theme: state.theme === 'light' ? 'light' : 'dark'
      })
    });

    // 2. Cards upsert
    if (state.cards.length > 0) {
      await apiFetch('/rest/v1/khata_cards?on_conflict=user_id,id', {
        method: 'POST',
        headers: Object.assign({}, authHeader, { Prefer: 'resolution=merge-duplicates,return=minimal' }),
        body: JSON.stringify(state.cards.map((c) => cardToRow(c, userId)))
      });
    }

    // 2b. Loans / EMIs upsert
    if (Array.isArray(state.loans) && state.loans.length > 0) {
      await apiFetch('/rest/v1/khata_loans?on_conflict=user_id,id', {
        method: 'POST',
        headers: Object.assign({}, authHeader, { Prefer: 'resolution=merge-duplicates,return=minimal' }),
        body: JSON.stringify(state.loans.map((l) => loanToRow(l, userId)))
      });
    }

    // 2c. Investments (MF, Stocks, Gold, Silver, FD/PPF) upsert
    if (Array.isArray(state.investments) && state.investments.length > 0) {
      await apiFetch('/rest/v1/khata_investments?on_conflict=user_id,id', {
        method: 'POST',
        headers: Object.assign({}, authHeader, { Prefer: 'resolution=merge-duplicates,return=minimal' }),
        body: JSON.stringify(state.investments.map((x) => invToRow(x, userId)))
      });
    }

    // 3. Transactions upsert (ignore duplicates by user_id,signature)
    if (state.transactions.length > 0) {
      const chunkSize = 200;
      for (let i = 0; i < state.transactions.length; i += chunkSize) {
        const chunk = state.transactions.slice(i, i + chunkSize).map((tx) => txToRow(tx, userId));
        await apiFetch('/rest/v1/khata_transactions?on_conflict=user_id,signature', {
          method: 'POST',
          headers: Object.assign({}, authHeader, { Prefer: 'resolution=ignore-duplicates,return=minimal' }),
          body: JSON.stringify(chunk)
        });
      }
    }

    return { pushedTxns: state.transactions.length, pushedCards: state.cards.length };
  }

  async function pullCloudToLocal(state) {
    const session = await ensureFreshSession();
    const authHeader = { Authorization: `Bearer ${session.access_token}` };

    const [settingsRows, cardRows, loanRows, invRows, txnRows] = await Promise.all([
      apiFetch('/rest/v1/khata_settings?select=*&limit=1', { method: 'GET', headers: authHeader }),
      apiFetch('/rest/v1/khata_cards?select=*&order=last4.asc', { method: 'GET', headers: authHeader }),
      apiFetch('/rest/v1/khata_loans?select=*&order=due_day.asc', { method: 'GET', headers: authHeader }).catch(() => []),
      apiFetch('/rest/v1/khata_investments?select=*&order=asset_class.asc', { method: 'GET', headers: authHeader }).catch(() => []),
      apiFetch('/rest/v1/khata_transactions?select=*&order=date.desc,created_at.desc&limit=5000', { method: 'GET', headers: authHeader })
    ]);

    if (Array.isArray(settingsRows) && settingsRows[0]) {
      state.openingBalance = Number(settingsRows[0].opening_balance) || 0;
      state.monthlyBudget = Number(settingsRows[0].monthly_budget) || 45000;
      if (settingsRows[0].lang) state.lang = settingsRows[0].lang;
      if (settingsRows[0].theme) state.theme = settingsRows[0].theme;
    }

    if (Array.isArray(cardRows) && cardRows.length > 0) {
      const localCardMap = new Map(state.cards.map((c) => [c.id, c]));
      cardRows.forEach((row) => localCardMap.set(row.id, rowToCard(row)));
      state.cards = Array.from(localCardMap.values());
    }

    if (Array.isArray(loanRows) && loanRows.length > 0) {
      const localLoanMap = new Map((state.loans || []).map((l) => [l.id, l]));
      loanRows.forEach((row) => localLoanMap.set(row.id, rowToLoan(row)));
      state.loans = Array.from(localLoanMap.values());
    }

    if (Array.isArray(invRows) && invRows.length > 0) {
      const localInvMap = new Map((state.investments || []).map((x) => [x.id, x]));
      invRows.forEach((row) => localInvMap.set(row.id, rowToInv(row)));
      state.investments = Array.from(localInvMap.values());
    }

    const incomingTxns = Array.isArray(txnRows) ? txnRows.map(rowToTx) : [];
    const merged = root.KhataStore.addTransactionsWithDedup(state, incomingTxns);
    root.KhataStore.saveState(state);

    return { pulledTotal: incomingTxns.length, addedNew: merged.added, duplicates: merged.duplicates };
  }

  async function twoWaySync(state) {
    const pushRes = await pushLocalToCloud(state);
    const pullRes = await pullCloudToLocal(state);
    return Object.assign({}, pushRes, pullRes);
  }

  root.KhataSupabase = {
    loadConfig,
    saveConfig,
    clearConfig,
    loadSession,
    isConfigured,
    signUp,
    signIn,
    signOut,
    pushLocalToCloud,
    pullCloudToLocal,
    twoWaySync
  };
})(window);
