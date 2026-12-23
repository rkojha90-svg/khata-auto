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
    const income = sum((t) => t.type === 'income'), spend = sum((t) => t.type === 'expense' && !window.khataAtmMove(t, state.transactions));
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

  // Advanced calculators, each opens on tapping its title.
  const sip = (a, y, r, step) => { let bal = 0, put = 0, m = a; for (let i = 0; i < y * 12; i++) { if (i && i % 12 === 0) m *= 1 + step / 100; bal = (bal + m) * (1 + r / 1200); put += m; } return { bal, put }; };
  const need = (future, months, r) => (r ? future * (r / 1200) / (((1 + r / 1200) ** months - 1) * (1 + r / 1200)) : future / months);
  const payoff = (p, r, emi) => { let n = 0, interest = 0; while (p > 0.5 && n < 600) { const i = p * r / 1200; interest += i; p -= emi - i; n++; } return { n, interest }; };
  const bar = (put, total) => `<div class="gd-bar"><i style="width:${Math.min(100, put / total * 100)}%"></i></div>`;
  const CALCS = [
    { t: L('SIP with yearly step-up', 'एसआईपी (सालाना बढ़त के साथ)'),
      f: [[L('Monthly SIP ₹', 'मासिक एसआईपी ₹'), 5000], [L('Years', 'साल'), 10], [L('Assumed return %', 'अनुमानित रिटर्न %'), 12], [L('Yearly increase %', 'सालाना बढ़ोतरी %'), 10]],
      run: ([a, y, r, s]) => { if (!(a && y && y <= 50)) return ''; const x = sip(a, y, r, s); return row(L('Invested', 'निवेश'), inr(x.put)) + row(L('Gain', 'फ़ायदा'), inr(x.bal - x.put)) + row(L('Value', 'कुल मूल्य'), inr(x.bal)) + bar(x.put, x.bal); } },
    { t: L('Goal planner', 'लक्ष्य योजना'),
      f: [[L('Cost today ₹', 'आज की लागत ₹'), ''], [L('Years', 'साल'), 5], [L('Inflation %', 'महँगाई %'), 6], [L('Assumed return %', 'अनुमानित रिटर्न %'), 12]],
      run: ([c, y, i, r]) => { if (!(c && y)) return ''; const future = c * (1 + i / 100) ** y; return row(L('Cost then', 'तब की लागत'), inr(future)) + row(L('Save every month', 'हर महीने बचाएँ'), inr(need(future, y * 12, r))); } },
    { t: L('Retirement plan', 'रिटायरमेंट योजना'),
      f: [[L('Monthly expense today ₹', 'आज का मासिक खर्च ₹'), ''], [L('Years to retire', 'रिटायर होने में साल'), 25], [L('Retired years', 'रिटायरमेंट के साल'), 25], [L('Inflation %', 'महँगाई %'), 6], [L('Return before %', 'पहले रिटर्न %'), 12], [L('Return after %', 'बाद में रिटर्न %'), 7]],
      run: ([e, y, n, i, r, after]) => { if (!(e && y && n && n <= 60)) return ''; const yearly = e * 12 * (1 + i / 100) ** y; let fund = 0; for (let k = 0; k < n; k++) fund += yearly * ((1 + i / 100) / (1 + after / 100)) ** k; return row(L('Fund needed', 'ज़रूरी रकम'), inr(fund)) + row(L('Save every month', 'हर महीने बचाएँ'), inr(need(fund, y * 12, r))); } },
    { t: L('Loan prepayment saving', 'लोन पूर्व-भुगतान बचत'),
      f: [[L('Loan left ₹', 'बाकी लोन ₹'), ''], [L('Interest %', 'ब्याज %'), 9], [L('Months left', 'बाकी महीने'), 120], [L('Extra per month ₹', 'हर महीने अतिरिक्त ₹'), 2000]],
      run: ([p, r, m, x]) => { if (!(p && r && m)) return ''; const emi = p * (r / 1200) / (1 - (1 + r / 1200) ** -m), a = payoff(p, r, emi), b = payoff(p, r, emi + x); return row('EMI', inr(emi)) + row(L('Interest saved', 'ब्याज की बचत'), inr(a.interest - b.interest)) + row(L('Months saved', 'महीने कम'), a.n - b.n); } },
    { t: L('FD and RD maturity', 'एफ़डी और आरडी परिपक्वता'),
      f: [[L('FD amount ₹', 'एफ़डी रकम ₹'), ''], [L('RD per month ₹', 'आरडी हर महीने ₹'), ''], [L('Interest %', 'ब्याज %'), 7], [L('Years', 'साल'), 5]],
      run: ([fd, rd, r, y]) => { if (!(y && y <= 50) || !(fd || rd)) return ''; const q = 1 + r / 400; let m = 0; for (let k = 1; k <= y * 12; k++) m += rd * q ** (k / 3); return (fd ? row(L('FD value', 'एफ़डी मूल्य'), inr(fd * q ** (4 * y))) : '') + (rd ? row(L('RD value', 'आरडी मूल्य'), inr(m)) : ''); } },
    { t: L('Life cover needed', 'कितना जीवन बीमा चाहिए'),
      f: [[L('Yearly income ₹', 'सालाना आय ₹'), ''], [L('Years of support', 'कितने साल सहारा'), 15], [L('Loans left ₹', 'बाकी लोन ₹'), ''], [L('Savings ₹', 'बचत ₹'), '']],
      run: ([inc, y, loan, save]) => (inc ? row(L('Cover to consider', 'अनुमानित बीमा'), inr(Math.max(0, inc * y + loan - save))) : '') },
  ];
  CALCS.forEach((c, n) => {
    const box = document.createElement('details');
    box.className = 'kpi-card gd-calc';
    box.innerHTML = `<summary>${c.t}</summary><div class="gd-row">${c.f.map(([label], i) => field(`gdc${n}_${i}`, label)).join('')}</div><div class="gd-out"></div>`;
    const inputs = [...box.querySelectorAll('input')];
    inputs.forEach((el, i) => { el.value = c.f[i][1]; });
    const go = () => { box.querySelector('.gd-out').innerHTML = c.run(inputs.map((el) => Math.max(0, Number(el.value) || 0))); };
    box.addEventListener('input', go); go();
    view.lastElementChild.before(box);
  });

  // Own mobile and PAN, kept only on this phone: not part of backup or cloud sync.
  const ME = 'khata_me';
  const mine = document.createElement('div'); mine.className = 'kpi-card book-form'; mine.dataset.me = '1';
  view.append(mine);
  function drawMe() {
    let me = null;
    try { me = JSON.parse(localStorage.getItem(ME)); } catch (e) {}
    const portals = [
      [L('Income, TDS and PAN records', 'आय, टीडीएस और पैन रिकॉर्ड'), 'https://www.incometax.gov.in/'],
      [L('Loans, cards and credit score', 'लोन, कार्ड और क्रेडिट स्कोर'), 'https://www.cibil.com/freecibilscore'],
      [L('PF passbook', 'पीएफ पासबुक'), 'https://passbook.epfindia.gov.in/'],
      [L('Documents in DigiLocker', 'डिजिलॉकर दस्तावेज़'), 'https://www.digilocker.gov.in/'],
    ];
    mine.innerHTML = `<h3 class="card-title">${L('My details', 'मेरी जानकारी')}</h3>` + (me
      ? `<div class="smart-row"><span>${L('Mobile', 'मोबाइल')}</span><strong>XXXXXX${esc(me.m.slice(-4))}</strong></div><div class="smart-row"><span>${L('PAN', 'पैन')}</span><strong>XXXXXX${esc(me.p.slice(-4))}</strong></div><button type="button" class="btn btn-sm" id="meDel">${L('Delete', 'मिटाएँ')}</button>`
      : `<label class="helper-note">${L('Mobile number', 'मोबाइल नंबर')}<input class="input" id="meMob" type="tel" inputmode="numeric" maxlength="10" autocomplete="off"></label>
        <label class="helper-note">${L('PAN', 'पैन')}<input class="input" id="mePan" maxlength="10" autocomplete="off" autocapitalize="characters"></label>
        <button type="button" class="btn btn-primary" id="meSave">${L('Save on this phone', 'इसी फ़ोन पर सेव करें')}</button>`)
      + `<h3 class="card-title">${L('See your official records', 'अपना सरकारी रिकॉर्ड देखें')}</h3>` + portals.map(([a, u]) => `<div class="smart-row"><a href="${u}" target="_blank" rel="noopener">${a} ›</a></div>`).join('')
      + `<p class="helper-note">${L('Each site asks you to sign in with an OTP. KhataAuto does not send your number or PAN anywhere.', 'हर साइट पर ओटीपी से लॉगिन करना होगा। खाताऑटो आपका नंबर या पैन कहीं नहीं भेजता।')}</p>`;
    if (me) mine.querySelector('#meDel').onclick = () => { if (confirm(L('Delete your saved number and PAN?', 'सेव किया नंबर और पैन मिटाएँ?'))) { localStorage.removeItem(ME); drawMe(); } };
    else mine.querySelector('#meSave').onclick = () => {
      const m = mine.querySelector('#meMob').value.trim(), pan = mine.querySelector('#mePan').value.trim().toUpperCase();
      if (!/^[6-9]\d{9}$/.test(m) || !/^[A-Z]{5}\d{4}[A-Z]$/.test(pan)) { alert(L('Enter a 10 digit mobile number and a valid PAN.', '10 अंकों का मोबाइल नंबर और सही पैन डालें।')); return; }
      localStorage.setItem(ME, JSON.stringify({ m, p: pan })); drawMe();
    };
  }
  drawMe();

  // Pill tabs: one section at a time. Icons sit beside every heading.
  const ico = (d) => `<svg viewBox="0 0 24 24" class="gd-ico"><path d="${d}"/></svg>`;
  const I = { me: 'M5 3h14v18H5zM12 11a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM8 17c.5-4 7.500-4 8 0', you: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1-5 15-5 16 0', tax: 'M6 2h12v20l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', offer: 'M3 12V4h8l10 10-7 7zM7.5 8h.1', calc: 'M5 3h14v18H5zM8 7h8M8 12h.1M12 12h.1M16 12h.1M8 16h.1M12 16h.1M16 16h.1', news: 'M4 4h13v16H4zM17 8h3v10a2 2 0 0 1-3 2M7 8h7M7 12h7M7 16h4' };
  const TABS = [['me', L('My details', 'मेरी जानकारी')], ['you', L('For you', 'आपके लिए')], ['tax', L('Tax', 'टैक्स')], ['offer', L('Offers', 'ऑफ़र')], ['calc', L('Calculators', 'कैलकुलेटर')], ['news', L('News', 'समाचार')]];
  [...view.children].forEach((c) => {
    const tab = c.dataset.me ? 'me' : c.querySelector('#gdTips') ? 'you' : c.querySelector('#gdTax') ? 'tax' : c.querySelector('#gdNews') ? 'news' : c.classList.contains('gd-calc') ? 'calc' : 'offer';
    c.dataset.tab = tab;
    const h = c.querySelector('h3, summary');
    h.insertAdjacentHTML('afterbegin', ico(I[tab]));
  });
  const tabs = document.createElement('div'); tabs.className = 'gd-tabs';
  const show = (key) => {
    [...view.children].forEach((c) => { if (c !== tabs) c.hidden = c.dataset.tab !== key; });
    [...tabs.children].forEach((b) => b.classList.toggle('on', b.dataset.key === key));
  };
  TABS.forEach(([key, label]) => {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.key = key; b.innerHTML = ico(I[key]) + label;
    b.onclick = () => show(key); tabs.append(b);
  });
  view.prepend(tabs); show('you');
  window.guideTab = show;

  // Home: this month at a glance, with a savings ring.
  function hero(state) {
    let card = $('heroCard');
    if (!card) { card = document.createElement('div'); card.id = 'heroCard'; document.querySelector('#view-dashboard .kpi-grid').before(card); }
    const month = new Date().toISOString().slice(0, 7);
    const sum = (type) => state.transactions.filter((x) => x.type === type && String(x.date).startsWith(month) && !window.khataAtmMove(x, state.transactions)).reduce((a, x) => a + Number(x.amount || 0), 0);
    const inc = sum('income'), exp = sum('expense'), left = inc - exp;
    const pct = inc ? Math.max(0, Math.min(100, Math.round(left / inc * 100))) : 0;
    card.innerHTML = `<div><small>${L('Saved this month', 'इस महीने की बचत')}</small><b>${left < 0 ? '-' : ''}${inr(Math.abs(left))}</b>
      <span>${ico('M12 19V5M6 11l6-6 6 6')}${inr(inc)}</span><span>${ico('M12 5v14M6 13l6 6 6-6')}${inr(exp)}</span></div>
      <div class="ring" style="--p:${pct}"><em>${pct}%</em></div>${trend(state)}${weekBars(state)}`;
  }

  // This month's spending against the same days of last month.
  function trend(state) {
    const now = new Date(), day = now.getDate();
    const total = (back) => {
      const m = new Date(now.getFullYear(), now.getMonth() - back, 1);
      const key = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`;
      return state.transactions.filter((x) => x.type === 'expense' && String(x.date).startsWith(key) && Number(String(x.date).slice(8, 10)) <= day && !window.khataAtmMove(x, state.transactions))
        .reduce((a, x) => a + Number(x.amount || 0), 0);
    };
    const cur = total(0), old = total(1);
    if (!old) return '';
    const diff = Math.round((cur - old) / old * 100);
    const text = diff > 0 ? L(`Spending ${diff}% more than last month`, `पिछले महीने से ${diff}% ज़्यादा खर्च`)
      : diff < 0 ? L(`Spending ${-diff}% less than last month`, `पिछले महीने से ${-diff}% कम खर्च`)
        : L('Spending same as last month', 'पिछले महीने जितना ही खर्च');
    return `<p class="trend ${diff > 0 ? 'up' : 'down'}">${ico(diff > 0 ? 'M3 17l6-6 4 4 8-8M15 7h6v6' : 'M3 7l6 6 4-4 8 8M15 17h6v-6')}${text}</p>`;
  }

  // Spend on each of the last 7 days, as small bars inside the balance card.
  function weekBars(state) {
    const days = [...Array(7)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return d; });
    const totals = days.map((d) => {
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return state.transactions.filter((x) => x.type === 'expense' && x.date === key && !window.khataAtmMove(x, state.transactions)).reduce((a, x) => a + Number(x.amount || 0), 0);
    });
    if (!totals.some(Boolean)) return '';
    const max = Math.max(1, ...totals);
    return `<div class="week"><small>${L('Last 7 days spend', 'पिछले 7 दिन का खर्च')} · ${inr(totals.reduce((a, b) => a + b, 0))}</small><div>${days.map((d, i) => `<i><s style="height:${Math.max(4, Math.round(totals[i] / max * 34))}px"></s>${d.getDate()}</i>`).join('')}</div></div>`;
  }

  // One-tap entry for everyday spends, and a count of days without spending.
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  function oneTap(state) {
    let card = $('tapCard');
    if (!card) { card = document.createElement('div'); card.id = 'tapCard'; card.className = 'kpi-card'; (document.querySelector('.quick-row') || $('heroCard')).after(card); }
    const day = today(), spent = new Set(state.transactions.filter((x) => x.type === 'expense' && String(x.date).startsWith(day.slice(0, 7))).map((x) => Number(String(x.date).slice(8, 10))));
    let free = 0;
    for (let d = 1; d <= Number(day.slice(8)); d++) if (!spent.has(d)) free++;
    const seen = {};
    state.transactions.filter((x) => x.type === 'expense' && !x.demo && Number(x.amount) <= 2000).forEach((x) => {
      const k = `${x.merchant}|${x.amount}`; (seen[k] || (seen[k] = { n: 0, x })).n++;
    });
    let list = Object.values(seen).filter((s) => s.n > 1).sort((a, b) => b.n - a.n).slice(0, 4).map((s) => s.x);
    [[L('Tea', 'चाय'), 20, 'Food & Dining'], [L('Auto fare', 'ऑटो किराया'), 50, 'Travel & Commute'], [L('Milk', 'दूध'), 60, 'Groceries'], [L('Petrol', 'पेट्रोल'), 200, 'Fuel & Auto']]
      .forEach(([merchant, amount, category]) => { if (list.length < 4 && !list.some((x) => x.merchant === merchant)) list.push({ merchant, amount, category, mode: 'Cash' }); });
    card.innerHTML = `<h3 class="card-title">${ico('M13 2L4 14h7l-1 8 9-12h-7z')}${L('One-tap entry', 'एक टैप में एंट्री')}</h3><div class="gd-links"></div>
      <p class="helper-note">${ico('M4 5h16v16H4zM4 10h16M8 15l3 3 5-5')}${L(`No-spend days this month: ${free}`, `इस महीने बिना खर्च वाले दिन: ${free}`)}</p>`;
    list.forEach((x) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-sm'; b.textContent = `${x.merchant} · ${inr(x.amount)}`;
      b.onclick = () => {
        if (!confirm(L(`Add ${inr(x.amount)} for ${x.merchant} today?`, `आज ${x.merchant} के ${inr(x.amount)} जोड़ें?`))) return;
        state.transactions.unshift({ id: 'tap_' + Date.now(), date: day, type: 'expense', amount: Number(x.amount), mode: x.mode || 'Cash', merchant: x.merchant, category: x.category, source: 'manual', createdAt: new Date().toISOString() });
        window.KhataStore.saveState(state); window.khataRender();
      };
      card.querySelector('.gd-links').append(b);
    });
  }

  // Typed offers are remembered so that Home can show the winner.
  const saved = [...view.querySelectorAll('input[id^="gdAmt"], input[id^="gdMonths"], input[id^="gdRate"], input[id^="gdFee"], input[id^="gdSpend"], input[id^="gdBack"], input[id^="gdYear"]')];
  try { const v = JSON.parse(localStorage.getItem('khata_offers') || '{}'); saved.forEach((el) => { el.value = v[el.id] ?? ''; }); } catch (e) {}
  view.addEventListener('input', () => { try { localStorage.setItem('khata_offers', JSON.stringify(Object.fromEntries(saved.map((el) => [el.id, el.value])))); } catch (e) {} });
  calcLoan(); calcCard();

  const icon = (d) => `<svg viewBox="0 0 24 24" class="ux-ico"><path d="${d}"/></svg>`;
  // Rates come from data/market.json online, so they change without an app update.
  // The copy below is used until the first successful download.
  const LIVE = 'https://raw.githubusercontent.com/rkojha90-svg/khata-auto/main/data/market.json';
  const DEFAULTS = {"date":"2026-12-23","home":{"src":"https://dailyfinancial.in/home-loan-rates-december-2026-why-from-7-40-is-already-out-of-date-and-what-24-banks-and-hfcs-charge-after-the-repo-hike/","list":[["Central Bank of India",7.75],["Bank of Maharashtra",7.75],["SBI",8.0],["HDFC Bank",8.6],["ICICI Bank",9.25]]},"personal":{"src":"https://univest.in/blogs/personal-loan-interest-rates-emi-eligibility","list":[["Axis Bank",9.99],["HDFC Bank",10.25],["ICICI Bank",10.25],["Bank of Baroda",10.4]]},"cards":[{"name":"SBI Cashback","headline":"5%","en":"5% online, 1% offline · Yearly fee ₹999 + GST","hi":"5% ऑनलाइन, 1% ऑफ़लाइन · सालाना शुल्क ₹999 + जीएसटी","src":"https://savesage.club/blogs/best-cashback-credit-cards-in-india"},{"name":"Amazon Pay ICICI","headline":"5%","en":"Up to 5% on Amazon · No yearly fee","hi":"अमेज़न पर 5% तक · सालाना शुल्क नहीं","src":"https://cardmaven.in/best-cashback-credit-cards/"},{"name":"HSBC Live+","headline":"10%","en":"10% on food and grocery, capped · Yearly fee ₹999 + GST","hi":"खाने और किराने पर 10%, सीमा तक · सालाना शुल्क ₹999 + जीएसटी","src":"https://cardmaven.in/best-cashback-credit-cards/"}]};
  const valid = (d) => d && /^\d{4}-\d{2}-\d{2}$/.test(d.date) && ['home', 'personal'].every((k) => d[k] && d[k].list.length && d[k].list.every(([n, r]) => n && r > 0 && r < 60)) && d.cards && d.cards.length === 3;
  let DATA = DEFAULTS, MARKET, CARDS;
  function use(d) {
    DATA = d;
    const safe = (u) => (/^https:\/\/[^"<> ]+$/.test(u) ? u : '#');
    MARKET = [['home', L('Home loan', 'होम लोन')], ['personal', L('Personal loan', 'पर्सनल लोन')]].map(([k, title]) => {
      const list = [...d[k].list].sort((a, b) => a[1] - b[1]);
      return { t: title, c: k, src: safe(d[k].src), list: list.map(([n, r]) => [esc(n), `${Number(r).toFixed(2)}%`]), best: list.map((x, i) => (x[1] === list[0][1] ? i : -1)).filter((i) => i >= 0) };
    });
    CARDS = d.cards.map((c) => ({ name: esc(c.name), note: esc(hi ? c.hi : c.en), headline: esc(c.headline), src: safe(c.src) }));
  }
  try { const d = JSON.parse(localStorage.getItem('khata_market')); use(valid(d) && d.date >= DEFAULTS.date ? d : DEFAULTS); } catch (e) { use(DEFAULTS); }
  let pulled = 0;
  function pull() {
    if (Date.now() - pulled < 3600000) return;
    pulled = Date.now();
    fetch(LIVE, { cache: 'no-store' }).then((r) => r.json()).then((d) => {
      if (!valid(d) || d.date < DATA.date || JSON.stringify(d) === JSON.stringify(DATA)) return;
      use(d);
      try { localStorage.setItem('khata_market', JSON.stringify(d)); } catch (e) {}
      window.khataRender();
    }).catch(() => { pulled = 0; });
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pull(); });
  setTimeout(pull, 1500);
  const pickCard = (state) => {
    const by = {};
    state.transactions.filter((x) => x.type === 'expense').forEach((x) => { by[x.category] = (by[x.category] || 0) + Number(x.amount || 0); });
    return (by['Food & Dining'] || 0) + (by.Groceries || 0) > (by.Shopping || 0) ? 2 : 0;
  };
  function market(state) {
    const pick = pickCard(state);
    const item = (name, value, note, best) => `<div class="of-item${best ? ' best' : ''}"><span>${best ? ico('M12 3l2.7 5.6 6.1.8-4.5 4.2 1.2 6-5.5-3-5.5 3 1.2-6L3.2 9.400l6.100-.8z') : ''}${name}${note ? `<small>${note}</small>` : ''}</span><strong>${value}</strong></div>`;
    const head = (label, src) => `<h4>${label}<a href="${src}" target="_blank" rel="noopener">${L('Source', 'स्रोत')}</a></h4>`;
    return MARKET.map((g) => `<div class="of-group ${g.c}">${head(g.t, g.src)}${g.list.map(([n, v], i) => item(n, v, '', g.best.includes(i))).join('')}</div>`).join('')
      + `<div class="of-group cards">${head(L('Credit cards', 'क्रेडिट कार्ड'), CARDS[pick].src)}${CARDS.map((c, i) => item(c.name, '', c.note, i === pick)).join('')}</div>
      <p class="helper-note">${L(`Rates updated on ${DATA.date}. They depend on your profile, so confirm with the bank.`, `दरें ${DATA.date} को अपडेट हुईं। ये आपकी प्रोफ़ाइल पर निर्भर हैं, बैंक से पक्का करें।`)}</p>`;
  }

  // Home shows only the winners; a tap opens the full list in Money guide.
  function homeOffers(state) {
    let all = $('marketCard');
    if (!all) {
      all = document.createElement('div'); all.id = 'marketCard'; all.className = 'kpi-card'; all.dataset.tab = 'offer';
      all.hidden = !view.querySelector('.gd-tabs [data-key=offer].on');
      view.querySelector('.gd-tabs').after(all);
    }
    all.innerHTML = `<h3 class="card-title">${ico('M3 12V4h8l10 10-7 7zM7.5 8h.1')}${L('Offer details', 'ऑफ़र की जानकारी')}</h3>${market(state)}`;
    let card = $('offerCard');
    if (!card) { card = document.createElement('button'); card.type = 'button'; card.id = 'offerCard'; $('heroCard').before(card); }
    const tile = (cls, label, name, value) => `<span class="tile ${cls}"><small>${label}</small><b>${value}</b><em>${name}</em></span>`;
    const best = (g) => g.best.map((i) => g.list[i][0]);
    const card1 = CARDS[pickCard(state)];
    card.innerHTML = `<span class="of-title">${L('Best offers', 'सबसे अच्छे ऑफ़र')} · ${DATA.date.slice(8)}/${DATA.date.slice(5, 7)}<i>${L('Details', 'जानकारी')} ›</i></span><span class="tiles">
      ${tile('t1', MARKET[0].t, best(MARKET[0]).join(', '), MARKET[0].list[0][1])}
      ${tile('t2', MARKET[1].t, best(MARKET[1]).join(', '), MARKET[1].list[0][1])}
      ${tile('t3', L('Credit card', 'क्रेडिट कार्ड'), card1.name, card1.headline)}</span>`;
    card.onclick = () => { document.querySelector('.bnav-btn[data-view=guide]').click(); window.guideTab('offer'); window.scrollTo(0, 0); };
  }

  const base = window.khataExtras;
  window.khataExtras = (state) => {
    base(state);
    tips(state);
    hero(state);
    oneTap(state);
    homeOffers(state);
    if (view.classList.contains('active')) { $('topbarTitle').textContent = L('Money guide', 'मनी गाइड'); news(); }
  };
  window.khataRender && window.khataRender();
})();
