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
    sheet(esc(l.name), row(L('Lender', 'ऋणदाता'), esc(l.lender)) + (l.accountLast4 ? row(L('Loan account', 'लोन खाता'), `•••• ${esc(l.accountLast4)}`) : '')
      + row(L('Loan amount', 'लोन राशि'), inr(p)) + row(L('Interest rate', 'ब्याज दर'), `${esc(l.interestRate)}%`)
      + row(L('Monthly EMI', 'मासिक EMI'), inr(emi)) + row(L('EMIs paid', 'चुकाई गई EMI'), `${paid} / ${n}`)
      + row(L('Balance left (estimate)', 'बाकी राशि (अनुमान)'), inr(left)) + row(L('Total interest', 'कुल ब्याज'), inr(total))
      + row(L('Total you pay', 'कुल भुगतान'), inr(p + total)) + (next.length ? row(L('Next due date', 'अगली देय तारीख'), nextDue(Number(l.dueDay) || 1)) : '')
      + (next.length ? `<h4>${L('Coming EMIs', 'आने वाली EMI')}</h4><table class="dt-table"><tr><th>#</th><th>${L('Principal', 'मूलधन')}</th><th>${L('Interest', 'ब्याज')}</th><th>${L('Balance', 'बाकी')}</th></tr>${next.map((x) => `<tr><td>${x.i}</td><td>${inr(x.pr)}</td><td>${inr(x.int)}</td><td>${inr(x.bal)}</td></tr>`).join('')}</table>` : ''));
  }

  document.addEventListener('click', (e) => {
    const box = e.target.closest('#cardsGrid .cc-visual, #loansGrid .cc-visual');
    if (!box || e.target.closest('button')) return;
    const c = box.querySelector('[data-del-card]'), l = box.querySelector('[data-del-loan]');
    const state = window.KhataStore.loadState();
    if (c) card(state, c.dataset.delCard); else if (l) loan(state, l.dataset.delLoan);
  });
})();
