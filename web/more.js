/* Search everything, phone reminders for dues, and a backup nudge. */
(() => {
  const $ = (id) => document.getElementById(id);
  let hi = false;
  try { hi = localStorage.getItem('khata_ui_lang') === 'hi'; } catch (e) {}
  const L = (en, h) => (hi ? h : en);
  const N = window.Native || {};
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const inr = (n) => '₹' + Math.round(n || 0).toLocaleString('en-IN');
  const ico = (d) => `<svg viewBox="0 0 24 24" class="gd-ico"><path d="${d}"/></svg>`;
  const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

  // Two days before and on the due day, 9 am, for the next three months.
  function reminders(state) {
    const out = [], now = Date.now(), today = new Date();
    const dues = window.KhataStore.getUpcomingDues({ ...state, cards: (state.cards || []).filter((x) => !x.demo), loans: (state.loans || []).filter((x) => !x.demo), transactions: state.transactions.filter((x) => !x.demo) });
    for (let m = 0; m < 3; m++) {
      dues.forEach((d) => {
        const last = new Date(today.getFullYear(), today.getMonth() + m + 1, 0).getDate();
        [2, 0].forEach((before) => {
          const at = new Date(today.getFullYear(), today.getMonth() + m, Math.min(d.dueDay, last) - before, 9).getTime();
          if (at > now) out.push({ at, title: before ? L('Due in 2 days', '2 दिन में देय') : L('Due today', 'आज देय'), text: `${d.title}: ${inr(d.amount)}` });
        });
      });
    }
    return out.sort((a, b) => a.at - b.at).slice(0, 60);
  }

  function tools(state) {
    let box = $('toolCard');
    if (!box) { box = document.createElement('div'); box.id = 'toolCard'; box.className = 'kpi-card'; $('view-dashboard').append(box); }
    const on = get('khata_remind') === '1';
    if (N.setReminders) N.setReminders(JSON.stringify(on ? reminders(state) : []));
    const last = Number(get('khata_backup')) || 0;
    const days = last ? Math.floor((Date.now() - last) / 864e5) : null;
    box.innerHTML = (N.setReminders ? `<label class="sh-row"><span>${ico('M6 9a6 6 0 0 1 12 0c0 7 3 7 3 8H3c0-1 3-1 3-8M10 21h4')}${L('Remind me before bills and EMIs', 'बिल और EMI से पहले याद दिलाएँ')}</span><input type="checkbox" id="rmOn" ${on ? 'checked' : ''}></label>` : '')
      + `<div class="sh-row"><span>${ico('M12 3v12M7 10l5 5 5-5M4 21h16')}${days === null ? L('No backup yet', 'अभी बैकअप नहीं') : L(`Last backup: ${days} days ago`, `पिछला बैकअप: ${days} दिन पहले`)}${days === null || days > 7 ? `<small class="sh-bad">${L('Removing the app erases data. Back it up.', 'ऐप हटाने पर डेटा मिट जाता है। बैकअप लें।')}</small>` : ''}</span><button type="button" class="btn btn-sm" id="bkNow">${L('Back up', 'बैकअप लें')}</button></div>`;
    if ($('rmOn')) {
      $('rmOn').onchange = (e) => {
        put('khata_remind', e.target.checked ? '1' : '0');
        if (e.target.checked && N.askNotify) N.askNotify();
        window.khataRender();
      };
    }
    $('bkNow').onclick = () => {
      window.KhataStore.downloadFile('khataauto-backup.json', JSON.stringify(state, null, 2), 'application/json');
      put('khata_backup', String(Date.now()));
      window.khataRender();
    };
  }

  function search() {
    const state = window.KhataStore.loadState();
    const back = document.createElement('div'); back.className = 'dt-back sr';
    back.innerHTML = `<div class="dt-box"><div class="dt-head"><input class="input" id="srText" type="search" placeholder="${L('Search name, bank, amount', 'नाम, बैंक, राशि खोजें')}"><button type="button" aria-label="${L('Close', 'बंद करें')}">${ico('M6 6l12 12M18 6L6 18')}</button></div><div id="srOut"></div></div>`;
    back.onclick = (e) => { if (e.target === back || e.target.closest('.dt-head button')) back.remove(); };
    document.body.append(back);
    const items = [
      ...state.transactions.map((t) => [L('Entry', 'एंट्री'), t.merchant, t.amount, [t.date, t.mode, t.category, t.bank]]),
      ...(state.cards || []).map((c) => [L('Card', 'कार्ड'), c.name, c.limit, [c.bank, c.last4]]),
      ...(state.loans || []).map((l) => [L('Loan', 'लोन'), l.name, l.principal, [l.lender, `${l.interestRate}%`, `EMI ${inr(l.emiAmount)}`]]),
      ...(state.investments || []).map((x) => [L('Investment', 'निवेश'), x.name, x.current || x.invested, [x.assetClass, x.platform]]),
      ...(state.goals || []).map((g) => [L('Goal', 'लक्ष्य'), g.name, g.target, [g.targetDate]]),
      ...(state.records || []).map((r) => [L('Record', 'रिकॉर्ड'), r.name, r.amount, [r.type, r.date]]),
    ];
    $('srText').oninput = () => {
      const q = $('srText').value.trim().toLowerCase();
      const hits = q ? items.filter(([kind, name, amount, more]) => [kind, name, amount, ...more].join(' ').toLowerCase().includes(q)).slice(0, 40) : [];
      $('srOut').innerHTML = hits.map(([kind, name, amount, more]) => `<details class="sr-hit"><summary><span>${esc(name)}<small>${kind}</small></span><strong>${inr(amount)}</strong></summary><p>${more.filter(Boolean).map(esc).join(' · ')}</p></details>`).join('')
        || (q ? `<p class="helper-note">${L('Nothing found.', 'कुछ नहीं मिला।')}</p>` : '');
    };
    $('srText').focus();
  }
  // Home search bar with camera (read a bill) and microphone (speak the search).
  const searchFor = (q) => {
    document.querySelector('.dt-back.sr')?.remove();
    search();
    if (q) { $('srText').value = q; $('srText').oninput(); $('srText').blur(); }
  };
  function billEntry(text) {
    const lines = String(text).split('\n').map((l) => l.trim()).filter(Boolean);
    const nums = (l) => (l.replace(/(\d),(?=\d)/g, '$1').match(/\d+(\.\d{1,2})?/g) || []).map(Number).filter((n) => n > 0 && n < 1e7);
    const totals = lines.flatMap((l, i) => (/total|payable|amount|net amt/i.test(l) && !/sub\s*total|qty|items/i.test(l)
      ? (nums(l).length ? nums(l) : nums(lines[i + 1] || '')) : []));
    const money = lines.flatMap((l) => (/₹|rs\.?\s*\d|\d\.\d{2}\b/i.test(l) ? nums(l) : []));
    const amount = Math.max(0, ...(totals.length ? totals : money));
    const shop = (lines.find((l) => /[A-Za-z]{3}/.test(l) && !/invoice|receipt|bill|gst/i.test(l)) || '').replace(/[^A-Za-z .&]/g, '').trim().slice(0, 30);
    return amount ? `${shop || L('Bill', 'बिल')} ${amount}` : '';
  }
  window.onBillText = (text) => {
    const line = billEntry(text), box = document.getElementById('cashText');
    if (!line || !box) { alert(L('No amount found on the bill. Take a clearer photo.', 'बिल पर रकम नहीं मिली। साफ़ फ़ोटो लें।')); return; }
    document.querySelector('[data-view="dashboard"]').click();
    box.value = line;
    box.scrollIntoView({ block: 'center' });
    alert(L('Check the name and amount, then press Add.', 'नाम और रकम जाँचकर जोड़ें दबाएँ।'));
  };
  window.onVoiceText = searchFor;
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  function mic() {
    if (window.Native && window.Native.listen) { window.Native.listen(hi); return; }
    const r = new Speech();
    r.lang = hi ? 'hi-IN' : 'en-IN';
    r.onresult = (e) => searchFor(e.results[0][0].transcript);
    r.onerror = () => alert(L('Could not hear you.', 'आवाज़ सुनाई नहीं दी।'));
    r.start();
  }
  document.addEventListener('DOMContentLoaded', () => {
    const view = document.getElementById('view-dashboard');
    if (!view) return;
    const bar = document.createElement('div');
    bar.className = 'find-bar';
    bar.innerHTML = `<button type="button" class="find-text">${ico('M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5')}<span>${L('Search', 'खोजें')}</span></button>`
      + (window.Native && window.Native.scanBill ? `<button type="button" class="find-cam" aria-label="${L('Scan a bill', 'बिल स्कैन करें')}">${ico('M4 8h3l2-3h6l2 3h3v11H4zM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6z')}</button>` : '')
      + ((window.Native && window.Native.listen) || Speech ? `<button type="button" class="find-mic" aria-label="${L('Speak', 'बोलें')}">${ico('M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3')}</button>` : '');
    bar.querySelector('.find-text').onclick = () => searchFor('');
    bar.querySelector('.find-cam')?.addEventListener('click', () => window.Native.scanBill(hi));
    bar.querySelector('.find-mic')?.addEventListener('click', mic);
    const greet = view.querySelector('.greet');
    if (greet) greet.after(bar); else view.prepend(bar);
  });
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'sr-btn'; button.setAttribute('aria-label', L('Search', 'खोजें'));
  button.innerHTML = '<svg viewBox="0 0 24 24"><path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5"/></svg>';
  button.onclick = search;
  document.querySelector('.topbar-actions').prepend(button);

  document.addEventListener('DOMContentLoaded', () => {
    const base = window.khataExtras;
    window.khataExtras = (state) => { base(state); tools(state); };
    if (window.khataRender) window.khataRender();
  });
})();

