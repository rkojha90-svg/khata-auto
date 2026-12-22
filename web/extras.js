/* In-app update card, smart insights, app lock switch and report View / Print / Download. */
(() => {
  const $ = (id) => document.getElementById(id);
  const N = window.Native;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const inr = (n) => '₹' + Math.round(n).toLocaleString('en-IN');

  window.khataExtras = (state) => {
    let box = $('smartCard');
    if (!box) {
      box = document.createElement('div'); box.id = 'smartCard'; box.className = 'kpi-card smart';
      $('view-dashboard').querySelector('.quick-row').after(box);
    }
    const now = new Date(), day = now.getDate(), days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const cur = key(now), prev = key(new Date(now.getFullYear(), now.getMonth() - 1, 1));
    const exp = state.transactions.filter((t) => t.type === 'expense');
    const mine = exp.filter((t) => String(t.date).startsWith(cur));
    if (!mine.length) { box.style.display = 'none'; return; }
    box.style.display = '';
    const sum = (l) => l.reduce((a, t) => a + Number(t.amount || 0), 0);
    const spent = sum(mine), before = sum(exp.filter((t) => String(t.date).startsWith(prev) && Number(String(t.date).slice(8, 10)) <= day));
    const cats = {}; mine.forEach((t) => { cats[t.category] = (cats[t.category] || 0) + Number(t.amount || 0); });
    const top = Object.entries(cats).sort((a, b) => b[1] - a[1])[0];
    const big = mine.reduce((a, t) => (Number(t.amount) > Number(a.amount) ? t : a));
    const left = (Number(state.monthlyBudget) || 45000) - spent;
    const rows = [
      ['Month-end forecast', inr((spent / day) * days)],
      ['Safe to spend per day', left > 0 ? inr(left / (days - day + 1)) : 'Budget crossed'],
      ['Against last month, same days', before ? `${spent >= before ? '+' : ''}${Math.round(((spent - before) / before) * 100)}%` : 'No data yet'],
      ['Top category', `${top[0]} (${inr(top[1])})`],
      ['Biggest expense', `${big.merchant} (${inr(big.amount)})`],
    ];
    box.innerHTML = '<h3 class="card-title">💡 Smart insights</h3>' + rows.map(([a, b]) => `<div class="smart-row"><span>${a}</span><strong class="txn-amt">${esc(b)}</strong></div>`).join('');
  };

  // Report actions, icons only
  const old = $('btnPrintReport');
  const bar = document.createElement('span');
  bar.className = 'pdf-icons';
  bar.innerHTML = '<button class="icon-plain" id="pdfView" title="View" aria-label="View">👁</button><button class="icon-plain" id="btnPrintReport" title="Print" aria-label="Print">🖨</button><button class="icon-plain" id="pdfSave" title="Download PDF" aria-label="Download PDF">⬇</button>';
  old.replaceWith(bar);
  $('btnPrintReport').onclick = $('pdfSave').onclick = () => window.print();
  $('pdfView').onclick = () => {
    const o = document.createElement('div');
    o.className = 'pdf-view';
    const copy = $('view-reports').cloneNode(true);
    copy.querySelectorAll('[id]').forEach((e) => e.removeAttribute('id'));
    copy.querySelectorAll('button, input, select, .pdf-icons').forEach((e) => e.remove());
    copy.classList.add('active');
    const close = document.createElement('button');
    close.className = 'icon-plain pdf-close'; close.textContent = '✕'; close.onclick = () => o.remove();
    o.append(close, copy); document.body.append(o);
  };

  if (!N || !N.updateState) return;
  const up = document.createElement('div');
  up.id = 'updateCard'; up.className = 'update-card'; up.style.display = 'none';
  document.querySelector('main.content').prepend(up);
  window.onUpdate = (u) => {
    const ver = $('natVersion');
    if (ver) ver.textContent = `Version ${u.current}` + (u.state === 'latest' ? ' (latest)' : u.state === 'error' ? ' (check failed)' : '');
    const show = u.state === 'available' || u.state === 'downloading' || u.state === 'ready';
    up.style.display = show ? '' : 'none';
    if (!show) return;
    up.innerHTML = u.state === 'downloading'
      ? `<strong>Downloading update ${u.pct}%</strong><div class="up-bar"><i style="width:${u.pct}%"></i></div>`
      : `<strong>Version ${esc(u.version)} is available</strong><button class="btn btn-primary" id="upNow">⬇ ${u.state === 'ready' ? 'Install' : 'Update now'}</button><a href="https://github.com/rkojha90-svg/khata-auto/releases/latest/download/KhataAuto-latest.apk">Not installing? Download in browser (no need to uninstall)</a>`;
    if ($('upNow')) $('upNow').onclick = () => N.installUpdate();
  };

  const panel = document.querySelector('.native-panel');
  if (panel) {
    panel.insertAdjacentHTML('beforeend', '<label class="smart-row"><span>🔒 App lock (phone PIN or fingerprint)</span><input type="checkbox" id="natLock"></label><p class="helper-note" id="natVersion"></p>');
    $('natLock').checked = N.lockOn();
    $('natLock').onchange = (e) => N.setLock(e.target.checked);
    window.syncLock = () => { $('natLock').checked = N.lockOn(); };
  }
  window.onUpdate(JSON.parse(N.updateState()));
})();

/* Quick actions on the dashboard, and one tap to remove demo entries. */
(() => {
  const $ = (id) => document.getElementById(id);
  const N = window.Native;
  const row = document.createElement('div');
  row.className = 'quick-row';
  const actions = [
    ...(N ? [['⚡', 'Scan SMS', () => N.scanSms()]] : []),
    ['✎', 'Add entry', () => $('btnQuickAdd').click()],
    ['📋', 'Import', () => document.querySelector('.bnav-btn[data-view=import]').click()],
    ['📈', 'Reports', () => document.querySelector('.bnav-btn[data-view=reports]').click()],
  ];
  actions.forEach(([ico, label, run]) => {
    const b = document.createElement('button');
    b.className = 'quick'; b.innerHTML = `<span>${ico}</span>${label}`; b.onclick = run;
    row.append(b);
  });
  $('dueBannerSlot').parentNode.querySelector('.kpi-grid').after(row);
})();
