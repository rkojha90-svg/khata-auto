# KhataAuto — Auto Income & Expense Tracker

Ek complete, private aur offline-first system jo tumhari **Income, Expense, Credit Card spends, Credit Card bill payments, Debit Card, PhonePe, Google Pay, Paytm aur Bank/UPI** transactions ko record aur track karta hai.

## Is Project mein kya-kya hai?

1. **`web/` — Zero-Build Progressive Web App (Desktop + Mobile)**
   - **Turant chalao:** `web/index.html` ko browser mein double-click karo (ya `.\serve.ps1` run karke `http://127.0.0.1:8787/` kholo).
   - **Smart Auto-Parser (`web/parser.js`):** HDFC, ICICI, SBI, Axis, Kotak, PNB, BOB, IDFC, IndusInd, Yes Bank, Amex, PhonePe, Google Pay, Paytm, Salary, Refund, CC Bill Payment SMS alerts automatically parse karta hai aur **OTPs / offers / failed alerts** skip karta hai.
   - **3 Import Methods:**
     - SMS / Notification bulk paste (duplicate auto-skip ke saath)
     - Bank / Credit Card CSV Statement upload
     - Android App JSON Sync
   - **Credit Card Smart Accounting:** Card spends aur CC bill payments ko alag track karta hai — bill payment karne par double-count nahi hota!
   - **Charts & Budget:** Monthly Income vs Expense, Category Donut, Payment Mode bars, Monthly Budget bar, Insights Strip (`Savings Rate`, `Top Mode`, `Top Category`, `Avg Active Day`).
   - **Loans & EMI Tracker:** Home/Car/Personal/Gold/Bike/Bajaj Finserv No-Cost EMI, Auto EMI calculator, 1-click **Pay EMI**, aur **Prepayment Savings Calculator** (extra ₹/month pay karne par saved months & interest!).
   - **Reports & Analytics Tab:** Upcoming Bills & EMIs (next 30 days) + Dashboard alert banner, Recurring & Subscriptions Auto-Detector, Category Monthly Budgets, aur **Print / Save PDF** monthly statement.
   - **Power Features:** Quick Filter Chips (`All`, `Income`, `PhonePe`, `GPay`, `Credit Card`, `Debit Card`, `Loan & EMI`), `+ Entry` modal SMS Auto-Fill, aur keyboard shortcuts (`N` = quick add, `Esc` = close modal).
   - **Privacy:** 100% local (`localStorage`) + JSON Backup/Restore + CSV Export.

2. **`android/` — Native Kotlin + Jetpack Compose Auto-Reader App**
   - **`SmsReceiver.kt`:** Background mein aane wale Bank / UPI / Card SMS alerts automatically record karta hai.
   - **`PaymentNotificationListener.kt`:** PhonePe, Google Pay, Paytm, Amazon Pay, CRED & bank app notifications se instant auto-capture.
   - **Scan 30d SMS:** App install karte hi pichle 30 din ke bank/UPI SMS scan karke auto-entry bana deta hai.
   - **Export JSON:** One-tap share karke `web/` app ke **Auto Import → Android Sync JSON** mein merge karo.

3. **`supabase/schema.sql` — Cloud Sync & Login Schema (Strict RLS)**
   - Kisi bhi Supabase project (SQL Editor) mein [schema.sql](supabase/schema.sql) run karo.
   - `khata_settings`, `khata_cards`, aur `khata_transactions` tables strict `TO authenticated` + `auth.uid() = user_id` RLS policies aur `unique (user_id, signature)` dedup ke saath create hoti hain (existing project ke doosre tables ko koi nuksaan nahi!).
   - Web App ke **Settings → Supabase Cloud Sync & Login** mein apna Project URL aur **Publishable key** (`sb_publishable_...` ya legacy `anon`) daal kar Login & Two-Way Sync chalu karo.

4. **`.github/workflows/build-apk.yml` — No Android Studio APK Build**
   - Is repo ko GitHub par push karo, Actions automatically `KhataAuto-Debug-APK` (`app-debug.apk`) build kar dega!
