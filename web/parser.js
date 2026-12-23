/* KhataAuto - Indian Bank / UPI / Card / Wallet SMS & Notification Auto-Parser
 * Works offline in browser (no external dependencies).
 * Handles: HDFC, ICICI, SBI, Axis, Kotak, PNB, BOB, IDFC, IndusInd, Yes Bank, Amex,
 *          PhonePe, Google Pay (GPay), Paytm, BHIM, Amazon Pay, Credit/Debit Cards, Salary/Refund.
 */
(function (root) {
  'use strict';

  const NON_TXN_PATTERNS = [
    /\b(?:otp|one time password|verification code|cvv|pin is)\b/i,
    /\b(?:is due on|due date|minimum amount due|bill generated|statement generated|e-statement|total amount due)\b/i,
    /\b(?:offer|pre-?approved|loan up to|apply now|cashback up to|flat \d+%|win rs|congratulations|reward points|voucher)\b/i,
    /\b(?:failed|declined|unsuccessful|rejected|could not be processed|pending approval)\b/i,
    /\b(?:mandate|autopay)\s+(?:registered|created|scheduled|reminder|upcoming)\b/i,
    /\b(?:will be (?:auto[- ]?)?(?:debited|deducted|charged)|scheduled for|reminder)\b/i,
    /\b(?:eligible for|on your next)\b/i
  ];

  const BANK_PATTERNS = [
    { name: 'HDFC Bank', re: /\bhdfc\b/i },
    { name: 'ICICI Bank', re: /\bicici\b/i },
    { name: 'SBI', re: /\b(?:sbi|state bank|yonosbi|sbicard)\b/i },
    { name: 'Axis Bank', re: /\baxis\b/i },
    { name: 'Kotak Bank', re: /\bkotak\b/i },
    { name: 'PNB', re: /\b(?:pnb|punjab national)\b/i },
    { name: 'Bank of Baroda', re: /\b(?:bob|baroda)\b/i },
    { name: 'IDFC First', re: /\bidfc\b/i },
    { name: 'IndusInd Bank', re: /\bindusind\b/i },
    { name: 'Yes Bank', re: /\byes\s*bank\b/i },
    { name: 'Canara Bank', re: /\bcanara\b/i },
    { name: 'Union Bank', re: /\bunion bank\b/i },
    { name: 'Bank of India', re: /\b(?:boi|bank of india)\b/i },
    { name: 'Indian Bank', re: /\bindian bank\b/i },
    { name: 'Central Bank', re: /\bcentral bank\b/i },
    { name: 'UCO Bank', re: /\buco bank\b/i },
    { name: 'Federal Bank', re: /\bfederal\b/i },
    { name: 'RBL Bank', re: /\brbl\b/i },
    { name: 'Bandhan Bank', re: /\bbandhan\b/i },
    { name: 'South Indian Bank', re: /\bsouth indian bank|\bsib\b/i },
    { name: 'Karnataka Bank', re: /\bkarnataka bank|\bkbl\b/i },
    { name: 'DBS Bank', re: /\bdbs\b/i },
    { name: 'HSBC', re: /\bhsbc\b/i },
    { name: 'Standard Chartered', re: /\b(?:standard chartered|stanchart|\bscb\b)\b/i },
    { name: 'Amex', re: /\b(?:amex|american express)\b/i },
    { name: 'OneCard', re: /\bonecard\b/i },
    { name: 'Slice', re: /\bslice\b/i },
    { name: 'Fi Money', re: /\bfi\s*money|epifi\b/i },
    { name: 'Jupiter', re: /\bjupiter\b/i },
    { name: 'Scapia', re: /\bscapia\b/i },
    { name: 'Kiwi', re: /\bkiwi\b/i },
    { name: 'AU Small Finance', re: /\bau\s*(?:bank|small)\b/i },
    { name: 'Tata Neu', re: /\btata\s*neu\b/i },
    { name: 'CRED', re: /\bcred\b/i },
    { name: 'LazyPay', re: /\blazypay\b/i },
    { name: 'Simpl', re: /\bsimpl\b/i },
    { name: 'Bajaj Finserv', re: /\bbajaj\s*finserv|\bbfl\b|\bbajaj\s*finance\b/i },
    { name: 'Tata Capital', re: /\btata\s*capital\b/i },
    { name: 'HDB Financial', re: /\bhdb\s*fin|\bhdbfin\b/i },
    { name: 'L&T Finance', re: /\bl&t\s*fin|\bltfs\b/i },
    { name: 'Shriram Finance', re: /\bshriram\b/i },
    { name: 'Cholamandalam', re: /\bcholamandalam|\bchola\s*fin\b/i },
    { name: 'Muthoot Finance', re: /\bmuthoot\b/i },
    { name: 'Manappuram', re: /\bmanappuram\b/i },
    { name: 'KreditBee', re: /\bkreditbee\b/i },
    { name: 'Navi', re: /\bnavi\s*(?:finserv|loan|emi)\b/i },
    { name: 'MoneyView', re: /\bmoneyview\b/i },
    { name: 'Fibe', re: /\bfibe\b|\bearlysalary\b/i },
    { name: 'CASHe', re: /\bcashe\b/i },
    { name: 'Kissht', re: /\bkissht\b/i },
    { name: 'Home Credit', re: /\bhome\s*credit\b/i },
    { name: 'Aditya Birla Finance', re: /\baditya\s*birla\b|\babfl\b/i },
    { name: 'Zerodha', re: /\bzerodha|\bkite\b|\bcoin\b/i },
    { name: 'Groww', re: /\bgroww\b/i },
    { name: 'Upstox', re: /\bupstox\b/i },
    { name: 'Angel One', re: /\bangel\s*(?:one|broking)\b/i },
    { name: 'INDmoney', re: /\bindmoney\b/i },
    { name: 'Kuvera', re: /\bkuvera\b/i },
    { name: 'CAMS / KFintech', re: /\bcams\b|\bkfintech\b|\bkarvy\b/i },
    { name: 'MMTC-PAMP / SafeGold', re: /\bmmtc[\-\s]?pamp|\bsafegold|\bjar\s*app|\bgullak\b/i }
  ];

  const CATEGORY_RULES = [
    { cat: 'CC Bill Payment', re: /\b(?:credit card bill|cc bill|card payment|cred club|billdesk.*card|paid towards.*card|payment received.*card)\b/i },
    { cat: 'Loan & EMI', re: /\b(?:emi|home\s*loan|car\s*loan|auto\s*loan|personal\s*loan|gold\s*loan|bike\s*loan|education\s*loan|business\s*loan|loan\s*a\/c|loan\s*account|loan\s*repayment|nach|ecs\s*debit|auto\s*debit.*loan|bajaj\s*finserv|bajaj\s*finance|tata\s*capital|hdbfin|hdb\s*fin|muthoot|manappuram|kreditbee|moneyview|fibe|cashe|kissht|smartemi|no\s*cost\s*emi|installment|instalment|shriram|cholamandalam|l&t\s*fin|home\s*credit|navi\s*finserv)\b/i },
    { cat: 'Salary', re: /\b(?:salary|sal credit|payroll|stipend|wages|neft.*salary|imps.*sal)\b/i },
    { cat: 'Refund / Cashback', re: /\b(?:refund|cashback|reversal|reversed|reward credit)\b/i },
    { cat: 'Food & Dining', re: /\b(?:swiggy|zomato|dominos|domino's|mcdonald|kfc|burger king|starbucks|cafe|coffee|restaurant|dining|biryani|pizza|chai|bakery|eats)\b/i },
    { cat: 'Groceries', re: /\b(?:blinkit|zepto|instamart|bigbasket|dmart|d-mart|jiomart|reliance smart|more supermarket|grocer|kirana|fresh|milk|dairy|nature's basket|licious)\b/i },
    { cat: 'Fuel & Auto', re: /\b(?:petrol|diesel|fuel|hpcl|bpcl|iocl|indian oil|bharat petroleum|shell|fastag|parking|toll|service center|hp pay)\b/i },
    { cat: 'Travel & Commute', re: /\b(?:uber|ola|rapido|namma yatri|metro|irctc|makemytrip|mmt|goibibo|indigo|air india|vistara|redbus|easemytrip|cleartrip|flight|train|cab|hotel|oyo|airbnb)\b/i },
    { cat: 'Shopping', re: /\b(?:amazon|flipkart|myntra|ajio|meesho|nykaa|tata cliq|croma|reliance digital|decathlon|ikea|zudio|westside|pantaloons|h&m|zara|apple store|shop)\b/i },
    { cat: 'Bills & Recharge', re: /\b(?:jio|airtel|vi\b|vodafone|bsnl|recharge|broadband|act fibernet|electricity|bescom|tata power|adani|msedcl|gas|indane|bharatgas|water bill|postpaid|dth|tataplay|billpay|bbps)\b/i },
    { cat: 'Rent & Housing', re: /\b(?:rent|nobroker|brokerage|maintenance|society|house help|maid|cook)\b/i },
    { cat: 'Entertainment', re: /\b(?:netflix|hotstar|prime video|spotify|youtube|bookmyshow|pvr|inox|cinema|movie|game|steam|playstation|sonyliv|zee5)\b/i },
    { cat: 'Medical & Health', re: /\b(?:apollo|pharmeasy|1mg|tata 1mg|netmeds|medplus|hospital|clinic|doctor|pharmacy|chemist|diagnostic|lab|health|cult\.fit|gym)\b/i },
    { cat: 'Gold & Silver', re: /\b(?:gold|digital\s*gold|sgb|sovereign\s*gold|silver|mmtc[\-\s]?pamp|safegold|jar\s*app|gullak|gold\s*etf|silver\s*etf|tanishq|malabar|kalyan\s*jewel)\b/i },
    { cat: 'Mutual Fund & Stocks', re: /\b(?:mutual\s*fund|sip\b|elss|zerodha|groww|upstox|angel\s*one|indmoney|kuvera|cams\b|kfintech|nav\s*rs|allotted\s*units|folio|demat|nse\b|bse\b|equity|shares?\s*bought|etf\b|ipo\b)\b/i },
    { cat: 'Investment & EMI', re: /\b(?:ppf|nps|rd\b|fd\b|fixed\s*deposit|insurance|lic|policybazaar)\b/i },
    { cat: 'ATM / Cash', re: /\b(?:atm|cash wdl|cash withdrawal|self withdrawal)\b/i },
    { cat: 'Transfer', re: /\b(?:neft|rtgs|imps|self transfer|own account)\b/i }
  ];

  const MODES = [
    'PhonePe',
    'Google Pay',
    'Paytm',
    'Credit Card',
    'Debit Card',
    'UPI',
    'Bank Transfer',
    'ATM Cash',
    'Cash'
  ];

  const CATEGORIES = [
    'Food & Dining',
    'Groceries',
    'Shopping',
    'Travel & Commute',
    'Fuel & Auto',
    'Bills & Recharge',
    'Rent & Housing',
    'Entertainment',
    'Medical & Health',
    'Loan & EMI',
    'Mutual Fund & Stocks',
    'Gold & Silver',
    'Investment & EMI',
    'ATM / Cash',
    'CC Bill Payment',
    'Transfer',
    'Salary',
    'Freelance / Business',
    'Refund / Cashback',
    'Interest / Dividend',
    'Other Expense',
    'Other Income'
  ];

  function cleanAmount(raw) {
    if (!raw) return 0;
    const num = parseFloat(String(raw).replace(/,/g, '').trim());
    return Number.isFinite(num) && num > 0 ? Math.round(num * 100) / 100 : 0;
  }

  function extractAmount(text) {
    // Prefer amounts explicitly next to currency markers
    const patterns = [
      /(?:rs\.?|inr|₹)\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i,
      /(?:debited|credited|spent|paid|received|withdrawn|sent|charged|purchase|txn)\s+(?:of|for|by|with)?\s*(?:rs\.?|inr|₹)?\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i,
      /([0-9][0-9,]*(?:\.\d{1,2})?)\s*(?:rs\.?|inr|₹)/i
    ];
    for (const re of patterns) {
      const m = text.match(re);
      if (m) {
        const val = cleanAmount(m[1]);
        if (val > 0 && val < 100000000) return val;
      }
    }
    return 0;
  }

  function extractBalanceOrLimit(text) {
    const balMatch = text.match(/(?:avl\s*bal|avbl\s*bal|available\s*balance|bal(?:ance)?\s*(?:is|:)|curr\s*bal)[:\s]*(?:rs\.?|inr|₹)?\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i);
    if (balMatch) return { balance: cleanAmount(balMatch[1]), availableLimit: null };
    const limMatch = text.match(/(?:avl\s*lmt|avl\s*limit|available\s*limit|avbl\s*lmt)[:\s]*(?:rs\.?|inr|₹)?\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i);
    if (limMatch) return { balance: null, availableLimit: cleanAmount(limMatch[1]) };
    return { balance: null, availableLimit: null };
  }

  function extractDate(text, fallbackDate) {
    const now = fallbackDate ? new Date(fallbackDate) : new Date();
    // DD-MM-YYYY or DD/MM/YY
    let m = text.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})\b/);
    if (m) {
      let d = parseInt(m[1], 10);
      let mo = parseInt(m[2], 10);
      let y = parseInt(m[3], 10);
      if (y < 100) y += 2000;
      if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
        return toIsoDate(y, mo, d);
      }
    }
    // DD-MMM-YY or DD MMM YYYY (e.g. 19-Dec-26, 05 Jan 2026)
    const months = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
    m = text.match(/\b(\d{1,2})[\s\-]([a-z]{3,4})[\s\-](\d{2,4})\b/i);
    if (m && months[m[2].toLowerCase()]) {
      let d = parseInt(m[1], 10);
      let mo = months[m[2].toLowerCase()];
      let y = parseInt(m[3], 10);
      if (y < 100) y += 2000;
      return toIsoDate(y, mo, d);
    }
    // DDMMMYY (e.g. 19Dec26 - common in SBI SMS)
    m = text.match(/\b(\d{2})(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)(\d{2,4})\b/i);
    if (m && months[m[2].toLowerCase()]) {
      let d = parseInt(m[1], 10);
      let mo = months[m[2].toLowerCase()];
      let y = parseInt(m[3], 10);
      if (y < 100) y += 2000;
      return toIsoDate(y, mo, d);
    }
    return toIsoDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
  }

  function toIsoDate(y, m, d) {
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  function extractAccountLast4(text) {
    const patterns = [
      /(?:card|a\/c|acct|account|ac)\s*(?:no\.?|ending(?:\s+with)?|number|#|xx+|\*+)?\s*[*xX\-]*(\d{4})\b/i,
      /\b[xX*]{2,}(\d{3,4})\b/
    ];
    for (const re of patterns) {
      const m = text.match(re);
      if (m) return m[1];
    }
    return '';
  }

  function extractRef(text) {
    const m = text.match(/\b(?:utr|ref(?:\s*no\.?)?|upi\s*ref(?:\s*no\.?)?|rrn|txn\s*id|imps\s*ref)[:\s#\-]*([a-z0-9]{6,22})/i);
    return m ? m[1] : '';
  }

  function detectBank(text, sender) {
    const combined = `${sender || ''} ${text}`;
    for (const b of BANK_PATTERNS) {
      if (b.re.test(combined)) return b.name;
    }
    return '';
  }

  function detectMode(text, sender) {
    const lower = `${sender || ''} ${text}`.toLowerCase();
    // RuPay Credit Card on UPI should stay tagged as Credit Card so dues calculate accurately
    if (/\b(?:rupay\s*credit|credit\s*card\s*(?:via|on|through)?\s*upi|cc\s*upi|tata\s*neu.*card|kiwi.*credit)\b/.test(lower)) return 'Credit Card';
    // Explicit wallet/UPI apps
    if (/\bphonepe\b|@ybl|@ibl|@axl/.test(lower)) return 'PhonePe';
    if (/\bgoogle\s*pay\b|\bgpay\b|@okaxis|@okhdfcbank|@okicici|@oksbi/.test(lower)) return 'Google Pay';
    if (/\bpaytm\b|@paytm|@ptyes|@pthdfc|@ptaxis|@ptsbi/.test(lower)) return 'Paytm';
    if (/\bcredit\s*card\b|\bsbicard\b|\bcc\b|\bamex\b|\bonecard\b|\bscapia\b|\bslice\s*card\b|card\s+ending.*limit|avl\s*lmt/.test(lower)) return 'Credit Card';
    if (/\bdebit\s*card\b|\bdc\b|\bpos\b/.test(lower)) return 'Debit Card';
    if (/spent\s+(?:on|using)\s+.{0,20}\bbank\s+card\b/.test(lower)) return 'Credit Card';
    if (/\batm\b|cash\s*wdl|cash\s*withdrawal/.test(lower)) return 'ATM Cash';
    if (/\bupi\b|vpa|bhim|@naviaxis|@superyes|@amazonpay|@apl|@rapl|@jupiteraxis|@fi/.test(lower)) return 'UPI';
    if (/\bneft\b|\brtgs\b|\bimps\b|\bnetbanking\b|\bsalary\b|\bnach\b|\bach\b/.test(lower)) return 'Bank Transfer';
    return 'Bank Transfer';
  }

  function detectType(text, mode) {
    const lower = text.toLowerCase();
    // Special: Credit card bill payment received ON the credit card itself -> transfer/cc_payment
    if (
      /payment\s+(?:of|received|credited).*(?:credit\s*card|card\s*(?:no|ending|xx|\*))/i.test(text) ||
      /(?:received|thank you).*(?:payment|towards).*(?:credit\s*card|card\s*bill)/i.test(text) ||
      /paid\s+.*(?:credit\s*card\s*bill|cc\s*bill|cred\s*club|card\s*payment)/i.test(text) ||
      /(?:towards|for)\s+(?:your\s+)?(?:[a-z]+\s+)?credit\s*card/i.test(text)
    ) {
      return 'cc_payment';
    }

    const creditScore =
      (/\b(?:credited|received|deposited|refund|cashback|salary|reversal|added to|got paid|sent you)\b/i.test(lower) ? 2 : 0) +
      (/\b(?:cr\.?)\b/i.test(lower) ? 1 : 0);

    const debitScore =
      (/\b(?:debited|spent|paid|withdrawn|purchase|charged|sent|deducted|transferred to|txn of|payment of|you paid|paid to)\b/i.test(lower) ? 2 : 0) +
      (/\b(?:dr\.?)\b/i.test(lower) ? 1 : 0);

    // "Paid Rs. X to Merchant" vs "Received Rs. X from Person"
    if (/\byou\s+paid\b|\bpaid\s+(?:rs|inr|₹)/i.test(lower)) return 'expense';
    if (/\b(?:received|credited)\s+(?:rs|inr|₹)/i.test(lower) && !/toward.*credit card/i.test(lower)) return 'income';

    // "Credited to Merchant VPA" when user account is debited
    if (/debited.*credited to/i.test(lower)) return 'expense';
    if (/spent\s+(?:on|at|rs|inr|₹)/i.test(lower)) return 'expense';

    if (creditScore > debitScore) return 'income';
    if (debitScore > 0) return 'expense';
    if (mode === 'Credit Card') return 'expense';
    return 'expense';
  }

  function extractMerchant(text, type) {
    // Handle NEFT-COMPANY NAME SALARY style first
    const neftMatch = text.match(/\bby\s+NEFT[\-\s*]+([A-Za-z0-9 &'.\-]{2,36}?)(?=\s+(?:SALARY|SAL|REF|UTR|ON\b|[.,;]|$))/i);
    if (neftMatch && neftMatch[1]) {
      return titleCase(neftMatch[1].replace(/\s+/g, ' ').trim());
    }
    // For CC bill payments, prefer payment app (CRED, etc.) or clean label
    if (type === 'cc_payment') {
      if (/\bcred\b/i.test(text)) return 'CRED (Credit Card Bill)';
      return 'Credit Card Bill Payment';
    }
    // "debited towards EMI / Loan" -> clean label
    if (/\b(?:emi|loan\s*repayment|nach|ecs\s*debit)\b/i.test(text) && type === 'expense') {
      const bankHit = detectBank(text, '');
      if (bankHit && /\b(?:emi|loan)\b/i.test(text)) return `${bankHit} Loan EMI`;
    }
    const atMatch = text.match(/\bat\s+([A-Za-z0-9][A-Za-z0-9 &'.\-_*]{1,36}?)(?=[.,;](?:\s|$)|$|\s+(?:on|via|ref|utr|upi|avl|avbl|bal|not you|if not|call|using|with|\d{2}[\/\-]|rs\.?|inr|₹|[.,;]|$))/i);
    const patterns = [
      ...(atMatch ? [null] : []),
      /credited\s+to\s+(?:vpa\s+)?([a-z0-9._\-]+@[a-z0-9]+)/i,
      /(?:to\s+vpa|from\s+vpa)\s+([a-z0-9._\-]+@[a-z0-9]+)/i,
      /\b(?:to|from|towards|merchant|info[:\s]*|for)\s+([A-Za-z0-9][A-Za-z0-9 &'.\-_*]{1,40}?)(?=[.,;](?:\s|$)|$|\s+(?:on|via|ref|utr|upi|avl|avbl|bal|not you|if not|call|from|using|with|at|\d{2}[\/\-]|rs\.?|inr|₹|[.,;]|$))/i,
      /\bpaid\s+to\s+([A-Za-z0-9][A-Za-z0-9 &'.\-_]{1,36})/i,
      /\breceived\s+from\s+([A-Za-z0-9][A-Za-z0-9 &'.\-_]{1,36})/i,
      /\btrf\s+to\s+([A-Za-z0-9][A-Za-z0-9 &'.\-_]{1,36})/i,
      /\binfo[:\s]+(?:upi\/[a-z0-9]+\/|neft\*[a-z0-9]+\*|pos\s+)?([A-Za-z0-9 &'.\-_]{2,35})/i
    ];
    const candidates = atMatch ? [atMatch[1]] : [];
    for (const re of patterns) {
      if (!re) continue;
      const m = text.match(re);
      if (m && m[1]) candidates.push(m[1]);
    }
    for (const raw of candidates) {
      let name = raw
        .replace(/\b(?:rs|inr|account|a\/c|card|bank|your|the|upi|imps|neft|ref|no|debit|credit)\b/gi, '')
        .replace(/\b[xX*]{2,}\d{3,4}\b/g, '')
        .replace(/[*_]+/g, ' ')
        .replace(/[.,;:\-]+$/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (name.includes('@')) {
        const left = name.split('@')[0].replace(/[._\-]+/g, ' ').trim();
        if (left.length >= 2) name = left;
      }
      if (name.length >= 2 && !/^\d+$/.test(name) && !/^(hdfc|icici|sbi|axis|kotak|pnb|bob|idfc|indusind)$/i.test(name)) {
        return titleCase(name);
      }
    }
    return type === 'income' ? 'Incoming Credit' : 'Unknown Merchant';
  }

  function titleCase(str) {
    return str
      .split(' ')
      .map((w) => (w.length <= 2 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1).toLowerCase()))
      .join(' ');
  }

  function detectCategory(text, merchant, type) {
    if (type === 'cc_payment') return 'CC Bill Payment';
    const combined = `${merchant} ${text}`;
    for (const rule of CATEGORY_RULES) {
      if (rule.re.test(combined)) {
        // Avoid tagging a generic debit as Salary unless income
        if (rule.cat === 'Salary' && type !== 'income') continue;
        if (rule.cat === 'Refund / Cashback' && type !== 'income') continue;
        return rule.cat;
      }
    }
    if (type === 'income') {
      if (/\b(?:interest|dividend)\b/i.test(combined)) return 'Interest / Dividend';
      return 'Other Income';
    }
    return 'Other Expense';
  }

  function makeSignature(tx) {
    // Helps prevent duplicate imports from SMS + Notification + CSV
    const refPart = tx.ref ? tx.ref.toLowerCase().slice(-10) : '';
    if (refPart) return `ref:${refPart}:${Math.round(tx.amount * 100)}`;
    const merch = (tx.merchant || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12);
    return `sig:${tx.date}:${tx.type}:${Math.round(tx.amount * 100)}:${merch}:${tx.accountLast4 || ''}`;
  }

  function parseMessage(rawText, options) {
    const opts = options || {};
    const text = String(rawText || '').replace(/\s+/g, ' ').trim();
    if (!text || text.length < 10) return { parsed: false, reason: 'Message too short' };

    // Money that has not moved yet, and adverts, even when they say "debited" or "credited"
    if (/\b(?:will be (?:auto[- ]?)?(?:debited|credited|deducted|charged)|to be debited|has requested|collect request|eligible for (?:a |an )?(?:pre|loan|personal)|apply now|on your next (?:recharge|order|purchase))\b/i.test(text)) {
      return { parsed: false, reason: 'Ignored (OTP / promo / reminder / failed)' };
    }
    // Skip OTPs, promos, due reminders, failed txns
    for (const re of NON_TXN_PATTERNS) {
      if (re.test(text) && !/\b(?:debited|credited|spent|withdrawn|payment received)\b/i.test(text)) {
        return { parsed: false, reason: 'Ignored (OTP / promo / reminder / failed)' };
      }
    }
    if (/\b(?:failed|declined|unsuccessful|otp is|one time password)\b/i.test(text)) {
      return { parsed: false, reason: 'Ignored (OTP or failed transaction)' };
    }

    const amount = extractAmount(text);
    if (!amount) return { parsed: false, reason: 'No amount detected' };

    const hasTxnVerb = /\b(?:debited|auto[\-\s]?debit|nach|ecs|credited|spent|paid|received|withdrawn|purchase|charged|sent|deducted|refund|cashback|salary|pos|upi|neft|imps|rtgs|txn|transaction|trf)\b/i.test(text);
    if (!hasTxnVerb) return { parsed: false, reason: 'Not a transaction alert' };

    const mode = detectMode(text, opts.sender);
    const type = detectType(text, mode);
    const bank = detectBank(text, opts.sender);
    const accountLast4 = extractAccountLast4(text);
    const merchant = extractMerchant(text, type);
    const category = detectCategory(text, merchant, type);
    const date = extractDate(text, opts.fallbackDate);
    const ref = extractRef(text);
    const { balance, availableLimit } = extractBalanceOrLimit(text);

    const tx = {
      id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      date,
      time: new Date().toTimeString().slice(0, 5),
      type, // 'income' | 'expense' | 'cc_payment'
      amount,
      mode,
      category,
      merchant,
      bank,
      accountLast4,
      ref,
      balance,
      availableLimit,
      note: '',
      source: opts.source || 'sms', // 'sms' | 'notification' | 'csv' | 'manual' | 'sync'
      rawText: text.slice(0, 300),
      createdAt: new Date().toISOString()
    };
    tx.signature = makeSignature(tx);
    return { parsed: true, tx };
  }

  function parseBulkMessages(blockText, source) {
    // Split by blank lines or message separators (---) or line breaks starting a new SMS
    const raw = String(blockText || '').trim();
    if (!raw) return { transactions: [], skipped: [] };

    let chunks = raw
      .split(/\n\s*\n+|\n\s*---+\s*\n/)
      .map((s) => s.trim())
      .filter(Boolean);

    // If user pasted one SMS per line (single newlines), split per line when lines look like independent alerts
    if (chunks.length === 1 && raw.includes('\n')) {
      const lines = raw.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      if (lines.length > 1) {
        chunks = lines;
      }
    }

    const transactions = [];
    const skipped = [];
    chunks.forEach((chunk) => {
      const res = parseMessage(chunk, { source: source || 'sms' });
      if (res.parsed) transactions.push(res.tx);
      else skipped.push({ text: chunk.slice(0, 90), reason: res.reason });
    });
    return { transactions, skipped };
  }

  // RFC-4180 aware CSV line splitter
  function splitCsvLine(line) {
    const out = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  }

  function parseCsvStatement(csvText, defaultMode) {
    const lines = String(csvText || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length < 2) return { transactions: [], skipped: [{ text: 'CSV', reason: 'Header + at least 1 row required' }] };

    // Find header row (skip bank metadata lines)
    let headerIdx = 0;
    for (let i = 0; i < Math.min(10, lines.length); i++) {
      const lower = lines[i].toLowerCase();
      if (/(date|txn date|value date)/.test(lower) && /(amount|debit|withdrawal|credit|deposit|narration|description|particular)/.test(lower)) {
        headerIdx = i;
        break;
      }
    }

    const headers = splitCsvLine(lines[headerIdx]).map((h) => h.toLowerCase());
    const findCol = (re) => headers.findIndex((h) => re.test(h));

    const dateCol = findCol(/^(?:txn\s*|transaction\s*|value\s*)?date|date/);
    const descCol = findCol(/description|narration|particular|merchant|remark|details|payee/);
    const debitCol = findCol(/debit|withdrawal|dr\b|spend|outflow/);
    const creditCol = findCol(/credit|deposit|cr\b|inflow/);
    const amountCol = findCol(/^amount|txn\s*amount|transaction\s*amount/);
    const typeCol = findCol(/^type|dr\/cr|cr\/dr|txn\s*type/);
    const modeCol = findCol(/mode|channel|payment\s*method/);
    const refCol = findCol(/ref|utr|chq|cheque/);

    const transactions = [];
    const skipped = [];

    for (let i = headerIdx + 1; i < lines.length; i++) {
      const cols = splitCsvLine(lines[i]);
      if (cols.length < 2) continue;

      const desc = descCol >= 0 ? cols[descCol] || '' : cols.join(' ');
      const rawDate = dateCol >= 0 ? cols[dateCol] || '' : '';
      const rawRef = refCol >= 0 ? cols[refCol] || '' : '';

      let debit = debitCol >= 0 ? cleanAmount(cols[debitCol]) : 0;
      let credit = creditCol >= 0 ? cleanAmount(cols[creditCol]) : 0;
      let amount = 0;
      let type = 'expense';

      if (debit > 0 || credit > 0) {
        if (credit > 0) {
          amount = credit;
          type = 'income';
        } else {
          amount = debit;
          type = 'expense';
        }
      } else if (amountCol >= 0) {
        const rawAmt = String(cols[amountCol] || '').replace(/,/g, '').trim();
        const isNeg = rawAmt.startsWith('-');
        const isCr = /cr/i.test(rawAmt);
        amount = cleanAmount(rawAmt.replace(/[^0-9.]/g, ''));
        if (typeCol >= 0) {
          const tVal = (cols[typeCol] || '').toLowerCase();
          type = /cr|credit|income|deposit/.test(tVal) ? 'income' : 'expense';
        } else if (isCr) {
          type = 'income';
        } else if (isNeg) {
          type = 'expense';
        } else {
          type = detectType(desc, defaultMode || 'Bank Transfer');
        }
      }

      if (!amount) {
        skipped.push({ text: lines[i].slice(0, 80), reason: 'No amount in row' });
        continue;
      }

      // Check CC bill payment
      if (/\b(?:cc bill|credit card payment|cred club|card bill|autopay.*card)\b/i.test(desc)) {
        type = 'cc_payment';
      }

      const mode = modeCol >= 0 && cols[modeCol] ? cols[modeCol] : detectMode(desc, defaultMode || '');
      const finalMode = defaultMode && defaultMode !== 'Auto Detect' && mode === 'Bank Transfer' ? defaultMode : mode;
      const merchant = extractMerchant(desc, type) !== 'Unknown Merchant' && extractMerchant(desc, type) !== 'Incoming Credit'
        ? extractMerchant(desc, type)
        : titleCase(desc.replace(/[\/|*_]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 32) || 'Statement Entry');
      const category = detectCategory(desc, merchant, type);
      const date = extractDate(rawDate || desc);

      const tx = {
        id: `tx_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
        date,
        time: '12:00',
        type,
        amount,
        mode: MODES.includes(finalMode) ? finalMode : detectMode(desc, ''),
        category,
        merchant,
        bank: detectBank(desc, ''),
        accountLast4: extractAccountLast4(desc),
        ref: rawRef,
        balance: null,
        availableLimit: null,
        note: 'Imported from CSV statement',
        source: 'csv',
        rawText: desc.slice(0, 260),
        createdAt: new Date().toISOString()
      };
      tx.signature = makeSignature(tx);
      transactions.push(tx);
    }

    return { transactions, skipped };
  }

  root.KhataParser = {
    MODES,
    CATEGORIES,
    parseMessage,
    parseBulkMessages,
    parseCsvStatement,
    detectCategory,
    detectMode,
    makeSignature
  };
})(window);
