/* KhataAuto - Hinglish / English Language Pack */
(function (root) {
  'use strict';

  const STRINGS = {
    hi: {
      appTag: 'Auto Income & Expense Tracker',
      navDashboard: 'Dashboard',
      navImport: 'Auto Import',
      navTransactions: 'Ledger',
      navCards: 'Cards',
      navLoans: 'Loans / EMI',
      navWealth: 'Investments',
      navReports: 'Reports',
      navAndroid: 'Android Auto',
      navSettings: 'Settings',
      quickAdd: '+ Entry',
      loadDemo: 'Demo SMS Test',
      totalIncome: 'Total Income',
      totalExpense: 'Total Expense',
      bankBalance: 'Bank Balance',
      cardDue: 'Credit Card Due',
      netSavings: 'Net Bachat',
      ccSpendLabel: 'Card Spend',
      ccPaidLabel: 'Card Bill Paid',
      monthlyFlow: 'Monthly Income vs Expense',
      byMode: 'Payment Mode Breakdown',
      byCategory: 'Category-wise Kharcha',
      recentTxns: 'Recent Transactions',
      viewAll: 'Sab Dekho',
      noTxnsTitle: 'Abhi koi transaction nahi hai',
      noTxnsSub: 'One-click "Demo SMS Test" dabao ya PhonePe / GPay / Bank SMS paste karke auto-record dekho!',
      importTitle: 'Smart Auto-Record Hub',
      importSub: 'SMS paste karo, Notification text daalo, ya Bank/Credit Card CSV Statement upload karo — sab auto-detect ho jayega.',
      tabSms: 'SMS / Notification Paste',
      tabCsv: 'Bank / Card CSV Upload',
      tabJson: 'Android Sync JSON',
      parseBtn: 'Auto-Parse & Preview',
      saveSelected: 'Save Selected Entries',
      sampleBtn: 'Sample Indian SMS Daalo',
      clearBtn: 'Clear',
      ignoredNote: 'OTPs, offers aur failed transactions automatically skip ho jaate hain.',
      dupBadge: 'Duplicate Skip',
      budgetStatus: 'Monthly Budget Status',
      spentOf: 'kharch hua out of'
    },
    en: {
      appTag: 'Auto Income & Expense Tracker',
      navDashboard: 'Dashboard',
      navImport: 'Auto Import',
      navTransactions: 'Transactions',
      navCards: 'Cards',
      navLoans: 'Loans / EMI',
      navWealth: 'Investments',
      navReports: 'Reports',
      navAndroid: 'Android Auto',
      navSettings: 'Settings',
      quickAdd: '+ Add',
      loadDemo: 'Try Demo SMS',
      totalIncome: 'Total Income',
      totalExpense: 'Total Expense',
      bankBalance: 'Bank Balance',
      cardDue: 'Credit Card Due',
      netSavings: 'Net Savings',
      ccSpendLabel: 'Card Spend',
      ccPaidLabel: 'Card Bill Paid',
      monthlyFlow: 'Monthly Income vs Expense',
      byMode: 'Payment Mode Breakdown',
      byCategory: 'Expense by Category',
      recentTxns: 'Recent Transactions',
      viewAll: 'View All',
      noTxnsTitle: 'No transactions yet',
      noTxnsSub: 'Click "Try Demo SMS" or paste PhonePe / GPay / Bank SMS alerts to watch auto-recording in action!',
      importTitle: 'Smart Auto-Record Hub',
      importSub: 'Paste SMS/notification alerts or upload a Bank/Credit Card CSV statement — everything is parsed automatically.',
      tabSms: 'SMS / Notification Paste',
      tabCsv: 'Bank / Card CSV Upload',
      tabJson: 'Android Sync JSON',
      parseBtn: 'Auto-Parse & Preview',
      saveSelected: 'Save Selected Entries',
      sampleBtn: 'Load Sample Indian SMS',
      clearBtn: 'Clear',
      ignoredNote: 'OTPs, promotional offers, and failed alerts are automatically ignored.',
      dupBadge: 'Duplicate Skip',
      budgetStatus: 'Monthly Budget Status',
      spentOf: 'spent of'
    }
  };

  root.KhataI18n = {
    t(lang, key) {
      const pack = STRINGS[lang] || STRINGS.hi;
      return pack[key] || STRINGS.en[key] || key;
    }
  };
})(window);
