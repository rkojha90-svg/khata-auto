/* Phone navigation (three-line drawer, three-dot menu), spending calendar and month summary sharing. */
(() => {
  const $ = (id) => document.getElementById(id);
  const go = (v) => document.querySelector(`.bnav-btn[data-view=${v}]`).click();
  const el = (tag, cls, html) => { const e = document.createElement(tag); e.className = cls; if (html) e.innerHTML = html; return e; };

  function sheet(cls, title, items) {
    const back = el('div', 'sheet-back');
    const box = el('div', `sheet ${cls}`, `<h3>${title}</h3>`);
    items.forEach(([ico, label, run]) => {
      const b = el('button', 'sheet-item', `<span>${ico}</span>${label}`);
      b.onclick = () => { back.remove(); run(); };
      box.append(b);
    });
    if (cls === 'bottom') {
      const row = el('label', 'sheet-item sheet-month', '<span>📅</span>'), sel = $('monthFilter').cloneNode(true);
      sel.removeAttribute('id'); sel.value = $('monthFilter').value;
      sel.onchange = () => { $('monthFilter').value = sel.value; $('monthFilter').dispatchEvent(new Event('change')); back.remove(); };
      row.append(sel); box.querySelector('h3').after(row);
    }
    back.onclick = (e) => { if (e.target === back) back.remove(); };
    back.append(box); document.body.append(back);
  }

  const burger = el('button', 'icon-plain menu-btn', '<i></i><i></i><i></i>');
  burger.setAttribute('aria-label', 'Menu');
  burger.onclick = () => sheet('left', 'KhataAuto', [
    ['🏠', 'Home', () => go('dashboard')], ['💳', 'Cards', () => go('cards')],
    ['🏦', 'Loans / EMI', () => go('loans')], ['💎', 'Investments', () => go('wealth')],
    ['🔒', 'Safety', () => go('shield')], ['💡', 'Money guide', () => go('guide')], ['📒', 'Finance book', () => go('book')], ['📈', 'Reports', () => go('reports')],
  ]);
  document.querySelector('.topbar-left').prepend(burger);

  const more = el('button', 'bnav-btn more-btn', '<b></b><b></b><b></b>');
  more.setAttribute('aria-label', 'More');
  more.onclick = () => sheet('bottom', 'More', [
    ['<svg class="plus-ico" viewBox="0 0 24 24"><path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5"/></svg>', 'Search', () => document.querySelector('.sr-btn').click()],
    ['<svg class="plus-ico" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>', 'Add entry', () => $('btnQuickAdd').click()],
    ['🤖', 'Auto capture', () => go('android')], ['⚙', 'Settings', () => go('settings')],
    ['📋', 'Load sample data', () => window.loadSample()], ['🗑', 'Remove sample data', () => window.removeSample()],
    ['⚡', 'Demo SMS test', () => $('btnDemoSms').click()],
  ]);
  document.querySelector('.bottom-nav').append(more);

  // Capsule switches on top: light/dark and Hindi/English.
  const svg = (d) => `<svg viewBox="0 0 24 24"><path d="${d}"/></svg>`;
  const sun = svg('M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5');
  const moon = svg('M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z');
  const capsule = (label, left, right, onRight, run) => {
    const b = el('button', 'capsule' + (onRight ? ' on' : ''), `<i></i><span>${left}</span><span>${right}</span>`);
    b.type = 'button'; b.setAttribute('role', 'switch'); b.setAttribute('aria-label', label); b.setAttribute('aria-checked', onRight);
    b.onclick = run;
    return b;
  };
  let hindi = false;
  try { hindi = localStorage.getItem('khata_ui_lang') === 'hi'; } catch (e) {}
  const theme = capsule('Light / dark mode', sun, moon, !document.body.classList.contains('light'), () => $('btnTopTheme').click());
  const lang = capsule('Hindi / English', '<em>A</em>', '<em>अ</em>', hindi, () => window.toggleLang());
  const row = el('div', 'switch-row'); row.append(theme, lang);
  document.querySelector('.topbar-actions').prepend(row);
  new MutationObserver(() => {
    const dark = !document.body.classList.contains('light');
    theme.classList.toggle('on', dark); theme.setAttribute('aria-checked', dark);
  }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

  // Summary boxes open the page behind the number.
  const openType = (type) => {
    go('transactions');
    const f = $('filterType'); f.value = type; f.dispatchEvent(new Event('change'));
  };
  [['.kpi-card.income', () => openType('income')], ['.kpi-card.expense', () => openType('expense')],
    ['.kpi-card.balance', () => go('reports')], ['.kpi-card.cards', () => go('cards')]].forEach(([sel, run]) => {
    const c = document.querySelector(`#view-dashboard ${sel}`);
    if (!c) return;
    c.classList.add('tappable'); c.setAttribute('role', 'button'); c.tabIndex = 0; c.onclick = run;
  });
  [['loans', '#loansGrid'], ['wealth', '#invList']].forEach(([v, target]) => {
    document.querySelectorAll(`#view-${v} .kpi-card`).forEach((c) => {
      c.classList.add('tappable'); c.onclick = () => $(target.slice(1)).scrollIntoView({ behavior: 'smooth' });
    });
  });

  const inr = (n) => '₹' + Math.round(n).toLocaleString('en-IN');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const base = window.khataExtras;
  window.khataExtras = (state) => {
    base(state);
    let card = $('calCard');
    if (!card) { card = el('div', 'kpi-card cal'); card.id = 'calCard'; $('view-dashboard').append(card); }
    const now = new Date(), y = now.getFullYear(), m = now.getMonth();
    const key = `${y}-${String(m + 1).padStart(2, '0')}`;
    const month = state.transactions.filter((t) => String(t.date).startsWith(key));
    const byDay = {};
    month.filter((t) => t.type === 'expense').forEach((t) => { const d = Number(String(t.date).slice(8, 10)); byDay[d] = (byDay[d] || 0) + Number(t.amount || 0); });
    const max = Math.max(1, ...Object.values(byDay));
    const name = now.toLocaleString('en-IN', { month: 'long', year: 'numeric' });
    card.innerHTML = `<div class="cal-head"><h3 class="card-title">📅 ${name}</h3><button class="icon-plain" aria-label="Share summary" title="Share summary">⬆</button></div><div class="cal-grid"></div><div class="cal-day"></div>`;
    const grid = card.querySelector('.cal-grid');
    ['S', 'M', 'T', 'W', 'T', 'F', 'S'].forEach((d) => grid.append(el('small', '', d)));
    for (let i = 0; i < new Date(y, m, 1).getDay(); i++) grid.append(el('span', ''));
    for (let d = 1; d <= new Date(y, m + 1, 0).getDate(); d++) {
      const b = el('button', d === now.getDate() ? 'today' : '', String(d));
      if (byDay[d]) b.style.background = `rgba(13,148,136,${0.18 + 0.5 * (byDay[d] / max)})`;
      b.onclick = () => {
        const list = month.filter((t) => Number(String(t.date).slice(8, 10)) === d);
        card.querySelector('.cal-day').innerHTML = list.length
          ? list.map((t) => `<div class="smart-row"><span>${esc(t.merchant)}</span><strong class="txn-amt">${t.type === 'income' ? '+' : '-'}${inr(t.amount)}</strong></div>`).join('')
          : '<p class="helper-note">No entries on this day.</p>';
      };
      grid.append(b);
    }
    card.querySelector('.card-title').onclick = () => card.classList.toggle('open');
    card.querySelector('.cal-head button').onclick = () => {
      const sum = (type) => month.filter((t) => t.type === type).reduce((a, t) => a + Number(t.amount || 0), 0);
      const text = `KhataAuto summary, ${name}\nIncome: ${inr(sum('income'))}\nExpense: ${inr(sum('expense'))}\nEntries: ${month.length}`;
      if (window.Native && window.Native.shareText) window.Native.shareText(text);
      else if (navigator.share) navigator.share({ text }).catch(() => {});
      else if (navigator.clipboard) navigator.clipboard.writeText(text).catch(() => alert(text));
    };
  };
  window.khataRender && window.khataRender();
})();