// Phone status and navigation bars follow the app theme.
(() => {
  if (!window.Native || !window.Native.setBars) return;
  let last = null;
  const paint = () => { const dark = !document.body.classList.contains('light'); if (dark !== last) { last = dark; window.Native.setBars(dark); } };
  new MutationObserver(paint).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('DOMContentLoaded', paint);
})();

// Cash has no digital trail: type it (or use the keyboard mic) in one line.
(() => {
  let hi = false;
  try { hi = localStorage.getItem('khata_ui_lang') === 'hi'; } catch (e) {}
  const L = (en, h) => (hi ? h : en);
  const inr = (n) => '₹' + Math.round(n || 0).toLocaleString('en-IN');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const INCOME = /(received|got|salary|income|mila|mile|aaya|aaye|मिल|आया|आए|आमदनी|कमाई|वेतन)/i;
  const FILLER = /(^|\s)(rs\.?|inr|rupees?|rupaye|mila|mile|received|got|aaya|aaye|मिला|मिले|आया|आए|cash|kharch|diye|diya|paid|spent|ko|me|mein|का|के|की|में|को|रुपये|रुपए|रुपया|खर्च|दिए|दिया|कैश|नकद)(?=\s|$)/gi;
  function parse(line) {
    const text = line.replace(/[०-९]/g, (d) => '०१२३४५६७८९'.indexOf(d)).replace(/₹/g, ' ').replace(/(\d),(?=\d)/g, '$1');
    const nums = text.match(/\d+(\.\d+)?/g);
    if (!nums || nums.length !== 1 || !(Number(nums[0]) > 0)) return null;
    const type = INCOME.test(text) ? 'income' : 'expense';
    const name = text.replace(nums[0], ' ').replace(FILLER, ' ').replace(/\s+/g, ' ').trim() || L('Cash', 'नकद');
    return { type, amount: Number(nums[0]), merchant: name.slice(0, 40), category: window.KhataParser.detectCategory(line, name, type) };
  }

  function draw(state) {
    let box = document.getElementById('cashCard');
    if (!box) {
      box = document.createElement('div'); box.id = 'cashCard'; box.className = 'kpi-card';
      (document.getElementById('tapCard') || document.querySelector('#view-dashboard .kpi-grid')).before(box);
      box.innerHTML = `<h3 class="card-title"><svg viewBox="0 0 24 24" class="gd-ico"><path d="M3 6h18v12H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"/></svg>${L('Cash entry', 'कैश एंट्री')}</h3>
        <div class="cash-row"><input class="input" id="cashText" placeholder="${L('Vegetables 120', 'सब्ज़ी 120')}" autocomplete="off"><button type="button" class="btn btn-primary btn-sm" id="cashAdd">${L('Add', 'जोड़ें')}</button></div>
        <p class="helper-note" id="cashNote"></p>`;
      const add = () => {
        const input = document.getElementById('cashText'), x = parse(input.value);
        if (!x) { alert(L('Write what it was for and one amount, like: vegetables 120', 'किस चीज़ का और एक रकम लिखें, जैसे: सब्ज़ी 120')); return; }
        const s = window.khataState;
        s.transactions.unshift(Object.assign(x, { id: 'cash_' + Date.now(), date: today(), mode: 'Cash', source: 'manual', createdAt: new Date().toISOString() }));
        input.value = '';
        window.KhataStore.saveState(s); window.khataRender();
      };
      document.getElementById('cashAdd').onclick = add;
      document.getElementById('cashText').onkeydown = (e) => { if (e.key === 'Enter') add(); };
    }
    const since = state.transactions.filter((t) => t.mode === 'Cash' && !t.demo).map((t) => t.date).sort()[0];
    let hand = 0;
    state.transactions.filter((t) => since && t.date >= since).forEach((t) => {
      if (t.mode === 'ATM Cash' || (t.mode === 'Cash' && t.type === 'income')) hand += Number(t.amount);
      else if (t.mode === 'Cash' && t.type === 'expense') hand -= Number(t.amount);
    });
    document.getElementById('cashNote').textContent = since && hand >= 0
      ? L(`Cash in hand (from entries): ${inr(hand)}`, `हाथ में कैश (एंट्री के हिसाब से): ${inr(hand)}`)
      : L('Type or speak with the keyboard mic. ATM cash is then not counted twice.', 'लिखें या कीबोर्ड के माइक से बोलें। फिर ATM का कैश दो बार नहीं गिना जाएगा।');
  }
  document.addEventListener('DOMContentLoaded', () => {
    const base = window.khataExtras;
    window.khataExtras = (state) => { window.khataState = state; base(state); draw(state); };
    if (window.khataRender) window.khataRender();
  });
})();

