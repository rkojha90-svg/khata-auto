/* Safety: first-run consent, scam message checker, unusual spend alerts and emergency help. */
(() => {
  const $ = (id) => document.getElementById(id);
  let hi = false;
  try { hi = localStorage.getItem('khata_ui_lang') === 'hi'; } catch (e) {}
  const L = (en, h) => (hi ? h : en);
  const N = window.Native || {};
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ico = '<svg viewBox="0 0 24 24" class="gd-ico"><path d="M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6zM8.500 12l2.500 2.500 4.500-5"/></svg>';

  const RULES = [
    [/otp|one.?time.?password|upi pin|\bpin\b|cvv|ओटीपी|पिन/i, L('Asks about OTP, PIN or CVV. Never share them.', 'ओटीपी, पिन या सीवीवी की बात है। कभी न बताएँ।')],
    [/kyc|pan.{0,20}(block|update|expire)|account.{0,30}(block|suspend|freez)|केवाईसी|खाता बंद/i, L('Threatens to block your account or KYC.', 'खाता या केवाईसी बंद करने की धमकी है।')],
    [/digital arrest|arrest|police|cbi|customs|narcotic|parcel|court|गिरफ़्तार|पुलिस/i, L('Police, court or parcel threat. There is no digital arrest.', 'पुलिस, कोर्ट या पार्सल का डर। डिजिटल अरेस्ट नाम की कोई चीज़ नहीं होती।')],
    [/lottery|prize|winner|cashback|reward.{0,15}(claim|expire)|refund|इनाम|लॉटरी/i, L('Promises prize, reward or refund.', 'इनाम, रिवॉर्ड या रिफ़ंड का लालच है।')],
    [/\.apk|anydesk|teamviewer|quick ?support|rustdesk|screen ?shar/i, L('Asks to install an app or share your screen.', 'ऐप डालने या स्क्रीन साझा करने को कहा है।')],
    [/https?:\/\/|bit\.ly|tinyurl|wa\.me|t\.me/i, L('Contains a link. Do not tap it.', 'इसमें लिंक है। उस पर न दबाएँ।')],
    [/(part.?time|work from home|task|earn).{0,30}(₹|rs\.?|daily|income)|guaranteed return|double your|निवेश.{0,20}दोगुना/i, L('Job or investment with easy money.', 'आसान कमाई वाली नौकरी या निवेश का झाँसा।')],
    [/electricity.{0,30}(disconnect|cut)|challan|बिजली.{0,20}कट/i, L('Electricity or challan threat.', 'बिजली कटने या चालान की धमकी।')],
    [/collect request|approve.{0,25}(receive|refund)|scan.{0,20}(receive|qr)/i, L('You never need a PIN or approval to receive money.', 'पैसा पाने के लिए कभी पिन या मंज़ूरी नहीं लगती।')],
  ];

  const view = $('view-shield');
  const link = (t, u) => `<a class="btn btn-sm" href="${u}">${t}</a>`;
  view.innerHTML = `
    <div class="kpi-card book-form"><h3 class="card-title">${ico}${L('Lost money? Act now', 'पैसा गया? तुरंत करें')}</h3>
      <div class="gd-links">${link(L('Call 1930', '1930 पर कॉल करें'), 'tel:1930')}${link(L('Report online', 'ऑनलाइन शिकायत'), 'https://cybercrime.gov.in/')}${link(L('Report scam call', 'फ़र्ज़ी कॉल की शिकायत'), 'https://sancharsaathi.gov.in/')}</div></div>
    <div class="kpi-card book-form"><h3 class="card-title">${ico}${L('Check a suspicious message', 'शक वाला संदेश जाँचें')}</h3>
      <textarea class="input" id="shMsg" rows="3" placeholder="${L('Paste the message here', 'संदेश यहाँ पेस्ट करें')}"></textarea><div id="shOut"></div></div>
    <div class="kpi-card book-form"><h3 class="card-title">${ico}${L('Protection', 'सुरक्षा')}</h3><div id="shSet"></div></div>
    <div class="kpi-card book-form"><h3 class="card-title">${ico}${L('Unusual spending', 'असामान्य खर्च')}</h3><div id="shOdd"></div></div>`;

  $('shMsg').oninput = () => {
    const v = $('shMsg').value.trim(), hits = RULES.filter(([re]) => re.test(v));
    $('shOut').innerHTML = !v ? '' : hits.length
      ? `<p class="sh-bad">${L('Warning signs found', 'ख़तरे के निशान मिले')}: ${hits.length}</p>` + hits.map(([, why]) => `<div class="smart-row"><span>${why}</span></div>`).join('')
      : `<p class="helper-note">${L('No known warning sign. It can still be a scam, so verify with your bank.', 'कोई जाना-पहचाना निशान नहीं। फिर भी धोखा हो सकता है, बैंक से पक्का करें।')}</p>`;
  };

  function settings() {
    const rows = [];
    if (N.setLock) rows.push(['shLock', L('App lock with phone PIN or fingerprint', 'फ़ोन पिन या फ़िंगरप्रिंट से ऐप लॉक'), N.lockOn(), (on) => N.setLock(on)]);
    if (N.setSecure) rows.push(['shShot', L('Block screenshots and screen sharing', 'स्क्रीनशॉट और स्क्रीन शेयरिंग रोकें'), N.secureOn(), (on) => N.setSecure(on)]);
    const remote = N.remoteApps ? N.remoteApps() : '';
    $('shSet').innerHTML = rows.map(([id, t, on]) => `<label class="sh-row"><span>${t}</span><input type="checkbox" id="${id}" ${on ? 'checked' : ''}></label>`).join('')
      + (remote ? `<p class="sh-bad">${L('Remote access app on this phone', 'इस फ़ोन में रिमोट ऐप है')}: ${esc(remote)}. ${L('Remove it if a caller asked you to install it.', 'किसी कॉल करने वाले के कहने पर डाला हो तो हटा दें।')}</p>` : '')
      + `<p class="helper-note">${L('No bank, police or company needs your OTP or UPI PIN.', 'किसी बैंक, पुलिस या कंपनी को आपका ओटीपी या यूपीआई पिन नहीं चाहिए।')}</p>`;
    rows.forEach(([id, , , set]) => { $(id).onchange = (e) => set(e.target.checked); });
  }

  const base = window.khataExtras;
  window.khataExtras = (state) => {
    base(state);
    const spends = state.transactions.filter((t) => t.type === 'expense').map((t) => Number(t.amount)).sort((a, b) => a - b);
    const usual = spends.length > 4 ? spends[Math.floor(spends.length / 2)] : 0;
    const since = Date.now() - 7 * 864e5;
    const odd = state.transactions.filter((t) => usual && t.type === 'expense' && Date.parse(t.date) >= since && Number(t.amount) >= Math.max(5000, usual * 5)).slice(0, 5);
    $('shOdd').innerHTML = odd.length
      ? odd.map((t) => `<div class="smart-row"><span>${esc(t.merchant)}<br><small>${esc(t.date)}</small></span><strong>₹${Number(t.amount).toLocaleString('en-IN')}</strong></div>`).join('') + `<p class="helper-note">${L('Not yours? Call your bank and 1930.', 'आपका नहीं है? बैंक और 1930 पर कॉल करें।')}</p>`
      : `<p class="helper-note">${L('Nothing unusual in the last 7 days.', 'पिछले 7 दिनों में कुछ असामान्य नहीं।')}</p>`;
    if (view.classList.contains('active')) { $('topbarTitle').textContent = L('Safety', 'सुरक्षा'); settings(); }
  };
  settings();

  // Consent before first use.
  let agreed = false;
  try { agreed = localStorage.getItem('khata_consent') === '1'; } catch (e) {}
  if (!agreed) {
    const items = [
      [L('SMS', 'एसएमएस'), L('Only if you allow: reads bank and UPI messages to record entries.', 'आपकी अनुमति पर: एंट्री लिखने के लिए बैंक और यूपीआई संदेश पढ़ना।')],
      [L('Notifications', 'सूचनाएँ'), L('Only if you allow: reads payment app alerts.', 'आपकी अनुमति पर: पेमेंट ऐप के अलर्ट पढ़ना।')],
      [L('Internet', 'इंटरनेट'), L('App updates, news, and cloud sync only if you sign in.', 'ऐप अपडेट, समाचार, और लॉगिन करने पर ही क्लाउड सिंक।')],
      [L('Your data', 'आपका डेटा'), L('Stays on this phone. You can delete it any time.', 'इसी फ़ोन पर रहता है। कभी भी मिटा सकते हैं।')],
    ];
    const box = document.createElement('div');
    box.className = 'consent';
    box.innerHTML = `<div><h3>${ico}${L('Before you start', 'शुरू करने से पहले')}</h3>${items.map(([a, b]) => `<p><strong>${a}</strong><br>${b}</p>`).join('')}
      ${N.setLock ? `<label class="sh-row"><span>${L('Turn on app lock', 'ऐप लॉक चालू करें')}</span><input type="checkbox" id="cnLock" checked></label>` : ''}
      <button type="button" class="btn btn-primary" id="cnYes">${L('I agree', 'मैं सहमत हूँ')}</button><button type="button" class="btn btn-sm" id="cnNo">${L('Do not agree', 'सहमत नहीं')}</button></div>`;
    document.body.append(box);
    $('cnYes').onclick = () => { try { localStorage.setItem('khata_consent', '1'); } catch (e) {} if ($('cnLock') && $('cnLock').checked) N.setLock(true); box.remove(); settings(); };
    $('cnNo').onclick = () => { if (N.exitApp) N.exitApp(); };
  }
  window.khataRender && window.khataRender();
})();
