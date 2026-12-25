/* Personal touches: the owner's name on the greeting, and a passbook-style day book with a note per day. */
document.addEventListener('DOMContentLoaded', () => {
  const view = document.getElementById('view-dashboard');
  if (!view) return;
  const get = (k) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  const put = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) {} };
  const hi = get('khata_ui_lang') === 'hi';
  const svg = (d) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;

  const title = view.querySelector('.greet strong');
  if (title) {
    const base = title.textContent;
    const show = () => { const n = get('khata_name'); title.textContent = n ? `${base}, ${n}` : base; };
    const pen = document.createElement('button');
    pen.type = 'button'; pen.className = 'name-pen'; pen.title = hi ? 'आपका नाम' : 'Your name';
    pen.innerHTML = svg('M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4');
    pen.onclick = () => {
      const i = document.createElement('input');
      i.className = 'name-input'; i.maxLength = 20; i.value = get('khata_name'); i.placeholder = hi ? 'आपका नाम' : 'Your name';
      i.onkeydown = (e) => { if (e.key === 'Enter') i.blur(); };
      i.onblur = () => { put('khata_name', i.value.trim()); i.replaceWith(pen); show(); };
      pen.replaceWith(i); i.focus();
    };
    title.after(pen);
    show();
  }

  const card = document.createElement('div');
  card.className = 'card daybook';
  card.innerHTML = `<div class="db-head"><button type="button" data-d="-1">${svg('M15 5l-7 7 7 7')}</button><div><h3 class="card-title">Day book</h3><span class="db-date"></span></div><button type="button" data-d="1">${svg('M9 5l7 7-7 7')}</button></div>
    <div class="db-lines"></div><div class="db-total"></div><input class="db-note" maxlength="120" placeholder="Note for this day">`;
  const cash = document.getElementById('cashCard');
  if (cash) cash.before(card); else view.append(card);

  const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const inr = (n) => (n < 0 ? '-₹' : '₹') + Math.abs(Math.round(n)).toLocaleString('en-IN');
  const note = card.querySelector('.db-note');
  let back = 0, all = [], day = '';

  const draw = () => {
    const d = new Date(); d.setDate(d.getDate() - back); day = key(d);
    card.querySelector('.db-date').textContent = d.toLocaleDateString(hi ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
    card.querySelector('[data-d="1"]').disabled = back === 0;
    const mine = all.filter((t) => String(t.date).slice(0, 10) === day);
    let came = 0, went = 0;
    const lines = card.querySelector('.db-lines');
    lines.innerHTML = '';
    mine.forEach((t) => {
      const atm = window.khataAtmMove && window.khataAtmMove(t, all);
      const amt = Number(t.amount) || 0, isIn = t.type === 'income', isOut = t.type === 'expense' && !atm;
      if (isIn) came += amt;
      if (isOut) went += amt;
      const row = document.createElement('div');
      row.className = 'db-row';
      row.innerHTML = '<span></span><strong class="txn-amt"></strong>';
      row.firstChild.textContent = t.merchant || t.category || '';
      row.lastChild.textContent = (isIn ? '+' : isOut ? '-' : '') + inr(amt);
      row.lastChild.classList.add(isIn ? 'in' : isOut ? 'out' : 'move');
      lines.append(row);
    });
    if (!mine.length) lines.innerHTML = '<div class="db-row db-empty">No entries on this day.</div>';
    card.querySelector('.db-total').innerHTML = [['In', came], ['Out', went], ['Left', came - went]]
      .map(([k, v]) => `<div><span>${k}</span><strong class="txn-amt">${inr(v)}</strong></div>`).join('');
    if (document.activeElement !== note) note.value = get('khata_note_' + day);
  };

  card.querySelectorAll('[data-d]').forEach((b) => { b.onclick = () => { note.blur(); back = Math.max(0, back - Number(b.dataset.d)); draw(); }; });
  note.onchange = () => put('khata_note_' + day, note.value.trim());

  const base = window.khataExtras;
  window.khataExtras = (state) => { if (base) base(state); all = state.transactions || []; draw(); };
  if (window.khataRender) window.khataRender();
});