// Greeting at the top of Home.
document.addEventListener('DOMContentLoaded', () => {
  const view = document.getElementById('view-dashboard');
  if (!view) return;
  let hi = false;
  try { hi = localStorage.getItem('khata_ui_lang') === 'hi'; } catch (e) {}
  const d = new Date(), h = d.getHours();
  const part = h < 12 ? 0 : h < 17 ? 1 : 2;
  const box = document.createElement('div');
  box.className = 'greet';
  box.innerHTML = '<strong></strong><span></span>';
  box.firstChild.textContent = (hi ? ['सुप्रभात', 'नमस्कार', 'शुभ संध्या'] : ['Good morning', 'Good afternoon', 'Good evening'])[part];
  box.lastChild.textContent = d.toLocaleDateString(hi ? 'hi-IN' : 'en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  view.prepend(box);
});

// Amounts on Home count up to their new value.
document.addEventListener('DOMContentLoaded', () => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const shown = {};
  const base = window.khataExtras;
  window.khataExtras = (state) => {
    base(state);
    ['kpiIncome', 'kpiExpense', 'kpiBalance', 'kpiCardDue'].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      const final = el.textContent, to = Number(final.replace(/[^\d.-]/g, '')), from = shown[id] || 0;
      shown[id] = to;
      el.dataset.final = final;
      if (!Number.isFinite(to) || to === from) return;
      const start = performance.now();
      const step = (now) => {
        if (el.dataset.final !== final) return; // a newer value has arrived
        const p = Math.min(1, (now - start) / 450);
        el.textContent = p < 1 ? '₹' + Math.round(from + (to - from) * (1 - (1 - p) ** 3)).toLocaleString('en-IN') : final;
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  };
  if (window.khataRender) window.khataRender();
});
