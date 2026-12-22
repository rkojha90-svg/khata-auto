/* Finance book: insurance, deposits, money lent or borrowed, and bills. */
(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const inr = (n) => '₹' + Math.round(n).toLocaleString('en-IN');
  const TYPES = ['Insurance', 'FD / RD', 'Money lent', 'Money borrowed', 'Bill / Rent'];
  const view = $('view-book');
  view.innerHTML = `<div class="kpi-card book-form">
      <h3 class="card-title">Add record</h3>
      <select class="input" id="bkType">${TYPES.map((t) => `<option>${t}</option>`).join('')}</select>
      <input class="input" id="bkName" placeholder="Name (LIC policy, SBI FD, Ravi, Electricity)" />
      <input class="input" id="bkAmount" type="number" inputmode="decimal" placeholder="Amount" />
      <label class="helper-note">Due or maturity date<input class="input" id="bkDate" type="date" /></label>
      <button class="btn btn-primary" id="bkAdd">Save</button>
    </div><div id="bkList"></div>`;

  const base = window.khataExtras;
  window.khataExtras = (state) => {
    base(state);
    if (view.classList.contains('active')) $('topbarTitle').textContent = 'Finance book';
    const list = state.records || (state.records = []);
    const save = () => { window.KhataStore.saveState(state); window.khataRender(); };
    $('bkAdd').onclick = () => {
      const name = $('bkName').value.trim(), amount = Number($('bkAmount').value);
      if (!name || !(amount > 0)) { alert('Enter a name and an amount.'); return; }
      list.push({ id: Date.now(), type: $('bkType').value, name, amount, date: $('bkDate').value });
      $('bkName').value = $('bkAmount').value = $('bkDate').value = '';
      save();
    };
    const soon = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
    $('bkList').innerHTML = TYPES.map((type) => {
      const rows = list.filter((r) => r.type === type).sort((a, b) => String(a.date).localeCompare(String(b.date)));
      if (!rows.length) return '';
      return `<div class="kpi-card book-form"><div class="smart-row"><strong>${type}</strong><strong class="txn-amt">${inr(rows.reduce((a, r) => a + r.amount, 0))}</strong></div>` +
        rows.map((r) => `<div class="smart-row"><span>${esc(r.name)}<br><small class="${r.date && r.date <= soon ? 'due' : ''}">${esc(r.date || 'No date')}</small></span><span><strong class="txn-amt">${inr(r.amount)}</strong><button class="icon-plain" data-id="${r.id}" aria-label="Delete">🗑</button></span></div>`).join('') + '</div>';
    }).join('');
    $('bkList').querySelectorAll('[data-id]').forEach((b) => {
      b.onclick = () => {
        if (!confirm('Delete this record?')) return;
        list.splice(list.findIndex((r) => String(r.id) === b.dataset.id), 1);
        save();
      };
    });
  };

  const panel = document.querySelector('.native-panel');
  if (panel && window.Native.scanYear) {
    const b = document.createElement('button');
    b.className = 'btn btn-primary'; b.textContent = '📅 Scan last 1 year';
    b.onclick = () => window.Native.scanYear();
    $('natScan').after(b);
  }
  window.khataRender && window.khataRender();
})();
