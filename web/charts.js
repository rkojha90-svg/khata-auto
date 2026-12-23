/* KhataAuto - Pure SVG Responsive Charts (Zero Dependencies) */
(function (root) {
  'use strict';

  const PALETTE = [
    '#6366f1', '#10b981', '#f59e0b', '#ec4899', '#06b6d4',
    '#8b5cf6', '#f97316', '#14b8a6', '#ef4444', '#84cc16'
  ];

  function fmtShort(n) {
    if (n >= 100000) return '₹' + (n / 100000).toFixed(1) + 'L';
    if (n >= 1000) return '₹' + (n / 1000).toFixed(1) + 'k';
    return '₹' + Math.round(n);
  }

  function renderMonthlyBar(container, transactions) {
    if (!container) return;
    const map = {};
    transactions.forEach((tx) => {
      if (!tx.date || tx.type === 'cc_payment' || window.khataAtmMove(tx, window.khataState ? window.khataState.transactions : [])) return;
      const ym = tx.date.slice(0, 7);
      if (!map[ym]) map[ym] = { inc: 0, exp: 0 };
      if (tx.type === 'income') map[ym].inc += tx.amount;
      else map[ym].exp += tx.amount;
    });

    const keys = Object.keys(map).sort().slice(-6);
    if (keys.length === 0) {
      container.innerHTML = `<div class="chart-empty">Add or import transactions to view monthly cashflow</div>`;
      return;
    }

    const maxVal = Math.max(1000, ...keys.flatMap((k) => [map[k].inc, map[k].exp]));
    const W = 520;
    const H = 210;
    const padL = 48;
    const padB = 34;
    const padT = 16;
    const plotW = W - padL - 16;
    const plotH = H - padT - padB;
    const groupW = plotW / keys.length;
    const barW = Math.min(28, groupW * 0.28);

    let grid = '';
    for (let i = 0; i <= 3; i++) {
      const y = padT + (plotH * i) / 3;
      const val = maxVal * (1 - i / 3);
      grid += `<line x1="${padL}" y1="${y}" x2="${W - 10}" y2="${y}" stroke="var(--border)" stroke-dasharray="3,4" />`;
      grid += `<text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="10" fill="var(--text-muted)">${fmtShort(val)}</text>`;
    }

    let bars = '';
    keys.forEach((ym, idx) => {
      const cx = padL + idx * groupW + groupW / 2;
      const incH = (map[ym].inc / maxVal) * plotH;
      const expH = (map[ym].exp / maxVal) * plotH;
      const [yStr, mStr] = ym.split('-');
      const label = new Date(Number(yStr), Number(mStr) - 1, 1).toLocaleString('en-IN', { month: 'short' }) + ' ' + yStr.slice(2);

      bars += `<g>
        <rect x="${cx - barW - 3}" y="${padT + plotH - incH}" width="${barW}" height="${Math.max(2, incH)}" rx="5" fill="#10b981">
          <title>Income ${label}: ₹${map[ym].inc.toLocaleString('en-IN')}</title>
        </rect>
        <rect x="${cx + 3}" y="${padT + plotH - expH}" width="${barW}" height="${Math.max(2, expH)}" rx="5" fill="#6366f1">
          <title>Expense ${label}: ₹${map[ym].exp.toLocaleString('en-IN')}</title>
        </rect>
        <text x="${cx}" y="${H - 12}" text-anchor="middle" font-size="11" fill="var(--text-muted)">${label}</text>
      </g>`;
    });

    container.innerHTML = `
      <div class="chart-legend">
        <span><i style="background:#10b981"></i>Income</span>
        <span><i style="background:#6366f1"></i>Expense</span>
      </div>
      <svg viewBox="0 0 ${W} ${H}" class="svg-chart" role="img" aria-label="Monthly Income vs Expense">
        ${grid}
        ${bars}
      </svg>
    `;
  }

  function renderDonut(container, dataMap) {
    if (!container) return;
    const entries = Object.entries(dataMap || {}).sort((a, b) => b[1] - a[1]);
    const total = entries.reduce((s, e) => s + e[1], 0);
    if (!total) {
      container.innerHTML = `<div class="chart-empty">No expense data yet</div>`;
      return;
    }

    const top = entries.slice(0, 6);
    const otherSum = entries.slice(6).reduce((s, e) => s + e[1], 0);
    if (otherSum > 0) top.push(['Other', otherSum]);

    const r = 64;
    const cx = 86;
    const cy = 86;
    const circ = 2 * Math.PI * r;
    let offset = 0;

    const slices = top.map(([name, val], i) => {
      const pct = val / total;
      const dash = pct * circ;
      const color = PALETTE[i % PALETTE.length];
      const seg = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-width="24"
        stroke-dasharray="${dash} ${circ - dash}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${cx} ${cy})">
        <title>${name}: ₹${val.toLocaleString('en-IN')} (${(pct * 100).toFixed(1)}%)</title>
      </circle>`;
      offset += dash;
      return seg;
    }).join('');

    const legend = top.map(([name, val], i) => {
      const pct = ((val / total) * 100).toFixed(0);
      return `<div class="donut-legend-row">
        <span class="dot" style="background:${PALETTE[i % PALETTE.length]}"></span>
        <span class="name">${escapeHtml(name)}</span>
        <span class="val">₹${Math.round(val).toLocaleString('en-IN')} <em>${pct}%</em></span>
      </div>`;
    }).join('');

    container.innerHTML = `
      <div class="donut-wrap">
        <svg viewBox="0 0 172 172" class="donut-svg" role="img" aria-label="Category breakdown">
          <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--bg-elevated)" stroke-width="24" />
          ${slices}
          <text x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="11" fill="var(--text-muted)">Total</text>
          <text x="${cx}" y="${cy + 14}" text-anchor="middle" font-size="15" font-weight="700" fill="var(--text)">${fmtShort(total)}</text>
        </svg>
        <div class="donut-legend">${legend}</div>
      </div>
    `;
  }

  function renderModeBars(container, byMode) {
    if (!container) return;
    const entries = Object.entries(byMode || {}).sort((a, b) => b[1] - a[1]);
    const total = entries.reduce((s, e) => s + e[1], 0);
    if (!total) {
      container.innerHTML = `<div class="chart-empty">No payment mode data yet</div>`;
      return;
    }

    const modeColors = {
      'PhonePe': '#7c3aed',
      'Google Pay': '#3b82f6',
      'Paytm': '#06b6d4',
      'Credit Card': '#f43f5e',
      'Debit Card': '#f59e0b',
      'UPI': '#10b981',
      'Bank Transfer': '#6366f1',
      'ATM Cash': '#84cc16',
      'Cash': '#64748b'
    };

    container.innerHTML = entries.map(([mode, val]) => {
      const pct = Math.round((val / total) * 100);
      const color = modeColors[mode] || '#6366f1';
      return `<div class="mode-bar-row">
        <div class="mode-bar-top">
          <span class="mode-label"><i style="background:${color}"></i>${escapeHtml(mode)}</span>
          <span class="mode-val">₹${Math.round(val).toLocaleString('en-IN')} <small>(${pct}%)</small></span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${Math.max(4, pct)}%;background:${color}"></div>
        </div>
      </div>`;
    }).join('');
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderDailyTrend(container, transactions) {
    if (!container) return;
    const dayMap = {};
    (transactions || []).forEach((tx) => {
      if (tx.type !== 'expense' || !tx.date) return;
      dayMap[tx.date] = (dayMap[tx.date] || 0) + tx.amount;
    });
    const keys = Object.keys(dayMap).sort().slice(-14);
    if (keys.length < 2) {
      container.innerHTML = `<div class="chart-empty">Add transactions across 2+ days to view spending trend</div>`;
      return;
    }
    const maxVal = Math.max(500, ...keys.map((k) => dayMap[k]));
    const W = 540, H = 140, padL = 46, padR = 14, padT = 14, padB = 26;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const pts = keys.map((k, i) => {
      const x = padL + (plotW * i) / (keys.length - 1);
      const y = padT + plotH - (dayMap[k] / maxVal) * plotH;
      return { x, y, k, val: dayMap[k] };
    });
    const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const areaPath = `${linePath} L${pts[pts.length - 1].x.toFixed(1)},${padT + plotH} L${pts[0].x.toFixed(1)},${padT + plotH} Z`;
    const dots = pts.map((p) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.6" fill="#6366f1"><title>${p.k}: ₹${Math.round(p.val).toLocaleString('en-IN')}</title></circle>`).join('');
    const labels = pts.filter((_, i) => i === 0 || i === pts.length - 1 || i === Math.floor(pts.length / 2))
      .map((p) => `<text x="${p.x.toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="10" fill="var(--text-muted)">${p.k.slice(5)}</text>`).join('');

    container.innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="svg-chart" role="img" aria-label="Daily Spending Trend">
      <defs>
        <linearGradient id="trendGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#6366f1" stop-opacity="0.38"/>
          <stop offset="100%" stop-color="#6366f1" stop-opacity="0.02"/>
        </linearGradient>
      </defs>
      <line x1="${padL}" y1="${padT}" x2="${W - padR}" y2="${padT}" stroke="var(--border)" stroke-dasharray="3,4"/>
      <line x1="${padL}" y1="${padT + plotH}" x2="${W - padR}" y2="${padT + plotH}" stroke="var(--border)"/>
      <text x="${padL - 6}" y="${padT + 4}" text-anchor="end" font-size="10" fill="var(--text-muted)">${fmtShort(maxVal)}</text>
      <text x="${padL - 6}" y="${padT + plotH + 4}" text-anchor="end" font-size="10" fill="var(--text-muted)">₹0</text>
      <path d="${areaPath}" fill="url(#trendGrad)"/>
      <path d="${linePath}" fill="none" stroke="#6366f1" stroke-width="2.5" stroke-linejoin="round"/>
      ${dots}${labels}
    </svg>`;
  }

  function renderScoreGauge(container, scoreObj) {
    if (!container || !scoreObj) return;
    const score = Math.max(300, Math.min(900, Number(scoreObj.score) || 300));
    const ratio = (score - 300) / 600;
    const r = 74;
    const cx = 100;
    const cy = 96;
    const halfCirc = Math.PI * r;
    const fillLen = Math.max(4, ratio * halfCirc);

    // Needle angle from 180deg (left/300) to 0deg (right/900)
    const angleRad = Math.PI * (1 - ratio);
    const nx = cx + (r - 12) * Math.cos(angleRad);
    const ny = cy - (r - 12) * Math.sin(angleRad);

    container.innerHTML = `<svg viewBox="0 0 200 122" class="gauge-svg" role="img" aria-label="Estimated Financial Score ${score} out of 900">
      <defs>
        <linearGradient id="cibilGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#f43f5e"/>
          <stop offset="35%" stop-color="#f59e0b"/>
          <stop offset="68%" stop-color="#22d3ee"/>
          <stop offset="100%" stop-color="#10b981"/>
        </linearGradient>
      </defs>
      <path d="M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}" fill="none" stroke="var(--bg-elevated)" stroke-width="16" stroke-linecap="round"/>
      <path d="M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}" fill="none" stroke="url(#cibilGrad)" stroke-width="16" stroke-linecap="round"
        stroke-dasharray="${fillLen.toFixed(1)} ${halfCirc.toFixed(1)}"/>
      <circle cx="${nx.toFixed(1)}" cy="${ny.toFixed(1)}" r="7" fill="#ffffff" stroke="${scoreObj.gradeColor}" stroke-width="3.5"/>
      <text x="${cx}" y="${cy - 18}" text-anchor="middle" font-size="34" font-weight="900" fill="var(--text)">${score}</text>
      <text x="${cx}" y="${cy + 3}" text-anchor="middle" font-size="12" font-weight="800" fill="${scoreObj.gradeColor}">${escapeHtml(scoreObj.grade.toUpperCase())}</text>
      <text x="${cx - r}" y="${cy + 19}" text-anchor="middle" font-size="10" fill="var(--text-muted)">300</text>
      <text x="${cx + r}" y="${cy + 19}" text-anchor="middle" font-size="10" fill="var(--text-muted)">900</text>
    </svg>`;
  }

  root.KhataCharts = { renderMonthlyBar, renderDonut, renderModeBars, renderDailyTrend, renderScoreGauge };
})(window);
