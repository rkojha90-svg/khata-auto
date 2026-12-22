/* Swaps emoji for thin line icons, including text added later by the app. */
(() => {
  const P = {"🎬": "M4 5h16v14H4zM4 9h16M8 5v4M16 5v4M10 12l5 2.5-5 2.5z", "💊": "M9 4h6v5h5v6h-5v5H9v-5H4V9h5z", "💼": "M3 8h18v12H3zM9 8V5h6v3M3 13h18", "🎯": "M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0", "🏆": "M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1 4 3 4M17 6h3c0 3-1 4-3 4M12 14v4M8 21h8", "🧠": "M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 7v10M7 12h10", "🗓": "M4 5h16v16H4zM4 10h16M8 3v4M16 3v4", "🌐": "M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18", "📅": "M4 5h16v16H4zM4 10h16M8 3v4M16 3v4", "💡": "M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c1 1 1 1.500 1 2.500h6c0-1 0-1.500 1-2.500A6 6 0 0 0 12 3z", "👁": "M2 12c4-8 16-8 20 0-4 8-16 8-20 0zM9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0", "🖨": "M7 9V3h10v6M7 18H4v-8h16v8h-3M7 14h10v7H7z", "🔒": "M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4", "📩": "M4 4h16v12H9l-5 4zM8 9h8M8 12h5", "🤖": "M7 2h10v20H7zM11 18h2", "🏠": "M3 11l9-8 9 8M5 9.5V21h5v-6h4v6h5V9.5", "📊": "M3 11l9-8 9 8M5 9.5V21h5v-6h4v6h5V9.5", "📒": "M5 4a2 2 0 0 1 2-2h12v18H7a2 2 0 0 0-2 2zM9 7h6M9 11h6", "📂": "M5 4a2 2 0 0 1 2-2h12v18H7a2 2 0 0 0-2 2zM9 7h6M9 11h6", "📄": "M5 4a2 2 0 0 1 2-2h12v18H7a2 2 0 0 0-2 2zM9 7h6M9 11h6", "⚡": "M13 2L4 14h7l-1 8 9-12h-7z", "✨": "M13 2L4 14h7l-1 8 9-12h-7z", "🚀": "M13 2L4 14h7l-1 8 9-12h-7z", "☁": "M7 18a4.5 4.5 0 0 1-.5-9 6 6 0 0 1 11.5 1.5 3.8 3.8 0 0 1-.5 7.5z", "☀": "M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.500 17.500L19 19M5 19l1.5-1.5M17.500 6.500L19 5", "🌙": "M20 14.5A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z", "🔄": "M20 11a8 8 0 0 0-14-4.500L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4.500l2-2.500M20 20v-5h-5", "🔁": "M20 11a8 8 0 0 0-14-4.500L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4.500l2-2.500M20 20v-5h-5", "📋": "M9 4h6v3H9zM15 5h3v16H6V5h3M9 12h6M9 16h4", "🔔": "M6 16V10a6 6 0 0 1 12 0v6l2 2H4zM10 21h4", "⚠": "M6 16V10a6 6 0 0 1 12 0v6l2 2H4zM10 21h4", "⬇": "M12 3v12M8 11l4 4 4-4M5 20h14", "⬆": "M12 15V3M8 7l4-4 4 4M5 12v9h14v-9", "💳": "M3 6h18v12H3zM3 10h18M7 15h4", "🏦": "M3 9l9-6 9 6zM5 10v8M10 10v8M14 10v8M19 10v8M3 21h18", "🏛": "M3 9l9-6 9 6zM5 10v8M10 10v8M14 10v8M19 10v8M3 21h18", "🏧": "M3 9l9-6 9 6zM5 10v8M10 10v8M14 10v8M19 10v8M3 21h18", "🪙": "M4 7c0-2 10-2 10 0s-10 2-10 0v10c0 2 10 2 10 0V7M4 12c0 2 10 2 10 0M14 11c3-.5 6 0 6 1.500s-3 2-6 1.500M20 12.500V18c0 1.500-3 2-6 1.500", "💰": "M4 7c0-2 10-2 10 0s-10 2-10 0v10c0 2 10 2 10 0V7M4 12c0 2 10 2 10 0M14 11c3-.5 6 0 6 1.500s-3 2-6 1.500M20 12.500V18c0 1.500-3 2-6 1.500", "💎": "M4 7c0-2 10-2 10 0s-10 2-10 0v10c0 2 10 2 10 0V7M4 12c0 2 10 2 10 0M14 11c3-.5 6 0 6 1.500s-3 2-6 1.500M20 12.500V18c0 1.500-3 2-6 1.500", "🥇": "M4 7c0-2 10-2 10 0s-10 2-10 0v10c0 2 10 2 10 0V7M4 12c0 2 10 2 10 0M14 11c3-.5 6 0 6 1.500s-3 2-6 1.500M20 12.500V18c0 1.500-3 2-6 1.500", "🥈": "M4 7c0-2 10-2 10 0s-10 2-10 0v10c0 2 10 2 10 0V7M4 12c0 2 10 2 10 0M14 11c3-.5 6 0 6 1.500s-3 2-6 1.500M20 12.500V18c0 1.500-3 2-6 1.500", "📈": "M3 17l6-6 4 4 8-8M15 7h6v6", "↗": "M3 17l6-6 4 4 8-8M15 7h6v6", "📉": "M3 7l6 6 4-4 8 8M15 17h6v-6", "↘": "M3 7l6 6 4-4 8 8M15 17h6v-6", "💸": "M3 7l6 6 4-4 8 8M15 17h6v-6", "🛒": "M3 4h2l2.500 11h10l2.500-8H6M9 20a1 1 0 1 0 .1 0M17 20a1 1 0 1 0 .1 0", "🛍": "M3 4h2l2.500 11h10l2.500-8H6M9 20a1 1 0 1 0 .1 0M17 20a1 1 0 1 0 .1 0", "⛽": "M5 16v3M19 16v3M3 16v-4l2.500-6h13L21 12v4zM3 12h18M7 14h.1M17 14h.1", "🚕": "M5 16v3M19 16v3M3 16v-4l2.500-6h13L21 12v4zM3 12h18M7 14h.1M17 14h.1", "🍔": "M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21V3c-3 2-4 6-3 10h3", "🗑": "M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6", "✕": "M6 6l12 12M18 6L6 18", "🙈": "M4 11a7 7 0 1 0 14 0a7 7 0 1 0-14 0M16 16l5 5", "⚙": "M9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0M12 3v3M12 18v3M3 12h3M18 12h3M5.5 5.5l2 2M16.5 16.5l2 2M5.5 18.5l2-2M16.5 7.5l2-2", "✎": "M4 20l1-5L16 4l4 4L9 19zM13 7l4 4", "✓": "M5 12l5 5 9-10", "✅": "M5 12l5 5 9-10"};
  const RE = /[\u{1F000}-\u{1FAFF}\u2600-\u27BF\u2B00-\u2BFF\u2196-\u2199\u2B06\u2B07\uFE0F]/gu;
  const NS = 'http://www.w3.org/2000/svg';
  function fix(node) {
    const s = node.nodeValue, el = node.parentElement;
    RE.lastIndex = 0;
    if (!el || /^(SCRIPT|STYLE|TEXTAREA)$/.test(el.tagName) || !RE.test(s)) return;
    if (el.tagName === 'OPTION' || el.tagName === 'TITLE' || el.namespaceURI === NS) { node.nodeValue = s.replace(RE, '').trim(); return; }
    const out = document.createDocumentFragment();
    let last = 0;
    RE.lastIndex = 0; // test() above moved it
    for (const m of s.matchAll(RE)) {
      out.append(s.slice(last, m.index));
      if (P[m[0]]) {
        const svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
        svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', 'ux-ico'); path.setAttribute('d', P[m[0]]);
        svg.append(path); out.append(svg);
      }
      last = m.index + m[0].length;
    }
    out.append(s.slice(last));
    node.replaceWith(out);
  }
  function walk(root) {
    if (root.nodeType === 3) return fix(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), list = [];
    while (w.nextNode()) list.push(w.currentNode);
    list.forEach(fix);
  }
  walk(document.body);
  new MutationObserver((ms) => ms.forEach((m) => m.type === 'characterData' ? fix(m.target) : m.addedNodes.forEach(walk)))
    .observe(document.body, { childList: true, subtree: true, characterData: true });
})();
