/* Money guide: tax comparison, offer comparison, personal pointers and live finance news. */
(() => {
  const $ = (id) => document.getElementById(id);
  let hi = false;
  try { hi = localStorage.getItem('khata_ui_lang') === 'hi'; } catch (e) {}
  const L = (en, h) => (hi ? h : en);
  const inr = (n) => '₹' + Math.round(n).toLocaleString('en-IN');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = (id) => Math.max(0, Number($(id).value) || 0);
  const field = (id, label) => `<label class="helper-note">${label}<input class="input" id="${id}" type="number" inputmode="decimal" min="0"></label>`;

  // Tax Year 2026-27, resident salaried person below 60, income up to 50 lakh (no surcharge).
  const slab = (x, table) => table.reduce((tax, [from, rate], i) => tax + Math.max(0, Math.min(x, table[i + 1] ? table[i + 1][0] : x) - from) * rate, 0);
  const newTax = (gross) => {
    const x = Math.max(0, gross - 75000);
    let tax = slab(x, [[0, 0], [400000, 0.05], [800000, 0.10], [1200000, 0.15], [1600000, 0.20], [2000000, 0.25], [2400000, 0.30]]);
    tax = x <= 1200000 ? 0 : Math.min(tax, x - 1200000);
    return tax * 1.04;
  };
  const oldTax = (gross, d) => {
    const x = Math.max(0, gross - 50000 - d);
    const tax = x <= 500000 ? 0 : slab(x, [[0, 0], [250000, 0.05], [500000, 0.20], [1000000, 0.30]]);
    return tax * 1.04;
  };

  const LINKS = [
    [L('Credit cards', 'क्रेडिट कार्ड'), 'https://www.google.com/search?q=best+credit+card+offers+India'],
    [L('Loan rates', 'लोन ब्याज दर'), 'https://www.google.com/search?q=latest+loan+interest+rates+India+banks'],
    [L('Term and health insurance', 'टर्म और हेल्थ बीमा'), 'https://irdai.gov.in/'],
    [L('Official tax portal', 'सरकारी टैक्स पोर्टल'), 'https://www.incometax.gov.in/'],
    [L('RBI', 'आरबीआई'), 'https://www.rbi.org.in/'],
  ];

  const view = $('view-guide');
  view.innerHTML = `
    <div class="kpi-card book-form"><h3 class="card-title">${L('For you', 'आपके लिए')}</h3><div id="gdTips"></div></div>
    <div class="kpi-card book-form"><h3 class="card-title">${L('Tax calculator 2026-27', 'टैक्स कैलकुलेटर 2026-27')}</h3>
      ${field('gdSalary', L('Yearly salary (₹)', 'सालाना वेतन (₹)'))}
      ${field('gd80c', L('80C: PF, PPF, ELSS, LIC', '80C: पीएफ, पीपीएफ, ईएलएसएस, एलआईसी'))}
      ${field('gd80d', L('Health insurance premium', 'हेल्थ बीमा प्रीमियम'))}
      ${field('gdHome', L('Home loan interest', 'होम लोन ब्याज'))}
      ${field('gdNps', L('Extra NPS', 'अतिरिक्त एनपीएस'))}
      ${field('gdHra', L('Exempt HRA', 'कर-मुक्त एचआरए'))}
      <div id="gdTax"></div></div>
    <div class="kpi-card book-form"><h3 class="card-title">${L('Compare loan offers', 'लोन ऑफ़र तुलना')}</h3>
      ${field('gdAmt', L('Loan amount (₹)', 'लोन राशि (₹)'))}${field('gdMonths', L('Months', 'महीने'))}
      ${[1, 2, 3].map((i) => `<div class="gd-row">${field('gdRate' + i, L(`Offer ${i}: rate %`, `ऑफ़र ${i}: ब्याज %`))}${field('gdFee' + i, L('Fee ₹', 'शुल्क ₹'))}</div>`).join('')}
      <div id="gdLoan"></div></div>
    <div class="kpi-card book-form"><h3 class="card-title">${L('Compare card offers', 'कार्ड ऑफ़र तुलना')}</h3>
      ${field('gdSpend', L('Monthly card spend (₹)', 'हर महीने कार्ड खर्च (₹)'))}
      ${[1, 2, 3].map((i) => `<div class="gd-row">${field('gdBack' + i, L(`Card ${i}: reward %`, `कार्ड ${i}: रिवॉर्ड %`))}${field('gdYear' + i, L('Yearly fee ₹', 'सालाना शुल्क ₹'))}</div>`).join('')}
      <div id="gdCard"></div></div>
    <div class="kpi-card book-form"><h3 class="card-title">${L('Financial news', 'वित्तीय समाचार')}</h3><div id="gdNews"></div></div>
    <div class="kpi-card book-form"><h3 class="card-title">${L('Check latest offers', 'नए ऑफ़र देखें')}</h3>
      ${LINKS.map(([t, u]) => `<div class="smart-row"><a href="${u}" target="_blank" rel="noopener">${t}</a></div>`).join('')}
      <p class="helper-note">${L('General information only, not financial advice. Confirm terms with the provider.', 'यह सामान्य जानकारी है, वित्तीय सलाह नहीं। शर्तें कंपनी से पक्की करें।')}</p></div>`;

  const row = (a, b) => `<div class="smart-row"><span>${a}</span><strong>${b}</strong></div>`;
  function calcTax() {
    const g = num('gdSalary');
    if (!g) { $('gdTax').innerHTML = ''; return; }
    if (g > 5000000) { $('gdTax').innerHTML = `<p class="helper-note">${L('Above ₹50 lakh surcharge applies. Use the official portal.', '₹50 लाख से ऊपर सरचार्ज लगता है। सरकारी पोर्टल देखें।')}</p>`; return; }
    const d = Math.min(num('gd80c'), 150000) + Math.min(num('gd80d'), 25000) + Math.min(num('gdHome'), 200000) + Math.min(num('gdNps'), 50000) + num('gdHra');
    const n = newTax(g), o = oldTax(g, d);
    $('gdTax').innerHTML = row(L('New regime', 'नई व्यवस्था'), inr(n)) + row(L('Old regime', 'पुरानी व्यवस्था'), inr(o))
      + row(L('Better for you', 'आपके लिए बेहतर'), Math.round(n) === Math.round(o) ? L('Both equal', 'दोनों बराबर') : (n < o ? L('New', 'नई') : L('Old', 'पुरानी')) + ` · ${L('saves', 'बचत')} ${inr(Math.abs(n - o))}`);
  }
  function calcLoan() {
    const p = num('gdAmt'), m = num('gdMonths');
    const list = [1, 2, 3].filter((i) => p && m && num('gdRate' + i)).map((i) => {
      const r = num('gdRate' + i) / 1200, emi = (p * r) / (1 - (1 + r) ** -m);
      return { i, emi, cost: emi * m - p + num('gdFee' + i) };
    }).sort((a, b) => a.cost - b.cost);
    $('gdLoan').innerHTML = list.map((x, k) => row(`${k ? '' : '✓ '}${L('Offer', 'ऑफ़र')} ${x.i} · EMI ${inr(x.emi)}`, `${L('cost', 'लागत')} ${inr(x.cost)}`)).join('');
  }
  function calcCard() {
    const s = num('gdSpend') * 12;
    const list = [1, 2, 3].filter((i) => s && $('gdBack' + i).value !== '').map((i) => ({ i, v: s * num('gdBack' + i) / 100 - num('gdYear' + i) })).sort((a, b) => b.v - a.v);
    $('gdCard').innerHTML = list.map((x, k) => row(`${k ? '' : '✓ '}${L('Card', 'कार्ड')} ${x.i}`, `${L('yearly gain', 'सालाना फ़ायदा')} ${x.v < 0 ? '-' : ''}${inr(Math.abs(x.v))}`)).join('');
  }
  view.addEventListener('input', () => { calcTax(); calcLoan(); calcCard(); });

  function tips(state) {
    const month = new Date().toISOString().slice(0, 7);
    const tx = state.transactions.filter((t) => String(t.date).startsWith(month));
    const sum = (f) => tx.filter(f).reduce((a, t) => a + Number(t.amount || 0), 0);
    const income = sum((t) => t.type === 'income'), spend = sum((t) => t.type === 'expense');
    const emi = (state.loans || []).reduce((a, l) => a + Number(l.emiAmount || 0), 0);
    const by = {};
    tx.filter((t) => t.type === 'expense').forEach((t) => { by[t.category] = (by[t.category] || 0) + Number(t.amount || 0); });
    const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
    const out = [];
    if (top) out.push([L('Credit card', 'क्रेडिट कार्ड'), L(`You spend most on ${top[0]} (${inr(top[1])}). Prefer a card with higher rewards there.`, `इस महीने सबसे बड़ा खर्च ${inr(top[1])} है। उसी श्रेणी पर ज़्यादा रिवॉर्ड वाला कार्ड चुनें।`)]);
    if (income && emi) out.push([L('Loans', 'लोन'), emi / income > 0.4 ? L(`EMIs are ${Math.round(emi / income * 100)}% of income. Avoid new loans and prepay the costliest one.`, `EMI आय का ${Math.round(emi / income * 100)}% है। नया लोन न लें, सबसे महँगा लोन पहले चुकाएँ।`) : L('EMI load is manageable. Compare rates before any new loan.', 'EMI का बोझ संभलने लायक है। नया लोन लेने से पहले दरें मिलाएँ।')]);
    if (income) out.push([L('Insurance', 'बीमा'), L(`A common guide for term cover is 10 to 15 times yearly income: about ${inr(income * 120)} to ${inr(income * 180)}. Keep a health cover too.`, `टर्म बीमा के लिए आम नियम सालाना आय का 10 से 15 गुना है: लगभग ${inr(income * 120)} से ${inr(income * 180)}। हेल्थ बीमा भी रखें।`)]);
    if (spend) out.push([L('Emergency fund', 'आपातकालीन निधि'), L(`Aim for 6 months of expense: about ${inr(spend * 6)}.`, `6 महीने के खर्च जितनी रकम रखें: लगभग ${inr(spend * 6)}।`)]);
    $('gdTips').innerHTML = out.length ? out.map(([a, b]) => `<p class="gd-tip"><strong>${a}</strong><br>${esc(b)}</p>`).join('')
      : `<p class="helper-note">${L('Add income and expense entries to see pointers.', 'सुझाव देखने के लिए आय और खर्च की एंट्री जोड़ें।')}</p>`;
  }

  window.onNews = (items) => {
    $('gdNews').innerHTML = items && items.length
      ? items.map((n) => `<div class="smart-row"><a href="${esc(n.link)}" target="_blank" rel="noopener">${esc(n.title)}</a></div>`).join('')
      : `<p class="helper-note">${L('Could not load news.', 'समाचार नहीं आ सके।')}</p>`;
  };
  const q = hi ? 'क्रेडिट कार्ड OR लोन OR बीमा OR आयकर' : 'India credit card OR loan rate OR insurance OR income tax';
  const feed = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=${hi ? 'hi' : 'en-IN'}&gl=IN&ceid=IN:${hi ? 'hi' : 'en'}`;
  let asked = 0;
  function news() {
    if (window.Native && window.Native.fetchNews) {
      if (Date.now() - asked < 600000) return;
      asked = Date.now();
      $('gdNews').innerHTML = `<p class="helper-note">${L('Loading...', 'लोड हो रहा है...')}</p>`;
      window.Native.fetchNews(feed);
    } else {
      $('gdNews').innerHTML = `<div class="smart-row"><a href="${feed.replace('/rss/', '/')}" target="_blank" rel="noopener">${L('Open latest news', 'ताज़ा समाचार खोलें')}</a></div>`;
    }
  }

  const base = window.khataExtras;
  window.khataExtras = (state) => {
    base(state);
    tips(state);
    if (view.classList.contains('active')) { $('topbarTitle').textContent = L('Money guide', 'मनी गाइड'); news(); }
  };
  window.khataRender && window.khataRender();
})();
