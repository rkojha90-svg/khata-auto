/* Tap a credit card or loan to see every detail. */
(() => {
  let hi = false;
  try { hi = localStorage.getItem('khata_ui_lang') === 'hi'; } catch (e) {}
  const L = (en, h) => (hi ? h : en);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const inr = (n) => '₹' + Math.round(n || 0).toLocaleString('en-IN');
  const row = (a, b) => `<div class="smart-row"><span>${a}</span><strong>${b}</strong></div>`;
  const nextDue = (day) => {
    const now = new Date(), d = new Date(now.getFullYear(), now.getMonth() + (now.getDate() > day ? 1 : 0), day);
    return d.toLocaleDateString(hi ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  // Month of the final instalment, counted from the next due date.
  function lastEmi(l) {
    const rest = Number(l.tenureMonths) - (Number(l.paidEmis) || 0);
    if (rest <= 0) return L('Closed', 'पूरा हो चुका');
    const day = Number(l.dueDay) || 1, now = new Date();
    return new Date(now.getFullYear(), now.getMonth() + (now.getDate() > day ? 1 : 0) + rest - 1, Math.min(day, 28))
      .toLocaleDateString(hi ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  // The same date on each loan card, added after the list is drawn.
  const grid = document.getElementById('loansGrid');
  const stamp = () => {
    const loans = (window.khataState || window.KhataStore.loadState()).loans || [];
    grid.querySelectorAll('.cc-visual').forEach((box) => {
      const b = box.querySelector('[data-del-loan]');
      const l = b && loans.find((x) => String(x.id) === b.dataset.delLoan);
      if (l && !box.querySelector('.dt-last')) box.querySelector('.cc-footer').insertAdjacentHTML('beforebegin', `<div class="dt-last">${L('Last EMI', 'आख़िरी EMI')}: ${lastEmi(l)}</div>`);
    });
  };
  new MutationObserver(stamp).observe(grid, { childList: true });
  document.addEventListener('DOMContentLoaded', stamp);

  function sheet(title, html) {
    const back = document.createElement('div'); back.className = 'dt-back';
    back.innerHTML = `<div class="dt-box"><div class="dt-head"><h3>${title}</h3><button type="button" aria-label="${L('Close', 'बंद करें')}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>${html}</div>`;
    back.onclick = (e) => { if (e.target === back || e.target.closest('.dt-head button')) back.remove(); };
    document.body.append(back);
  }

  function card(state, id) {
    const c = window.KhataStore.computeCardStats(state).find((x) => String(x.id) === id);
    if (!c) return;
    const day = Number(c.dueDay) || 25;
    const list = state.transactions.filter((t) => String(t.accountLast4) === String(c.last4) && /card/i.test(`${t.mode} ${t.type}`.replace('_', ' ').replace('cc ', 'card ')))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const month = new Date().toISOString().slice(0, 7);
    const spent = list.filter((t) => t.type === 'expense' && String(t.date).startsWith(month)).reduce((a, t) => a + Number(t.amount || 0), 0);
    sheet(esc(c.name), row(L('Bank', 'बैंक'), esc(c.bank)) + row(L('Card number', 'कार्ड नंबर'), `•••• ${esc(c.last4)}`)
      + row(L('Current due', 'मौजूदा देय'), inr(c.outstanding)) + row(L('Credit limit', 'क्रेडिट सीमा'), inr(c.limit))
      + row(L('Available limit', 'उपलब्ध सीमा'), inr(Math.max(0, c.limit - c.outstanding))) + row(L('Limit used', 'सीमा इस्तेमाल'), `${c.utilization}%`)
      + row(L('Next due date', 'अगली देय तारीख'), nextDue(day)) + row(L('Spent this month', 'इस महीने खर्च'), inr(spent))
      + `<h4>${L('Transactions', 'लेन-देन')}</h4>`
      + (list.length ? list.slice(0, 30).map((t) => row(`${esc(t.merchant)}<small>${esc(t.date)}</small>`, `${t.type === 'expense' ? '-' : '+'}${inr(t.amount)}`)).join('')
        : `<p class="helper-note">${L('No entries for this card yet.', 'इस कार्ड की अभी कोई एंट्री नहीं।')}</p>`));
  }

  function loan(state, id) {
    const l = (state.loans || []).find((x) => String(x.id) === id);
    if (!l) return;
    const r = Number(l.interestRate) / 1200, n = Number(l.tenureMonths), p = Number(l.principal), paid = Number(l.paidEmis) || 0;
    const emi = Number(l.emiAmount) || (r ? p * r / (1 - (1 + r) ** -n) : p / n);
    let bal = p, total = 0; const plan = [];
    for (let i = 1; i <= n && bal > 0.5; i++) {
      const int = bal * r, pr = i === n ? bal : Math.min(bal, emi - int);
      bal -= pr; total += int;
      plan.push({ i, int, pr, bal });
    }
    const left = paid ? (plan[paid - 1] ? plan[paid - 1].bal : 0) : p;
    const next = plan.slice(paid, paid + 24);
    const paidInt = plan.slice(0, paid).reduce((a, x) => a + x.int, 0), paidPr = plan.slice(0, paid).reduce((a, x) => a + x.pr, 0);
    const end = lastEmi(l);
    const tile = (cls, label, all, done) => `<div class="dt-tile ${cls}"><small>${label}</small><b>${inr(all)}</b><em>${L('Paid', 'चुकाया')} ${inr(done)}</em><em>${L('Left', 'बाकी')} ${inr(Math.max(0, all - done))}</em></div>`;
    const top = `<div class="dt-end"><span>${L('Last EMI date', 'आख़िरी EMI तारीख')}</span><strong>${end}</strong></div>
      <div class="dt-tiles">${tile('t1', L('Principal', 'मूलधन'), p, paidPr)}${tile('t2', L('Interest', 'ब्याज'), total, paidInt)}${tile('t3', L('Total payment', 'कुल भुगतान'), p + total, paidPr + paidInt)}</div>`;
    sheet(esc(l.name), top + row(L('Lender', 'ऋणदाता'), esc(l.lender)) + (l.accountLast4 ? row(L('Loan account', 'लोन खाता'), `•••• ${esc(l.accountLast4)}`) : '')
      + row(L('Loan amount', 'लोन राशि'), inr(p)) + row(L('Interest rate', 'ब्याज दर'), `${esc(l.interestRate)}%`)
      + row(L('Monthly EMI', 'मासिक EMI'), inr(emi)) + row(L('EMIs paid', 'चुकाई गई EMI'), `${paid} / ${n}`)
      + row(L('Balance left (estimate)', 'बाकी राशि (अनुमान)'), inr(left)) + (next.length ? row(L('Next due date', 'अगली देय तारीख'), nextDue(Number(l.dueDay) || 1)) : '')
      + (next.length ? `<h4>${L('Coming EMIs', 'आने वाली EMI')}</h4><table class="dt-table"><tr><th>#</th><th>${L('Principal', 'मूलधन')}</th><th>${L('Interest', 'ब्याज')}</th><th>${L('Balance', 'बाकी')}</th></tr>${next.map((x) => `<tr><td>${x.i}</td><td>${inr(x.pr)}</td><td>${inr(x.int)}</td><td>${inr(x.bal)}</td></tr>`).join('')}</table>` : ''));
  }

  const none = () => `<p class="helper-note">${L('Nothing here yet.', 'अभी कुछ नहीं है।')}</p>`;
  const txnRows = (list) => (list.length
    ? [...list].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 60).map((t) => row(`${esc(t.merchant)}<small>${esc(t.date)} · ${esc(t.mode)}</small>`, `${t.type === 'income' ? '+' : '-'}${inr(t.amount)}`)).join('')
    : none());
  const fields = (pairs) => pairs.filter(([, v]) => v !== undefined && v !== null && v !== '').map(([a, v]) => row(a, v)).join('');
  const cards = (s) => window.KhataStore.computeCardStats(s).map((c) => row(esc(c.name), inr(c.outstanding))).join('');
  const loans = (s) => (s.loans || []).map((l) => row(`${esc(l.name)}<small>EMI ${inr(l.emiAmount)}</small>`, inr(l.principal))).join('') || none();
  const funds = (s) => (s.investments || []).map((x) => row(`${esc(x.name)}<small>${esc(x.assetClass)}</small>`, inr(Number(x.quantity) * Number(x.currentPrice) || x.current || x.invested))).join('') || none();
  const goals = (s) => (s.goals || []).map((g) => row(esc(g.name), `${inr(g.saved)} / ${inr(g.target)}`)).join('') || none();
  const records = (s) => (s.records || []).map((r) => row(`${esc(r.name)}<small>${esc(r.type)} · ${esc(r.date)}</small>`, inr(r.amount))).join('') || none();
  const debitKey = (t) => `${t.bank || L('Debit card', 'डेबिट कार्ड')}|${t.accountLast4 || ''}`;
  const debits = (s) => s.transactions.filter((t) => t.mode === 'Debit Card');
  // The readable lines of any box, used when there is no richer record behind it.
  const lines = (el) => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), out = []; while (w.nextNode()) { const v = w.currentNode.nodeValue.trim(); if (v && !w.currentNode.parentElement.closest('button, select, input')) out.push(v); } return out; };
  const plain = (el) => { const [first, ...rest] = lines(el); if (first) sheet(esc(first), rest.map((v) => `<div class="smart-row"><span>${esc(v)}</span></div>`).join('')); };

  const OPEN = [
    ['#cardsGrid .cc-visual', (s, el) => { const b = el.querySelector('[data-del-card]'); if (b) card(s, b.dataset.delCard); }],
    ['#loansGrid .cc-visual', (s, el) => { const b = el.querySelector('[data-del-loan]'); if (b) loan(s, b.dataset.delLoan); }],
    ['#debitList .dc', (s, el) => sheet(esc(el.dataset.name), txnRows(debits(s).filter((t) => debitKey(t) === el.dataset.key)))],
    ['#goalsGrid .cc-visual', (s, el) => {
      const b = el.querySelector('[data-del-goal]'), g = b && s.goals.find((x) => String(x.id) === b.dataset.delGoal);
      if (g) sheet(esc(g.name), fields([[L('Target', 'लक्ष्य'), inr(g.target)], [L('Saved', 'बचत'), inr(g.saved)], [L('Left', 'बाकी'), inr(Math.max(0, g.target - g.saved))], [L('Target date', 'लक्ष्य तारीख'), esc(g.targetDate)]]));
    }],
    ['#invList .txn-item', (s, el) => {
      const b = el.querySelector('[data-edit-inv]'), x = b && s.investments.find((v) => String(v.id) === b.dataset.editInv);
      if (!x) return;
      const put = Number(x.quantity) * Number(x.avgPrice) || Number(x.invested) || 0, now = Number(x.quantity) * Number(x.currentPrice) || Number(x.current) || 0;
      sheet(esc(x.name), fields([[L('Asset class', 'एसेट वर्ग'), esc(x.assetClass)], [L('Platform', 'प्लेटफ़ॉर्म'), esc(x.platform)], [L('Quantity', 'मात्रा'), `${esc(x.quantity)} ${esc(x.unit)}`], [L('Buy price', 'खरीद भाव'), inr(x.avgPrice)], [L('Current price', 'मौजूदा भाव'), inr(x.currentPrice)], [L('Invested', 'निवेश'), inr(put)], [L('Current value', 'मौजूदा मूल्य'), inr(now)], [L('Gain or loss', 'लाभ या हानि'), `${now < put ? '-' : '+'}${inr(Math.abs(now - put))}`]]));
    }],
    ['#recentTxnList .txn-item, #allTxnList .txn-item', (s, el) => {
      const b = el.querySelector('[data-edit-id]'), x = b && s.transactions.find((v) => String(v.id) === b.dataset.editId);
      if (!x) return plain(el);
      sheet(esc(x.merchant), fields([[L('Amount', 'राशि'), inr(x.amount)], [L('Date', 'तारीख'), esc(x.date)], [L('Payment mode', 'भुगतान तरीका'), esc(x.mode)], [L('Category', 'श्रेणी'), esc(x.category)], [L('Bank', 'बैंक'), esc(x.bank)], [L('Account', 'खाता'), x.accountLast4 ? `•••• ${esc(x.accountLast4)}` : ''], [L('Reference', 'संदर्भ'), esc(x.ref)], [L('Note', 'टिप्पणी'), esc(x.note)]]));
    }],
    ['#bkList .smart-row', (s, el) => {
      const b = el.querySelector('[data-id]'), r = b && s.records.find((v) => String(v.id) === b.dataset.id);
      if (!r) return sheet(L('Finance book', 'वित्त बही'), records(s));
      sheet(esc(r.name), fields([[L('Type', 'प्रकार'), esc(r.type)], [L('Amount', 'राशि'), inr(r.amount)], [L('Due or maturity date', 'देय या परिपक्वता तारीख'), esc(r.date)]]));
    }],
    ['#catBudgetsBox .cat-budget-row', (s, el) => {
      const c = el.querySelector('[data-cb-cat]').dataset.cbCat, month = new Date().toISOString().slice(0, 7);
      sheet(esc(c), txnRows(s.transactions.filter((t) => t.type === 'expense' && t.category === c && String(t.date).startsWith(month))));
    }],
    ['#netWorthGrid .nw-box', (s, el) => {
      const i = [...el.parentElement.children].indexOf(el), title = lines(el)[0];
      const owe = cards(s) + loans(s);
      sheet(esc(title), i === 0 ? goals(s) : i === 1 ? funds(s) : i === 2 ? owe : `<h4>${L('Goals', 'लक्ष्य')}</h4>${goals(s)}<h4>${L('Investments', 'निवेश')}</h4>${funds(s)}<h4>${L('Cards and loans', 'कार्ड और लोन')}</h4>${owe}`);
    }],
    ['#periodReportBox tr', (s, el) => {
      if (el.querySelector('th')) return;
      const head = [...el.closest('table').querySelectorAll('th')].map((h) => h.textContent), cells = [...el.children].map((c) => c.textContent.trim());
      const key = (cells[0].match(/^\d{4}-\d{2}(-\d{2})?/) || [])[0];
      sheet(esc(cells[0]), cells.slice(1).map((v, i) => row(esc(head[i + 1]), esc(v))).join('') + (key ? `<h4>${L('Transactions', 'लेन-देन')}</h4>${txnRows(s.transactions.filter((t) => String(t.date).startsWith(key)))}` : ''));
    }],
    ['#view-loans .kpi-card', (s, el) => sheet(esc(lines(el)[0]), loans(s))],
    ['#view-wealth .kpi-card', (s, el) => sheet(esc(lines(el)[0]), funds(s))],
    ['#marketCard .of-item', (s, el) => {
      const a = el.closest('.of-group').querySelector('h4 a'), [first, ...rest] = lines(el);
      sheet(esc(first), rest.map((v) => `<div class="smart-row"><span>${esc(v)}</span></div>`).join('') + `<div class="smart-row"><a href="${esc(a.href)}" target="_blank" rel="noopener">${L('Open source page', 'स्रोत पेज खोलें')} ›</a></div>`);
    }],
    ['#upcomingDuesList .txn-item, #recurringList .txn-item, #chartAssetAlloc .donut-legend-row, .donut-legend-row, .mode-bar-row, .pillar-row, #view-dashboard .smart-row', (s, el) => plain(el)],
  ];
  document.addEventListener('click', (e) => {
    if (e.target.closest('button, a, input, select, textarea, label, summary, .dt-back')) return;
    for (const [selector, run] of OPEN) {
      const el = e.target.closest(selector);
      if (el) { run(window.KhataStore.loadState(), el); return; }
    }
  });

  // Debit cards seen in entries get their own list under the credit cards.
  function drawDebits(state) {
    let box = document.getElementById('debitList');
    if (!box) { box = document.createElement('div'); box.id = 'debitList'; box.className = 'kpi-card'; document.getElementById('cardsGrid').after(box); }
    const seen = {};
    debits(state).forEach((t) => { (seen[debitKey(t)] || (seen[debitKey(t)] = [])).push(t); });
    box.innerHTML = `<h3 class="card-title">${L('Debit cards', 'डेबिट कार्ड')}</h3>` + (Object.entries(seen).map(([k, list]) => {
      const [bank, last4] = k.split('|'), name = `${bank}${last4 ? ` •••• ${last4}` : ''}`;
      return `<div class="smart-row dc" data-key="${esc(k)}" data-name="${esc(name)}"><span>${esc(name)}<small>${L(`${list.length} entries`, `${list.length} एंट्री`)}</small></span><strong>${inr(list.reduce((a, t) => a + (t.type === 'expense' ? Number(t.amount) : 0), 0))} ›</strong></div>`;
    }).join('') || `<p class="helper-note">${L('Debit card entries appear here.', 'डेबिट कार्ड की एंट्री यहाँ दिखेंगी।')}</p>`);
  }
  document.addEventListener('DOMContentLoaded', () => {
    const base = window.khataExtras;
    window.khataExtras = (state) => { base(state); drawDebits(state); };
    if (window.khataRender) window.khataRender();
  });
})();
